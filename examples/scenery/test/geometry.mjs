import assert from "node:assert/strict";

export async function verifyScans(page, call, expected) {
  const { parts: initial } = await call("stage.geometry.stats");
  assert.equal(initial.length, expected);
  assert.ok(initial.some((p) => p.camera.triangles > 0));
  await call("stage.geometry.settle");
  await call("game.step", { count: 1 });
  const { parts, io } = await call("stage.geometry.stats");
  assert.ok(io.loads > 0 && io.errors === 0);
  assert.ok(
    io.compressedHits < io.loads,
    `Repeated geometry decodes on startup: ${io.compressedHits} for ${io.loads} blocks`,
  );
  assert.ok(
    parts.every((p) => p.views > 0 && p.residentBytes <= p.maxBytes && p.feedback.errors === 0),
  );
  assert.ok(parts.every((p) => Object.keys(p.failed).length === 0));
  assert.ok(
    parts.every((p) => p.budgetLimited === 0),
    "Missing room for the opening shot",
  );
  const root = await call("stage.geometry.page", { part: 0, id: 0 });
  assert.ok(root.resident);
  const transfers = await page.evaluate(() =>
    performance.getEntriesByType("resource").map((e) => new URL(e.name).pathname),
  );
  const blocks = transfers.filter((path) => path.endsWith(".cgb"));
  assert.ok(blocks.length > 0);
  assert.equal(blocks.length, new Set(blocks).size, "Cold start downloaded a geometry block twice");
  assert.ok(
    !transfers.some((path) => path.endsWith(".glb.gz")),
    "Virtual models should not fetch GLB alternatives",
  );
}
