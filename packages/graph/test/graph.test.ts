import assert from "node:assert/strict";
import { test } from "node:test";
import { compileGraph, type Pass, type PassTiming, timedPass, tracePasses } from "../src/index.ts";

function pass(name: string, reads: string[], writes: string[], sideEffect = false): Pass<string[]> {
  return { name, reads, writes, sideEffect, run: (log) => log.push(name) };
}

test("Only the active frame encoder receives timestamp writes, linked to the current graph pass", () => {
  const encoder = {} as GPUCommandEncoder;
  const querySet = {} as GPUQuerySet;
  const render: GPURenderPassDescriptor = { label: "Trees", colorAttachments: [] };
  const compute: GPUComputePassDescriptor = { label: "Cull" };
  const custom = { ...render, timestampWrites: { querySet, endOfPassWriteIndex: 1 } };
  const log: unknown[] = [];
  const plan = compileGraph(
    [
      {
        name: "Forest",
        sideEffect: true,
        run() {
          assert.equal(timedPass({} as GPUCommandEncoder, render), render);
          assert.equal(timedPass(encoder, custom), custom);
          assert.equal(timedPass(encoder, render).timestampWrites?.querySet, querySet);
          assert.equal(render.timestampWrites, undefined);
        },
      },
    ],
    { outputs: [] },
  );
  assert.equal(timedPass(encoder, render), render);
  tracePasses(
    () => {},
    () => {
      plan.run(undefined);
      assert.equal(timedPass(encoder, compute), compute);
    },
    {
      encoder,
      write(name, kind, parent) {
        log.push([name, kind, parent]);
        return parent
          ? { querySet, beginningOfPassWriteIndex: 0, endOfPassWriteIndex: 1 }
          : undefined;
      },
    },
  );
  assert.deepEqual(log, [
    ["Trees", "render", 1],
    ["Cull", "compute", 0],
  ]);
  assert.equal(timedPass(encoder, render), render);
});

test("The presentation dependency chain and requested readbacks survive culling", () => {
  const plan = compileGraph(
    [
      pass("present", ["hdr"], ["screen"]),
      pass("shade", ["visible", "camera"], ["hdr"]),
      pass("occlusion", ["camera"], ["hiz"]),
      pass("cull", ["camera"], ["visible"]),
      pass("capture", ["visible"], [], true),
    ],
    { outputs: ["screen"], inputs: ["camera"] },
  );
  const log: string[] = [];
  plan.run(log);
  assert.deepEqual(log, ["cull", "shade", "present", "capture"]);
  assert.deepEqual(plan.inspect().culled, ["occlusion"]);
});

test("Invalid dependencies fail during compilation, before encoding any commands", () => {
  const compile = (...passes: Pass<string[]>[]) =>
    compileGraph(passes, { outputs: ["screen"], inputs: ["camera"] });
  assert.throws(() => compile(), /screen/);
  assert.throws(() => compile(pass("sky", ["sun"], ["screen"])), /sun.*sky/);
  assert.throws(() => compile(pass("a", [], ["screen"]), pass("b", [], ["screen"])), /screen/);
  assert.throws(() => compile(pass("a", [], ["screen"]), pass("a", [], ["fog"])), /pass.*a/);
  assert.throws(() => compile(pass("a", [], ["screen", "camera"])), /camera/);
  assert.throws(
    () => compile(pass("a", ["depth"], ["screen"]), pass("b", ["screen"], ["depth"])),
    /a -> b -> a/,
  );
});

test("Temporary slots are shared only for matching, disjoint resource lifetimes", () => {
  const plan = compileGraph(
    [
      pass("light", ["camera"], ["a", "depth"]),
      pass("fog", ["a", "depth"], ["b"]),
      pass("bloom", ["b"], ["c"]),
      pass("dither", ["c"], ["d"]),
      pass("final", ["d"], ["target"]),
    ],
    { outputs: ["target"], inputs: ["camera"] },
  );
  assert.deepEqual(plan.slots({ a: "hdr", depth: "depth", b: "hdr", c: "hdr", d: "rgba" }), [
    { name: "a", first: 0, last: 1, slot: 0 },
    { name: "depth", first: 0, last: 1, slot: 1 },
    { name: "b", first: 1, last: 2, slot: 2 },
    { name: "c", first: 2, last: 3, slot: 0 },
    { name: "d", first: 3, last: 4, slot: 3 },
  ]);
  assert.throws(() => plan.slots({ target: "hdr" }), /target/);
});

test("A synchronous trace sees only active passes and restores its parent after a failed draw", () => {
  const plan = compileGraph([pass("unused", [], ["debug"]), pass("sky", [], ["screen"])], {
    outputs: ["screen"],
  });
  const broken = compileGraph(
    [
      {
        name: "clouds",
        sideEffect: true,
        run() {
          throw Error("Bad target");
        },
      },
    ],
    { outputs: [] },
  );
  const main: PassTiming[] = [],
    inner: PassTiming[] = [];
  const log: string[] = [];
  tracePasses(
    (s) => main.push(s),
    () => {
      plan.run(log);
      assert.throws(
        () =>
          tracePasses(
            (s) => inner.push(s),
            () => broken.run(log),
          ),
        /Bad target/,
      );
      plan.run(log);
    },
  );
  plan.run(log);
  assert.deepEqual(log, ["sky", "sky", "sky"]);
  assert.deepEqual(
    main.map((t) => [t.name, t.failed]),
    [
      ["sky", false],
      ["sky", false],
    ],
  );
  assert.deepEqual(
    inner.map((t) => [t.name, t.failed]),
    [["clouds", true]],
  );
  for (const t of [...main, ...inner]) assert.ok(t.cpuEncodeMs >= 0);
});

test("Nested render plans link repeated passes to their caller and separate exclusive encoding time", () => {
  const child = compileGraph([pass("Forward", [], ["color"])], { outputs: ["color"] });
  const outer = compileGraph<string[]>(
    [
      { name: "Reflection", writes: ["mirror"], run: child.run },
      { name: "Garden", reads: ["mirror"], writes: ["screen"], run: child.run },
    ],
    { outputs: ["screen"] },
  );
  const timings: PassTiming[] = [];
  tracePasses(
    (t) => timings.push(t),
    () => outer.run([]),
  );
  const [mirror, reflection, screen, garden] = timings;
  assert.deepEqual(
    timings.map((t) => [t.name, t.id, t.parent]),
    [
      ["Forward", 2, 1],
      ["Reflection", 1, 0],
      ["Forward", 4, 3],
      ["Garden", 3, 0],
    ],
  );
  for (const [nested, parent] of [
    [mirror, reflection],
    [screen, garden],
  ]) {
    assert.equal(nested.cpuEncodeMs, nested.cpuSelfMs);
    assert.ok(parent.cpuSelfMs >= 0);
    assert.ok(Math.abs(parent.cpuSelfMs + nested.cpuEncodeMs - parent.cpuEncodeMs) < 1e-8);
  }
});

test("Texture slots ignore culled products but reject misspelled, imported and exported resources", () => {
  const graph = compileGraph(
    [
      pass("base", ["camera"], ["scene"]),
      pass("offline", ["scene"], ["unused"]),
      pass("display", ["scene"], ["screen"]),
    ],
    { inputs: ["camera"], outputs: ["screen"] },
  );
  assert.deepEqual(graph.slots({ scene: "rgba", unused: "hdr" }), [
    { name: "scene", first: 0, last: 1, slot: 0 },
  ]);
  for (const name of ["camera", "screen", "undeclared"])
    assert.throws(() => graph.slots({ [name]: "rgba" }), /transient/);
});
