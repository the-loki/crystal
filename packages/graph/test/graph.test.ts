import assert from "node:assert/strict";
import { test } from "node:test";
import { compileGraph, type Pass } from "../src/index.ts";

function pass(name: string, reads: string[], writes: string[], sideEffect = false): Pass<string[]> {
  return { name, reads, writes, sideEffect, run: (log) => log.push(name) };
}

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
