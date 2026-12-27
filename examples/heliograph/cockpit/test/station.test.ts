import assert from "node:assert/strict";
import { test } from "node:test";
import { initial } from "../../flight/state.ts";
import { createCockpit, type Instruments } from "../index.ts";
import { workshop } from "./workshop.ts";

const shot: Instruments = {
  eye: [0, 0, 0],
  flight: { ...initial(0, 60, true), pitch: 0.04 },
  scan: 0,
  darkness: 0,
  time: 0,
};

test("The observation bow, coaming and covers leave the horizon and landing line clear", () => {
  const { renderer, points } = workshop();
  const pit = createCockpit(renderer);
  const batches = pit.update(shot);
  assert.ok(batches.every((b) => b.castShadow === false && !b.occluder));
  let roof = 0,
    rail = 0,
    console = 0;
  points(batches, ([x, y, z]) => {
    const d = Math.hypot(x, y, z);
    assert.ok(d > 0.64 && d < 3.6, "outside the cabin envelope");
    if (z >= 0) return;
    const a = Math.abs(x / z),
      b = y / -z;
    if (a < 0.38 && b > 0.54) roof++;
    if (a > 0.75 && a < 1.18 && Math.abs(b) < 0.28) rail++;
    if (a < 0.4 && b < -0.34 && b > -0.65) console++;
    assert.ok(a > 0.72 || b > 0.4 || b < -0.28, `blocked on axis ${a.toFixed(3)} ${b.toFixed(3)}`);
  });
  assert.ok(roof && rail && console);
  pit.destroy();
});

test("Flight frames reuse owned meshes, batches and motion identities", () => {
  const { renderer, meshes, materials } = workshop();
  const pit = createCockpit(renderer);
  const rows = pit.update(shot);
  const item = rows[0].instances[0];
  const n = meshes.size;
  for (let i = 0; i < 121; i++) {
    const x = 15482 - i * 5;
    const fresh = pit.update({ ...shot, eye: [x, 530, 822], time: i / 60 });
    assert.equal(fresh, rows);
    assert.equal(fresh[0].instances[0], item);
    assert.equal(item.model[12], x);
    assert.equal(meshes.size, n);
  }
  assert.ok(n > 1 && n <= 16);
  const stats = pit.inspect();
  assert.equal(stats.meshes, meshes.size);
  assert.ok(stats.bytes < 8 * 1024 * 1024 && stats.triangles < 130000);
  pit.destroy();
  pit.destroy();
  assert.equal(meshes.size, 0);
  assert.equal(materials.size, 0);
  assert.equal(pit.inspect().bytes, 0);
  assert.throws(() => pit.update(shot));
});

test("Construction releases all completed parts when an upload is denied", () => {
  const { renderer, meshes, materials } = workshop(1);
  assert.throws(() => createCockpit(renderer), /Mesh allowance/);
  assert.equal(meshes.size, 0);
  assert.equal(materials.size, 0);
});

test("A rejected material releases the current mesh and all earlier resources", () => {
  const { renderer, meshes, materials } = workshop();
  const create = renderer.createMaterial;
  renderer.createMaterial = (options) => {
    if (materials.size === 5) throw Error("Material allocation failed");
    return create(options);
  };
  assert.throws(() => createCockpit(renderer), /Material allocation/);
  assert.equal(meshes.size, 0);
  assert.equal(materials.size, 0);
});

test("Invalid telemetry is rejected before changing a reused instance", () => {
  const { renderer } = workshop();
  const pit = createCockpit(renderer);
  const first = pit.update(shot)[0].instances[0];
  const original = first.model.slice();
  for (const bad of [
    { time: NaN },
    { scan: 1.001 },
    { darkness: -0.5 },
    { flight: { ...shot.flight, climb: Infinity } },
  ]) {
    assert.throws(() => pit.update({ ...shot, eye: [88, 99, 11], ...bad }), RangeError);
    assert.deepEqual(first.model, original);
  }
  pit.destroy();
});

test("A sidelong scan remains legible through either quarter window without drawing another batch", () => {
  const { renderer, points } = workshop();
  const pit = createCockpit(renderer);
  const rows = pit.update({ ...shot, scan: 0.5 });
  assert.equal(rows.length, 10);
  const port = new Set<number>(),
    starboard = new Set<number>();
  points(rows, ([x, y, z], kind, tag) => {
    if (kind !== 2405 || y > -0.32 || Math.abs(z) > 0.47) return;
    if (x < -0.72) port.add(tag);
    if (x > 0.72) starboard.add(tag);
  });
  assert.ok(port.size >= 5 && starboard.size >= 5);
  assert.deepEqual(port, starboard);
  pit.destroy();
});

test("The aft data recorder repeats actual scan progress below the unobstructed rear horizon", () => {
  const { renderer, points } = workshop();
  const pit = createCockpit(renderer);
  const rows = pit.update({ ...shot, scan: 0.73 });
  const tags = new Set<number>();
  points(rows, ([x, y, z], kind, tag) => {
    if (kind === 2405 && z > 0.7 && Math.abs(x) < 0.31) {
      assert.ok(y < -0.31);
      tags.add(tag);
    }
  });
  assert.ok(tags.size >= 8);
  pit.destroy();
});
