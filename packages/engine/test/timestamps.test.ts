import assert from "node:assert/strict";
import { test } from "node:test";
import type { GPUFrame } from "@crystal/gpu";
import { Memory } from "@crystal/resources";
import { type GPUSummary, GPUTimer, type TimedPass } from "../src/timestamps.ts";

Object.assign(globalThis, {
  GPUBufferUsage: { QUERY_RESOLVE: 512, COPY_SRC: 4, COPY_DST: 8, MAP_READ: 1 },
  GPUMapMode: { READ: 1 },
});

// Hold mappings until the test chooses which submitted frame completes next.
function fixture(limit = 3, memory = new Memory()) {
  const maps: { done: () => void; fail: () => void; values: BigUint64Array }[] = [];
  let resolve!: () => void;
  const promise = new Promise<void>((done) => {
    resolve = done;
  });
  const retired = { promise, resolve };
  let destroyed = 0;
  function destroy() {
    destroyed++;
  }
  const device = {
    queue: { onSubmittedWorkDone: () => retired.promise },
    createQuerySet: () => ({ destroy }),
    createBuffer: ({ size }: { size: number }) => {
      const values = new BigUint64Array(size / 8);
      return {
        destroy,
        mapAsync: () => new Promise<void>((done, fail) => maps.push({ done, fail, values })),
        getMappedRange: () => values.buffer,
        unmap() {},
      };
    },
  } as unknown as GPUDevice;
  const timer = new GPUTimer(device, memory, limit);
  function frame() {
    const summary: GPUSummary = { status: "no-frame", ms: null, passes: 0, skipped: 0 };
    const passes: TimedPass[] = [];
    const submit: (() => void)[] = [];
    const commands = {
      afterSubmit: (cb: () => void) => submit.push(cb),
      encoder: {
        beginComputePass: () => ({ end() {} }),
        resolveQuerySet() {},
        copyBufferToBuffer() {},
      },
    } as unknown as GPUFrame;
    const clock = timer.begin(commands, summary, passes);
    return {
      clock,
      summary,
      passes,
      submit() {
        clock?.end();
        for (const cb of submit) cb();
        clock?.cancel();
      },
    };
  }
  return { timer, memory, maps, frame, retired, destroyed: () => destroyed };
}

test("GPU readbacks never stall the fourth frame or confuse out-of-order samples", async () => {
  const { frame, memory, maps, timer, retired, destroyed } = fixture();
  const [first, second, third] = [frame(), frame(), frame()];
  assert.equal(maps.length, 0);
  first.submit();
  second.submit();
  third.submit();
  assert.equal(frame().summary.status, "busy");
  assert.equal(memory.status().count, 3);
  assert.equal(memory.status().ram.used, 3120);
  assert.equal(memory.status().vram.used, 9360);
  const base = 2n ** 60n;
  maps[1].values.set([base, base + 101n]);
  maps[1].done();
  await Promise.resolve();
  assert.equal(second.summary.ms, 0.000101);
  assert.equal(first.summary.status, "pending");
  const fourth = frame();
  fourth.submit();
  assert.equal(memory.status().count, 3);
  maps[0].fail();
  maps[2].values.set([base, base - 1n]);
  maps[2].done();
  await Promise.resolve();
  assert.equal(first.summary.status, "failed");
  assert.equal(third.summary.status, "invalid");
  assert.equal(third.summary.ms, null);
  assert.equal(fourth.summary.status, "pending");
  timer.dispose();
  assert.equal(destroyed(), 9);
  assert.equal(memory.status().vram.pending, 3120);
  maps[3].fail();
  retired.resolve();
  await retired.promise;
  assert.equal(memory.status().count, 0);
});

test("An extended capture only allocates occupied slots and reuses the next available mapping", async () => {
  const { frame, memory, maps, timer, retired } = fixture(16);
  assert.equal(memory.status().count, 0);
  const pool = Array.from({ length: 16 }, frame);
  for (const entry of pool) entry.submit();
  assert.equal(maps.length, 16);
  assert.equal(memory.status().ram.used, 16 * 1040);
  assert.equal(memory.status().vram.used, 16 * 3120);
  assert.equal(frame().summary.status, "busy");
  maps[12].done();
  await Promise.resolve();
  assert.equal(pool[12].summary.status, "ready");
  assert.equal(pool[0].summary.status, "pending");
  const extra = frame();
  extra.clock?.cancel();
  assert.equal(extra.summary.status, "failed");
  frame().submit();
  assert.equal(maps.length, 17);
  assert.equal(memory.status().count, 16);
  timer.dispose();
  assert.equal(memory.status().vram.pending, 16 * 3120);
  for (const mapping of maps) mapping.fail();
  retired.resolve();
  await retired.promise;
  assert.equal(memory.status().count, 0);
});

test("An extended capture respects the shared budget and recovers after a failed mapping", async () => {
  const { frame, memory, maps, timer } = fixture(16, new Memory({ vram: 3120 }));
  frame().submit();
  assert.equal(frame().summary.status, "budget");
  assert.equal(memory.status().count, 1);
  maps[0].fail();
  await Promise.resolve();
  const next = frame();
  assert.ok(next.clock);
  next.clock.cancel();
  timer.dispose();
  assert.equal(memory.status().count, 0);
});

test("Aborted draws reuse a slot and extra passes never overrun its timestamp range", async () => {
  const { frame, memory, maps, timer } = fixture();
  const aborted = frame();
  aborted.clock?.cancel();
  assert.equal(aborted.summary.status, "failed");
  const sample = frame();
  assert.ok(sample.clock);
  sample.clock.plugin = "trees";
  for (let i = 0; i < 67; i++) {
    const pair: GPUComputePassDescriptor["timestampWrites"] = sample.clock.write(
      "leaf",
      "render",
      i + 1,
    );
    assert.equal(pair?.endOfPassWriteIndex, i < 64 ? 3 + i * 2 : undefined);
  }
  sample.submit();
  assert.equal(memory.status().count, 1);
  assert.equal(sample.summary.skipped, 3);
  assert.equal(sample.summary.passes, 64);
  maps[0].values.set([0n, 3000000n, 5n, 4n, 6n, 7n, 0n, 2n ** 60n]);
  maps[0].done();
  await Promise.resolve();
  assert.equal(sample.summary.ms, 3);
  assert.equal(sample.passes[0].ms, null);
  assert.equal(sample.passes[1].ms, 0.000001);
  assert.equal(sample.passes[2].ms, null);
  assert.equal(sample.passes[63].plugin, "trees");
  assert.equal(sample.passes[63].parent, 64);
  timer.dispose();
  assert.equal(memory.status().count, 0);
});
