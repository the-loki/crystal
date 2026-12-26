import assert from "node:assert/strict";
import { test } from "node:test";
import { Game } from "@crystal/core";
import { Memory } from "@crystal/resources";
import { allowsRock, createScree, outcrops } from "../terrain/rocks.ts";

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

test("An ECS observer streams all three levels of stone without retaining evicted cells", async () => {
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
