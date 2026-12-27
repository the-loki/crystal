import assert from "node:assert/strict";
import test from "node:test";
import { Memory } from "@crystal/resources";
import { TileRequests } from "../../src/texture/requests.ts";
import { proceduralTiles } from "../../src/texture/tiles.ts";

test("a late tile remains charged while cancelling and cannot replace a second request", async () => {
  const memory = new Memory({ ram: 128 });
  let resolve!: (tile: Uint8Array) => void;
  const data = new Promise<Uint8Array>((ok) => {
    resolve = ok;
  });
  let n = 0;
  const requests = new TileRequests(
    {
      tileSize: 2,
      root: () => new Uint8Array(64),
      load: () => (++n === 1 ? data : new Uint8Array(64).fill(3)),
    },
    2,
    memory,
  );
  requests.request([1]);
  requests.request([]);
  requests.request([1]);
  assert.equal(memory.status().ram.used, 128);
  resolve(new Uint8Array(64).fill(8));
  await requests.wait();
  assert.equal(requests.get(1)[0], 3);
  assert.equal(memory.status().ram.used, 64);
  requests.consume(1);
  assert.equal(memory.status().ram.used, 0);
});
test("procedural neighboring tiles overlap by the filtering border", async () => {
  const source = proceduralTiles(8, (u, v) => [255 * u, 255 * v, 0, 255]);
  const a = await source.load({ level: 1, x: 0, y: 0 }, new AbortController().signal);
  const b = await source.load({ level: 1, x: 1, y: 0 }, new AbortController().signal);
  for (let row = 0; row < 10; row++) {
    const offset = row * 40;
    assert.deepEqual(a.subarray(offset + 32, offset + 40), b.subarray(offset, offset + 8));
  }
});
