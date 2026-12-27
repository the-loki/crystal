import assert from "node:assert/strict";
import { test } from "node:test";
import { Game } from "@crystal/core";
import { Memory } from "@crystal/resources";
import { allowsRock, createScree, outcrops, rockBatches } from "../terrain/rocks.ts";

test("The shipping lane, runway, mine, mirror field, bridge and lift stations stay navigable", () => {
  for (const [x, z] of [
    [2048, 8480],
    [2031, 8102],
    [-8620, -5350],
    [1200, -8750],
    [4500, 2800],
    [-7768, 6392],
    [-7840, 5887],
    [12804, -1552],
    [11944, -2296],
    [12640, -1736],
    [-1024, 2680],
    [-2456, -4416],
    [8224, -2016],
    [5872, 7224],
  ]) {
    assert.ok(!allowsRock(x, z, 2), `${x},${z}`);
  }
  assert.ok(allowsRock(1910, 8400, 6));
  assert.ok(allowsRock(-6800, 5600, 12));
});

const h = (x: number, z: number) => 340 + 80 * Math.cos(x / 130) + 21 * Math.sin(z / 183);

test("The outcrop ledger is reproducible, terrain-bound and clear of the approaches", () => {
  const a = outcrops(h);
  const b = outcrops(h);
  assert.ok(a.length > 2000 && a.length < 18000, `${a.length} outcrops`);
  assert.deepEqual(a, b);
  for (const {
    center: [x, y, z],
    size,
  } of a) {
    assert.ok(allowsRock(x, z, Math.max(...size) * 0.5));
    assert.ok(y - size[1] / 2 < h(x, z) && y + size[1] / 2 > h(x, z));
  }
  assert.deepEqual(
    outcrops(() => -3),
    [],
  );
});

test("Water masks outcrops and loose debris without reseeding the rest of the map", async () => {
  const game = new Game(),
    memory = new Memory();
  const dry = (x: number, z: number, r: number) => Math.hypot(x - 1753, z - 7024) > 1300 + r;
  const rocks = createScree(game.world, memory, h, dry);
  game.use(rocks.partition);
  try {
    const ledger = outcrops(h);
    assert.ok(ledger.length > rocks.boxes.length);
    assert.deepEqual(
      rocks.boxes,
      ledger.filter(({ center: [x, , z], size: [length] }) => dry(x, z, length * 0.78)),
    );
    rocks.follow([1753, h(1753, 7024) + 3, 7024]);
    await game.step(6);
    const layers = rocks.select([1753, h(1753, 7024) + 3, 7024]);
    for (const items of layers) {
      for (const { model } of items) assert.ok(dry(model[12], model[14], 0));
    }
    assert.equal(layers[1].length + layers[2].length, 0);
  } finally {
    await game.dispose();
  }
});

test("An ECS observer streams loose stone around permanent cliffs without retaining evicted cells", async () => {
  const game = new Game();
  const memory = new Memory({ ram: 24 * 1024 ** 2 });
  const rocks = createScree(game.world, memory, h);
  game.use(rocks.partition);
  async function load(x: number, z: number) {
    const y = h(x, z) + 3;
    rocks.follow([x, y, z]);
    await game.step(6);
    const stats = rocks.partition.stats();
    assert.equal(stats.total, 32 ** 2);
    assert.ok(stats.active >= 6 && stats.active <= 34, JSON.stringify(stats));
    assert.equal(stats.blocked + stats.failed, 0);
    const layers = rocks.select([x, y, z]);
    return layers.map((layer) => layer.map((i) => [i.motionId, ...i.model]));
  }
  const first = await load(1753, 7024);
  for (const [i, count] of first.map((l) => l.length).entries())
    assert.ok(count > 0 && count <= [128, 192, 384][i], JSON.stringify(first.map((l) => l.length)));
  const initial = memory.status().ram.pinned;
  assert.notDeepEqual(await load(-13554, 2530), first);
  assert.deepEqual(await load(1753, 7024), first);
  assert.equal(memory.status().ram.pinned, initial);
  assert.ok(rocks.select([1753, 4200, 7024]).every((l) => !l.length));
  await game.dispose();
  assert.equal(memory.status().count, 0);
});

test("Large fallen blocks have fans of smaller fragments with stable IDs over a camera move", async () => {
  const game = new Game();
  const rocks = createScree(game.world, new Memory(), h);
  game.use(rocks.partition);
  rocks.follow([1753, h(1753, 7024) + 5, 7024]);
  await game.step(6);
  const [, stones] = rocks.select([1753, h(1753, 7024) + 5, 7024]);
  const { model: m } = stones[0];
  const pos = [m[12], m[13] + 1.3, m[14]] as const;
  const [, blocks, talus] = rocks.select(pos);
  const close = talus.filter(({ model: a }) => Math.hypot(a[12] - pos[0], a[14] - pos[2]) < 3.8);
  assert.ok(close.length >= 4, `${close.length} chips`);
  assert.equal(new Set(talus.map((i) => i.motionId)).size, talus.length);
  assert.equal(new Set(blocks.map((i) => i.motionId)).size, blocks.length);
  const next = rocks.select([pos[0] + 5, pos[1], pos[2]])[2];
  for (const item of close)
    assert.deepEqual(item.model, next.find((i) => i.motionId === item.motionId)?.model);
  await game.dispose();
});

function rockArt() {
  return {
    mesh() {
      return {
        destroy() {
          assert.fail("Borrowed mesh released");
        },
      };
    },
    surface() {
      return {
        pbr: { masked: false, maskRevision: 0, invalidateMask() {}, destroy() {} },
        albedoMap: {} as GPUTextureView,
      };
    },
  };
}
test("Rock cast lists reuse their virtual meshes and stay fixed across camera sorting and distance fade", async () => {
  const game = new Game();
  const memory = new Memory();
  const rocks = createScree(game.world, memory, h);
  game.use(rocks.partition);
  const view = rockBatches(rockArt(), rocks);
  const start = [1753, h(1753, 7024) + 5, 7024] as const;
  rocks.follow(start);
  await game.step(6);
  const first = view.update(start);
  const main = first.filter((b) => !b.shadowOnly);
  const shadow = first.filter((b) => b.shadowOnly);
  assert.equal(main.length, 3);
  assert.equal(shadow.length, 2);
  assert.ok(main.every((b) => b.castShadow === false));
  assert.deepEqual(
    view.counts(),
    main.map((b) => b.instances.length),
  );
  const pose = (rows: typeof first) =>
    rows.map((b) => ({
      revision: b.revision,
      transforms: b.instances.map((v) => [v.motionId, ...v.model]),
    }));
  const drawn = pose(main),
    fixed = pose(shadow);
  for (const [i, b] of shadow.entries()) {
    assert.ok(b.castShadow && b.revision !== undefined);
    assert.equal(b.mesh, main[i].mesh);
    const visible = new Set(main[i].instances.map((x) => x.motionId));
    assert.ok(b.instances.length > 0 && b.instances.length <= visible.size);
    assert.ok(b.instances.every((x) => !visible.has(x.motionId)));
    assert.ok(b.instances.some((x) => x.model === main[i].instances[0].model));
  }
  const moved = view.update([start[0] + 4, start[1], start[2] - 6]);
  assert.deepEqual(pose(moved.filter((b) => b.shadowOnly)), fixed);
  assert.notDeepEqual(pose(moved.filter((b) => !b.shadowOnly)), drawn);
  assert.equal(view.update([1753, 4200, 7024]).length, 0);
  assert.equal(view.update(start).filter((b) => b.shadowOnly).length, 2);
  await game.dispose();
  assert.equal(memory.status().count, 0);
});

test("Streaming new stone districts updates a stationary sun pass and removes departed shadows", async () => {
  const game = new Game();
  const rocks = createScree(game.world, new Memory(), h);
  game.use(rocks.partition);
  const view = rockBatches(rockArt(), rocks);
  const a = [1753, h(1753, 7024) + 5, 7024] as const;
  const b = [-13554, h(-13554, 2530) + 3, 2530] as const;
  rocks.follow(a);
  assert.equal(view.update(a).length, 5);
  assert.ok(view.counts().every((n) => n > 0));
  await game.step(6);
  const rows = view.update(a).filter((x) => x.shadowOnly);
  assert.equal(rows.length, 2);
  const old = new Set(rows.flatMap((x) => x.instances.map((v) => v.motionId)));
  rocks.follow(b);
  const firstB = view.update(b);
  assert.ok(
    firstB.some((row) => !row.shadowOnly) && firstB.every((row) => row.instances.length > 0),
  );
  await game.step(6);
  const fresh = view.update(b).filter((x) => x.shadowOnly);
  assert.ok(fresh.length && fresh.every((x) => x.instances.every((v) => !old.has(v.motionId))));
  await game.dispose();
});

test("A high-speed pass keeps every projected stone on its visible, unsunk mesh", async () => {
  const game = new Game();
  const rocks = createScree(game.world, new Memory(), h);
  const view = rockBatches(rockArt(), rocks);
  game.use(rocks.partition);
  let active = 0,
    reused = 0;
  const prior = new Map<object, number>();
  for (let i = 0; i < 144; i++) {
    const z = 7352 - (i * 310) / 60;
    const eye = [7008, h(7008, z) + 8, z] as const;
    rocks.follow(eye);
    await game.step(i === 0 ? 6 : 1);
    const rows = view.update(eye);
    for (const row of rows) {
      if (!row.shadowOnly) continue;
      active++;
      if (row.revision === prior.get(row)) reused++;
      prior.set(row, row.revision ?? 0);
      const main = rows.find((b) => b.mesh === row.mesh && !b.shadowOnly);
      assert.ok(main);
      const visible = new Map(main.instances.map((v) => [v.motionId, v.model]));
      for (const item of row.instances)
        assert.deepEqual(visible.get(-1 - Number(item.motionId)), item.model);
    }
  }
  assert.ok(active > 160 && reused > 0.62 * active, JSON.stringify({ active, reused }));
  await game.dispose();
});

test("A distant camera cut sees its cliff casters before the decorative partition has loaded", async (t) => {
  const game = new Game();
  const memory = new Memory();
  const rocks = createScree(game.world, memory, h);
  const view = rockBatches(rockArt(), rocks);
  game.use(rocks.partition);
  t.after(async () => {
    await game.dispose();
    assert.equal(memory.status().count, 0);
  });
  const sample = (x: number, z: number) => {
    const eye = [x, h(x, z) + 5, z] as const;
    const draws = view.update(eye);
    const [walls, stones, chips] = rocks.select(eye);
    const shadows = draws.find((row) => row.shadowOnly && row.mesh === draws[0]?.mesh);
    assert.ok(walls.length > 0 && shadows?.instances.length);
    return {
      walls: walls.map((s) => s.motionId),
      stones: stones.map((s) => [s.motionId, ...s.model]),
      chips: chips.map((s) => [s.motionId, ...s.model]),
      shadows: shadows.instances.map((s) => s.motionId),
    };
  };
  for (const [x, z] of [
    [1753, 7024],
    [-13554, 2530],
    [1753, 7024],
  ]) {
    rocks.follow([x, h(x, z) + 5, z]);
    const bytes = memory.status().ram.pinned;
    const first = sample(x, z);
    assert.equal(memory.status().ram.pinned, bytes);
    await game.step(1);
    assert.deepEqual(sample(x, z), first);
    await game.step(6);
    assert.deepEqual(sample(x, z), first);
  }
});

test("No terrain page can evict another resource to fill a transient camera gap", async () => {
  const game = new Game();
  const memory = new Memory({ ram: 16384 });
  const pinned = memory.reserve("Busy", { ram: 4 });
  const rocks = createScree(game.world, memory, h);
  game.use(rocks.partition);
  const eye = [1753, h(1753, 7024) + 5, 7024] as const;
  rocks.follow(eye);
  const [walls, blocks, chips] = rocks.select(eye);
  assert.ok(walls.length > 0 && !blocks.length && !chips.length);
  assert.equal(memory.status().ram.peak, 4);
  pinned.release();
  assert.ok(rocks.select(eye).every((row) => row.length > 0));
  assert.equal(memory.status().ram.peak, 16384);
  assert.equal(memory.status().count, 0);
  await game.dispose();
});

test("A stationary cut drops and restores loose stone shadows with its temporary seed budget", async (t) => {
  const game = new Game();
  const memory = new Memory({ ram: 16384 });
  const rocks = createScree(game.world, memory, h);
  const view = rockBatches(rockArt(), rocks);
  const eye = [1753, h(1753, 7024) + 5, 7024] as const;
  game.use(rocks.partition);
  rocks.follow(eye);
  t.after(async () => {
    await game.dispose();
    assert.equal(memory.status().count, 0);
  });
  const shadows = () =>
    view
      .update(eye)
      .filter((b) => b.shadowOnly)
      .map((b) => b.instances.map((i) => i.motionId));
  const [walls, loose] = shadows();
  assert.ok(walls?.length && loose?.length);
  const pinned = memory.reserve("Busy", { ram: 4 });
  try {
    assert.deepEqual(shadows(), [walls]);
    assert.equal(view.counts()[1], 0);
  } finally {
    pinned.release();
  }
  assert.deepEqual(shadows(), [walls, loose]);
  assert.ok(view.counts()[1] > 0);
  assert.equal(memory.status().denied, 0);
  assert.equal(memory.status().ram.peak, 16384);
});
