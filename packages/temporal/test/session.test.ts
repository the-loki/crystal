import assert from "node:assert/strict";
import { test } from "node:test";
import { type NativeHost, TemporalSession } from "@crystal/temporal";
import { frame, select, texture } from "./inputs.ts";

function recordingHost() {
  const trace: string[] = [];
  let fail = false;
  const host: NativeHost = {
    api: "vulkan",
    device: "gpu0",
    open(_selection, first) {
      const view = first.frame.view;
      trace.push(`open ${view}`);
      return {
        acquire(job) {
          trace.push(`wait ${job.frame.command.inputsReady}`);
        },
        evaluate(job) {
          trace.push(`evaluate ${job.frame.view}`);
          if (fail) throw Error("host rejected dispatch");
        },
        publish(job) {
          trace.push(`signal ${job.frame.command.outputReady}`);
        },
        cancel() {
          trace.push(`cancel ${view}`);
        },
        retire(after) {
          trace.push(`retire ${view} ${after ?? "none"}`);
        },
      };
    },
  };
  return {
    trace,
    host,
    reject(value: boolean) {
      fail = value;
    },
  };
}

test("Successful frames update only their own history and retain immutable camera transforms", () => {
  const { trace, host } = recordingHost();
  const session = new TemporalSession(select("dlss"), host);
  const first = frame();
  first.camera.view[12] = -2;
  assert.equal(session.run(first).reset, true);
  first.camera.view[12] = 99;
  const rear = frame("rear");
  rear.camera.view[12] = -8;
  assert.equal(session.run(rear).reset, true);
  const next = frame("main", 2);
  next.camera.view[12] = -5;
  const job = session.run(next);
  assert.equal(job.provider, "dlss");
  assert.equal(job.reset, false);
  assert.equal(job.params.clipToPrevClip[12], 3);
  assert.equal(job.params.prevClipToClip[12], -3);
  assert.throws(() => session.run(next), /frame/);
  assert.deepEqual(trace.slice(0, 4), [
    "open main",
    "wait input1",
    "evaluate main",
    "signal output1",
  ]);
  session.release("main");
  assert.equal(trace.at(-1), "retire main output2");
  assert.equal(session.run(frame("rear", 2)).reset, false);
  session.destroy();
  session.destroy();
  assert.equal(trace.at(-1), "retire rear output2");
  assert.throws(() => session.run(frame()), /destroyed/);
});

test("Cuts and frame gaps reset history, while input size changes retire the context", () => {
  const { host, trace } = recordingHost();
  const session = new TemporalSession(select("fsr"), host);
  session.run(frame());
  assert.equal(session.run(frame("main", 3)).reset, true);
  assert.equal(session.run({ ...frame("main", 4), reset: true }).reset, true);
  const native = frame("main", 5);
  native.quality = "native";
  native.color = texture("color", "rgba16float", 1920, 1080);
  native.depth = texture("depth", "depth32float", 1920, 1080);
  Object.assign(native.motion, { width: 1920, height: 1080 });
  assert.equal(session.run(native).reset, true);
  assert.deepEqual(trace.slice(-5), [
    "retire main output4",
    "open main",
    "wait input5",
    "evaluate main",
    "signal output5",
  ]);
  session.destroy();
});

test("Failed evaluation never publishes an output and poisons no future history", () => {
  const { host, trace, reject } = recordingHost();
  assert.throws(() => new TemporalSession(select("xess"), { ...host, device: "wrong" }), /device/);
  const session = new TemporalSession(select("xess"), host);
  assert.throws(() => session.run({ ...frame(), deltaMs: -1 }), /time/);
  assert.equal(trace.length, 0);
  session.run(frame());
  reject(true);
  assert.throws(() => session.run(frame("main", 2)), /rejected/);
  assert.deepEqual(trace.slice(-3), ["evaluate main", "cancel main", "retire main output1"]);
  assert.ok(!trace.includes("signal output2"));
  reject(false);
  assert.ok(session.run(frame("main", 2)).reset);
  session.destroy();
});
