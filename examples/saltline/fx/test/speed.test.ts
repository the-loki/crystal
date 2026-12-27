import assert from "node:assert/strict";
import { test } from "node:test";
import { Game } from "@crystal/core";
import { transform, transformPoint } from "@crystal/geometry";
import { createPhysics, interpolatePose, physicsSystem, vehicleState } from "@crystal/physics";
import type { MaterialOptions, MeshData } from "@crystal/renderer";
import { BudgetError, Memory } from "@crystal/resources";
import { carRestHeight } from "../../car/index.ts";
import { coast, driving, type RaceInput, race, racer, startGrid } from "../../race.ts";
import { createSpeedFx, speedSurfaceWGSL } from "../index.ts";

function mock(stop = -1) {
  const live = new Set<unknown>();
  const geometry = new Map<unknown, MeshData>();
  const variants = new Map<unknown, number>();
  function keep() {
    if (live.size === stop) throw Error("No room");
    const item = {
      destroy() {
        live.delete(item);
      },
    };
    live.add(item);
    return item;
  }
  return {
    live,
    geometry,
    variants,
    createMaterial({ variant = 0 }: MaterialOptions = {}) {
      const material = Object.assign(keep(), {
        masked: false,
        maskRevision: 0,
        invalidateMask() {},
      });
      variants.set(material, variant);
      return material;
    },
    createMesh(data: MeshData) {
      assert.ok(data.vertices.every(Number.isFinite));
      assert.ok(data.indices.every((i) => i < data.vertices.length / 12));
      const mesh = keep();
      geometry.set(mesh, data);
      return mesh;
    },
  };
}
async function scene() {
  const game = new Game<RaceInput>();
  const { cars, physics } = startGrid(game.world);
  const solver = await createPhysics(physics);
  const memory = new Memory(),
    renderer = mock();
  const fx = createSpeedFx(renderer, memory);
  game.use(physicsSystem(solver)).use(driving).use(fx);
  const player = cars[0];
  const read = () => game.world.require(player, racer);
  const view = (alpha = 1) => {
    fx.update([0, 52, -4], game.tick / 60, alpha);
    return fx.batches;
  };
  return { game, fx, memory, renderer, player, read, view };
}

test("Each pair of interpolated nozzles follows its boosting Jolt chassis and release on restart", async () => {
  const { game, fx, memory, renderer, player, view } = await scene();
  try {
    await game.step(2);
    assert.equal(view().length, 0);
    game.send({ ...coast, gas: 1 });
    await game.step(323);
    game.send({ ...coast, gas: 1, boost: true });
    await game.step(18);
    const boosting = game.world
      .singleton(race)
      .cars.filter((id) => game.world.require(id, racer).boost > 0.005);
    assert.equal(boosting[0], player);
    assert.ok(boosting.length > 1);
    assert.match(speedSurfaceWGSL, /materialVariant/);
    for (const alpha of [0, 0.37, 1]) {
      const batches = view(alpha);
      assert.ok(batches.every((b) => b.castShadow === false && b.transparent));
      const jets = batches.find((b) => renderer.variants.get(b.pbr) === 30);
      assert.ok(jets);
      assert.equal(jets.instances.length, boosting.length * 2);
      const glow = batches.find((b) => renderer.variants.get(b.pbr) === 32)?.instances[0].model;
      assert.ok(glow);
      for (const sign of [-1, 1]) {
        const p = transformPoint(glow, [0.38, 0, 0.456 * sign]);
        const d = station(p);
        const height = p[1] - trackPosition(d, distanceToRoad(p, d))[1];
        assert.ok(height > 0.001 && height < 0.032, `Ground reflection cut by asphalt: ${height}`);
      }
      for (const [i, item] of jets.instances.entries()) {
        const p = interpolatePose(game.world, boosting[Math.floor(i / 2)], alpha);
        const origin = transformPoint(transform(p.position, p.rotation), [
          i % 2 ? 0.105 : -0.105,
          0.254 - carRestHeight,
          -2.34,
        ]);
        for (let k = 0; k < 3; k++) assert.ok(Math.abs(item.model[12 + k] - origin[k]) < 0.0001);
      }
    }
    const batches = view(),
      versions = batches.map((b) => b.revision);
    assert.ok(fx.stats.flames === boosting.length * 2 && fx.stats.embers > 0);
    assert.deepEqual(
      view().map((b) => b.revision),
      versions,
    );
    assert.ok(memory.usage().ram.used > 0);
    game.send({ type: "restart" });
    await game.step();
    assert.equal(view().length, 0);
    assert.equal(fx.stats.alive, 0);
  } finally {
    await game.dispose();
  }
  fx.dispose();
  assert.equal(memory.status().count, 0);
  assert.equal(renderer.live.size, 0);
  assert.throws(() => view(), /disposed/);
});

import { pose } from "@crystal/physics";
import { distanceToRoad, station, trackPosition } from "../../road.ts";

test("Handbrake follows contacting rear wheels on a bank and never bridges a recovery", async () => {
  const { game, fx, renderer, player, view } = await scene();
  try {
    game.send({ ...coast, gas: 1 });
    await game.step(510);
    game.send({ ...coast, handbrake: true, gas: 0.42, left: 0.27 });
    await game.step(14);
    const tires = view().find((b) => renderer.variants.get(b.pbr) === 31);
    assert.ok(tires && tires.instances.length > 12);
    assert.ok(fx.stats.smoke >= 8);
    const chassis = interpolatePose(game.world, player, 1);
    const frame = transform(chassis.position, chassis.rotation);
    const wheels = game.world.require(player, vehicleState).wheels;
    for (const w of wheels.slice(2)) {
      const [x, , z] = transformPoint(frame, w.position);
      assert.ok(w.contact);
      assert.ok(tires.instances.some(({ model: m }) => Math.hypot(m[12] - x, m[14] - z) < 0.39));
    }
    for (const { model: m } of tires.instances) {
      const p = [m[12], m[13], m[14]] as const;
      const d = station(p);
      const h = p[1] - trackPosition(d, distanceToRoad(p, d))[1];
      assert.ok(h > 0.001 && h < 0.029);
    }
    game.send({ type: "recover" });
    await game.step();
    const reset = view().find((b) => renderer.variants.get(b.pbr) === 31);
    assert.ok(reset?.instances.every(({ model: m }) => Math.hypot(m[8], m[9], m[10]) < 1.64));
    game.send({ ...coast, brake: 1 });
    await game.step(480);
    assert.equal(fx.stats.marks, 0);
    assert.equal(fx.stats.smoke, 0);
  } finally {
    await game.dispose();
  }
});
test("Construction rolls back mesh handles and all reservations on a partial failure", () => {
  for (const budget of [1, 41000, 163000]) {
    const renderer = mock();
    const memory = new Memory({ ram: budget });
    assert.throws(() => createSpeedFx(renderer, memory), BudgetError);
    assert.equal(memory.status().count, 0);
    assert.equal(renderer.live.size, 0);
  }
  const renderer = mock(5);
  const memory = new Memory();
  assert.throws(() => createSpeedFx(renderer, memory), /No room/);
  assert.equal(memory.status().count, 0);
  assert.equal(renderer.live.size, 0);
});

import { gates } from "../../field.ts";

test("Gate bursts replay deterministically, and finish paper clears without covering a restart", async () => {
  const { game, fx, view, read, renderer } = await scene();
  const end = game.record();
  const pedal = { ...coast, gas: 1, boost: true };
  let captured = false;
  try {
    game.send(pedal);
    let previous = 0;
    for (let i = 0; i < 60 * 55; i++) {
      await game.step();
      const driver = read();
      if (!captured && driver.gates > 0) {
        captured = true;
        const stats = () => {
          const batches = view();
          return {
            stats: fx.stats,
            models: batches.map((b) => b.instances.map((v) => [...v.model])),
          };
        };
        const snap = stats();
        assert.ok(snap.stats.shards > 52);
        assert.equal(snap.stats.waves, 1);
        const shards = fx.batches.find((batch) => renderer.variants.get(batch.pbr) === 36);
        assert.ok(shards);
        assert.equal(!!shards.transparent, false, "Crossing charge shards must resolve by depth");
        assert.equal(shards.castShadow, false);
        const pulse = fx.batches.find((b) => renderer.variants.get(b.pbr) === 38);
        assert.ok(pulse?.transparent);
        const mesh = renderer.geometry.get(pulse.mesh);
        assert.ok(mesh && mesh.indices.length >= 84);
        for (let i = 0; i < mesh.vertices.length; i += 12) {
          const r = Math.hypot(mesh.vertices[i], mesh.vertices[i + 2]);
          assert.ok(r > 0.31 && r < 0.501);
        }
        const clone = await scene();
        try {
          await clone.game.replay(end());
          const models = clone.view().map((b) => b.instances.map((v) => [...v.model]));
          assert.deepEqual({ stats: clone.fx.stats, models }, snap);
        } finally {
          await clone.game.dispose();
        }
      }
      if (driver.done) break;
      const next = gates[driver.lastGate + 1];
      if (!next || driver.distance < 65) continue;
      const left = Math.abs(next[1] - driver.goal) > 0.08 ? Math.sign(next[1] - driver.goal) : 0;
      if (left !== previous) {
        game.send({ ...pedal, left });
        previous = left;
      }
    }
    assert.ok(captured);
    assert.equal(game.world.singleton(race).phase, "finish");
    assert.equal(read().gates, gates.length);
    assert.ok(fx.stats.paper > 120);
    assert.equal(fx.stats.waves, 0);
    await game.step(72);
    assert.ok(view().length > 0 && fx.stats.paper > 100);
    const paper = fx.batches.find((batch) => renderer.variants.get(batch.pbr) === 37);
    assert.ok(paper);
    assert.equal(!!paper.transparent, false, "Overlapping confetti needs per-pixel depth");
    assert.equal(paper.castShadow, false);
    assert.ok(paper.instances.every((item) => item.parameter === 1));
    await game.step(163);
    view();
    assert.ok(fx.stats.paper > 0);
    assert.ok(
      paper.instances.some(({ model }) => Math.hypot(model[0], model[1], model[2]) < 0.046),
      "Spent paper must shrink away",
    );
    assert.equal(fx.stats.dropped, 0);
    game.send({ type: "restart" });
    await game.step();
    assert.equal(view().length, 0);
    assert.equal(fx.stats.alive, 0);
  } finally {
    await game.dispose();
  }
});
test("A real rail strike throws sparks from the struck side once contact starts", async () => {
  const { game, renderer, fx, player, view } = await scene();
  try {
    game.send({ ...coast, gas: 1 });
    await game.step(343);
    game.send({ type: "assist" });
    game.send({ ...coast, gas: 1, left: 1 });
    for (let i = 0; i < 190; i++) {
      await game.step();
      if (fx.stats.sparks) break;
    }
    const impact = view().find((b) => renderer.variants.get(b.pbr) === 35);
    assert.ok(impact && impact.instances.length >= 26);
    const p = game.world.require(player, pose).position;
    const m = impact.instances[0].model;
    assert.ok(Math.hypot(m[12] - p[0], m[14] - p[2]) < 2.81);
    assert.ok(distanceToRoad([m[12], m[13], m[14]], station(p)) > 6.33);
    assert.equal(fx.stats.dropped, 0);
  } finally {
    await game.dispose();
  }
});

test("Exhaust and its denser inner cone start inside each rolled rim and taper into separate downstream tongues", () => {
  const renderer = mock();
  const fx = createSpeedFx(renderer);
  try {
    const nozzle = [...renderer.geometry.values()].find((mesh) =>
      mesh.vertices.some((v, i) => i % 12 === 6 && v > 1.5),
    );
    assert.ok(nozzle);
    const sections = [[], []] as [number[], number[]];
    const widest = [0, 0],
      end = [0, 0];
    for (let i = 0; i < nozzle.vertices.length; i += 12) {
      const v = nozzle.vertices;
      const section = Number(v[i + 6] > 1.5);
      const r = Math.hypot(v[i], v[i + 1] / 0.786);
      if (Math.abs(v[i + 2]) < 0.0001) sections[section].push(r);
      widest[section] = Math.max(widest[section], r);
      end[section] = Math.max(end[section], -v[i + 2]);
    }
    assert.ok(sections[0].length >= 20 && sections[1].length >= 16);
    assert.ok(
      sections[0].every((r) => r < 0.0731 && r > 0.062),
      "Exhaust covers the outer roll",
    );
    assert.ok(
      sections[1].every((r) => r < 0.0541 && r > 0.046),
      "Core covers the inner wall",
    );
    assert.ok(widest[0] < 0.147 && widest[1] < 0.082);
    assert.ok(end[0] === 1 && end[1] > 0.51 && end[1] < 0.751);
  } finally {
    fx.dispose();
  }
});
