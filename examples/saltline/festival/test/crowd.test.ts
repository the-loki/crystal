import assert from "node:assert/strict";
import { test } from "node:test";
import type { MeshData } from "@crystal/renderer";
import { Memory } from "@crystal/resources";
import { trackPosition } from "../../road.ts";
import { audience, createCrowd } from "../crowd.ts";
import { stands } from "../stands.ts";

function renderer(limit = 1e6) {
  const data: MeshData[] = [];
  let count = 0;
  return {
    data,
    due: () => count,
    createMesh(mesh: MeshData) {
      if (count === limit) throw Error("Allocation denied");
      count++;
      data.push(mesh);
      return {
        destroy() {
          count--;
        },
      };
    },
  };
}

test("standing spectators use separate rows and leave the three stairways open", () => {
  const people = audience();
  assert.ok(people.length >= 640 && people.length < 1000);
  for (const site of stands) {
    const local = people.filter((p) => p.site === site);
    assert.ok(local.length > site.rows * 12);
    for (const [i, a] of local.entries()) {
      const [x, y, z] = a.origin;
      const along = (x - site.model[12]) * site.model[8] + (z - site.model[14]) * site.model[10];
      assert.ok(Math.abs(along) > 0.8 && Math.abs(along) < 7.94);
      assert.ok(y - site.model[13] > 1.1 && y - site.model[13] < 4.55);
      for (const b of local.slice(0, i))
        assert.ok(Math.hypot(x - b.origin[0], z - b.origin[2]) > 0.643);
    }
  }
  assert.deepEqual(people, audience());
});

test("waving, distance cuts, replay and teardown preserve stable crowd transforms and IDs", () => {
  const port = renderer(),
    memory = new Memory(),
    crowd = createCrowd(port, memory);
  const seats = (d: number, t: number) => {
    const view = crowd.update(trackPosition(d, 0, 3), t, d);
    const all = view.flatMap((b) => b.instances);
    const ids = all.map((i) => i.motionId);
    assert.equal(new Set(ids).size, ids.length);
    return all.map((i) => [i.motionId, ...i.model]);
  };
  const grid = seats(0, 1);
  assert.ok(grid.length > 262 && grid.length < 800);
  assert.equal(seats(741, 12).length, 0);
  assert.ok(seats(1780, 32).some((r) => String(r[0]).startsWith("wave/")));
  assert.notDeepEqual(grid, seats(0, 1.24));
  assert.deepEqual(grid, seats(0, 1));
  assert.ok(memory.status().ram.used > 0);
  assert.ok(port.data.length <= 48);
  let bytes = 0;
  for (const mesh of port.data) {
    assert.ok(mesh.vertices.every(Number.isFinite));
    assert.ok(mesh.indices.length / 3 < 1610);
    bytes += mesh.indices.byteLength + mesh.vertices.byteLength;
  }
  assert.ok(bytes < 4 * 1024 * 1024);
  crowd.destroy();
  crowd.destroy();
  assert.equal(memory.status().count, 0);
  assert.equal(port.due(), 0);
  const failed = renderer(4);
  assert.throws(() => createCrowd(failed, memory), /Allocation denied/);
  assert.equal(failed.due(), 0);
  assert.equal(memory.status().count, 0);
});
