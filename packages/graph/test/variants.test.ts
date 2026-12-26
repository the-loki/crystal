import assert from "node:assert/strict";
import { test } from "node:test";
import { Catalog } from "@crystal/agent";
import { type Pass, RenderGraph } from "@crystal/graph";
import { graphOperations } from "@crystal/graph/agent";

function stage(
  name: string,
  reads: string[],
  writes: string[],
  sideEffect = false,
): Pass<string[]> {
  return {
    name,
    reads,
    writes,
    sideEffect,
    run: (log) => {
      log.push(name);
    },
  };
}
function path() {
  return new RenderGraph<string[]>(
    {
      inputs: ["view"],
      outputs: ["screen"],
      choices: { fog: ["off", "height", "volume"], depth: ["stored", "discard"] },
    },
    ({ fog, depth }) => [
      stage("Present", [fog === "off" ? "color" : "fogged"], ["screen"]),
      stage("Forward", ["view"], depth === "stored" ? ["color", "depth"] : ["color"]),
      ...(fog === "off" ? [] : [stage(fog, ["color", "depth"], ["fogged"])]),
      stage("Probe", ["view"], ["debug"]),
    ],
  );
}

test("A preview shows producers and consumers, including culled nodes, without changing the live graph", () => {
  const graph = path();
  const proposal = graph.preview({ fog: "volume" });
  assert.deepEqual(proposal.passes, ["Forward", "volume", "Present"]);
  assert.deepEqual(proposal.culled, ["Probe"]);
  assert.deepEqual(proposal.lifetimes, [
    { name: "color", first: 0, last: 1 },
    { name: "depth", first: 0, last: 1 },
    { name: "fogged", first: 1, last: 2 },
  ]);
  assert.deepEqual(
    proposal.nodes.find((p) => p.name === "volume"),
    {
      name: "volume",
      reads: ["color", "depth"],
      writes: ["fogged"],
      sideEffect: false,
      active: true,
    },
  );
  assert.equal(proposal.nodes.find((p) => p.name === "Probe")?.active, false);
  proposal.nodes[0].writes.length = 0;
  proposal.selection.fog = "other";
  assert.equal(graph.inspect().selection.fog, "off");
  assert.deepEqual(graph.inspect().passes, ["Forward", "Present"]);
  assert.ok(graph.preview().nodes[0].writes.length);
});

test("A multi-setting edit recompiles atomically and the last valid passes survive invalid changes", () => {
  const graph = path();
  const { revision } = graph.inspect();
  const first = graph.select({ fog: "height" }, revision);
  assert.equal(first.revision, revision + 1);
  assert.throws(() => graph.select({ fog: "off" }, revision), /revision/);
  assert.throws(() => graph.select({ depth: "discard" }), /depth/);
  assert.throws(() => graph.select({ fog: "arbitrary" }), /choice/);
  assert.throws(() => graph.preview({ unknown: "ignored" }), /choice/);
  assert.throws(() => graph.select(JSON.parse('{"__proto__":"unknown"}')), /choice/);
  assert.deepEqual(graph.inspect(), first);
  const log: string[] = [];
  graph.run(log);
  assert.deepEqual(log, ["Forward", "height", "Present"]);
  const next = graph.select({ depth: "discard", fog: "off" });
  assert.deepEqual(next.passes, ["Forward", "Present"]);
  assert.equal(graph.select({ fog: "off" }).revision, next.revision);
});

test("A trusted module can insert, rewire and remove a pass while a failed edit is isolated", () => {
  const graph = path();
  const remove = graph.use("grade", (passes) => [
    ...passes.map((p) => (p.name === "Present" ? { ...p, reads: ["graded"] } : p)),
    stage("Grade", ["color"], ["graded"]),
  ]);
  assert.deepEqual(graph.inspect().passes, ["Forward", "Grade", "Present"]);
  assert.throws(() => graph.use("grade", (p) => p), /duplicate/i);
  assert.throws(() => graph.use("cycle", (p) => [...p, stage("cycle", ["A"], ["A"])]), /cycle/);
  const capture = graph.use("capture", (p) => [...p, stage("Capture", ["graded"], [], true)]);
  assert.throws(remove, /graded/);
  assert.ok(graph.inspect().passes.includes("Capture"));
  capture();
  remove();
  remove();
  assert.deepEqual(graph.inspect().passes, ["Forward", "Present"]);
});

test("Pass edits cannot replace an executing plan, including a nested edit during compilation", () => {
  const graph = path();
  const remove = graph.use("recursion", (passes) => [
    ...passes,
    {
      name: "Guard",
      sideEffect: true,
      run: () => {
        graph.select({ fog: "volume" });
      },
    },
  ]);
  assert.throws(() => graph.run([]), /executing/i);
  remove();
  assert.throws(
    () =>
      graph.use("nested", (p) => {
        graph.select({ fog: "volume" });
        return p;
      }),
    /compiling/i,
  );
  assert.equal(graph.inspect().selection.fog, "off");
  graph.select({ fog: "height" });
  assert.ok(graph.inspect().passes.includes("height"));
});

test("Remote callers can preview only exposed choices and reject stale revisions", async () => {
  const graph = path();
  const registry = new Catalog();
  const uninstall = registry.install(graphOperations(graph, "fx"));
  const reader = registry.connect(["read"]),
    writer = registry.connect(["write", "debug"]);
  const before = await reader.invoke("fx.stats");
  assert.ok(before.ok);
  assert.equal((await reader.invoke("fx.preview")).ok, false);
  const revision = graph.revision;
  const selection = { fog: "height" };
  assert.equal((await writer.invoke("fx.preview", { selection })).ok, true);
  assert.equal(graph.selection.fog, "off");
  assert.equal(
    (await writer.invoke("fx.select", { revision, selection: { fog: "custom" } })).ok,
    false,
  );
  assert.equal(
    (await writer.invoke("fx.select", { revision, selection: { extra: "bad" } })).ok,
    false,
  );
  assert.equal((await writer.invoke("fx.select", { revision, selection })).ok, true);
  assert.equal(
    (await writer.invoke("fx.select", { revision, selection: { fog: "off" } })).ok,
    false,
  );
  assert.equal(graph.selection.fog, "height");
  uninstall();
  assert.equal((await reader.invoke("fx.stats")).ok, false);
});
