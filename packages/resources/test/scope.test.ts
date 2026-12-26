import assert from "node:assert/strict";
import { test } from "node:test";
import { ResourceScope } from "../src/index.ts";

test("a scene releases resources in reverse order, even if one fails and another reenters", () => {
  const out: string[] = [];
  const scope = new ResourceScope();
  const mesh = scope.own({
    destroy() {
      out.push("mesh");
    },
  });
  assert.equal(typeof mesh.destroy, "function");
  scope.defer(() => {
    out.push("unbind");
    throw Error("effect failed");
  });
  const child = scope.own(new ResourceScope());
  child.defer(() => {
    out.push("observer");
    scope.destroy();
  });
  assert.throws(() => scope.destroy(), /effect failed/);
  assert.deepEqual(out, ["observer", "unbind", "mesh"]);
  scope.destroy();
  assert.equal(out.length, 3);
  assert.throws(() => scope.defer(() => {}), /closed/);
  const late = {
    destroy() {
      out.push("late");
    },
  };
  assert.throws(() => scope.own(late), /closed/);
  assert.equal(out.at(-1), "late");
});

test("a partially constructed feature unwinds the acquired GPU objects", () => {
  const out: number[] = [];
  assert.throws(
    () =>
      ResourceScope.build((scope) => {
        scope.defer(() => out.push(1));
        scope.defer(() => out.push(2));
        throw RangeError("allocation");
      }),
    RangeError,
  );
  assert.deepEqual(out, [2, 1]);
  const owner = ResourceScope.build((scope) => {
    scope.defer(() => out.push(3));
    return { count: 4 };
  });
  assert.equal(owner.count, 4);
  assert.equal(out.length, 2);
  owner.destroy();
  assert.deepEqual(out, [2, 1, 3]);
});

test("teardown errors preserve a failed creation and aggregate subsequent failures", () => {
  assert.throws(
    () =>
      ResourceScope.build((scope) => {
        scope.defer(() => {
          throw Error("scene");
        });
        scope.defer(() => {
          throw Error("mesh");
        });
        throw Error("pipeline");
      }),
    (e) =>
      e instanceof AggregateError &&
      e.errors.map((x) => x.message).join("-") === "pipeline-mesh-scene",
  );
});

test("async scenes unwind plug-ins and pending transfers if the last await rejects", async () => {
  const log: string[] = [];
  await assert.rejects(
    ResourceScope.load(async (scope) => {
      scope.defer(() => log.push("device"));
      await Promise.resolve();
      scope.defer(() => log.push("texture"));
      throw Error("incomplete");
    }),
    /incomplete/,
  );
  assert.deepEqual(log, ["texture", "device"]);
  const scene = await ResourceScope.load(async (scope) => {
    scope.defer(() => log.push("rest"));
    return { name: "next" };
  });
  assert.equal(scene.name, "next");
  scene.destroy();
  assert.equal(log.at(-1), "rest");
});
