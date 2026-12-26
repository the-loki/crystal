import assert from "node:assert/strict";

export async function verifyLighting(call, expected) {
  const bake = await call("jobs.stats");
  assert.equal(bake.completed, expected);
  assert.equal(bake.failed, 0);
  assert.ok(bake.closed && !bake.bytes && !bake.workers);
  assert.deepEqual((await call("jobs.list")).items, []);
  const stats = await call("stage.irradiance.stats");
  assert.equal(stats.cells.length, expected);
  const { id, min, max, fade } = stats.cells[0];
  const point = min.map((n, i) => (n + max[i]) / 2);
  const sample = async () =>
    (await call("stage.irradiance.sample", { point, normal: [0, 1, 0] })).irradiance;
  const rgb = await sample();
  assert.ok(
    rgb.some((channel) => channel > 0.01),
    "Expected a lit surface",
  );
  assert.ok((await call("stage.irradiance.unload", { id })).removed);
  const removed = await sample();
  assert.notDeepEqual(removed, rgb);
  await call("stage.irradiance.load", { id, fade });
  assert.deepEqual(await sample(), rgb);
  const base = await call("stage.grade.stats");
  await call("stage.grade.set", { kelvin: 5000 });
  assert.equal((await call("stage.grade.stats")).kelvin, 5000);
  await call("stage.grade.reset");
  assert.deepEqual(await call("stage.grade.stats"), base);
}
