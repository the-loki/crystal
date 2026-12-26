import assert from "node:assert/strict";
import { test } from "node:test";
import { prepareTemporal } from "@crystal/temporal";
import { frame, select, texture } from "./inputs.ts";

test("FSR receives HDR input, pixel motion, the frame duration in milliseconds and mask semantics", () => {
  const input = frame();
  input.camera.invertedDepth = true;
  input.reactive = texture("particles", "r8unorm");
  const job = prepareTemporal(select("fsr"), input);
  assert.equal(job.provider, "fsr");
  assert.equal(job.reset, true);
  assert.deepEqual(job.params.motionVectorScale, [1, 1]);
  assert.deepEqual(job.params.jitterOffset, [0.25, -0.375]);
  assert.equal(job.params.frameTimeDelta, 16);
  assert.equal(job.params.preExposure, 2);
  assert.equal(job.params.cameraNear, 500);
  assert.equal(job.params.cameraFar, 0.1);
  assert.equal(job.params.autoExposure, true);
  assert.equal(job.frame.reactive?.id, "particles");
});

test("XeSS uses low-resolution motion with depth and explicit API access requirements", () => {
  const input = frame();
  input.exposure = texture("exposure", "r32float", 1, 1);
  input.responsive = texture("hair", "r8unorm");
  const vk = prepareTemporal(select("xess"), input);
  assert.equal(vk.provider, "xess");
  assert.equal(vk.params.inputState, "VK_IMAGE_LAYOUT_SHADER_READ_ONLY_OPTIMAL");
  assert.equal(vk.params.outputState, "VK_IMAGE_LAYOUT_GENERAL");
  assert.equal(vk.params.exposureMultiplier, 0.5);
  assert.equal(vk.params.autoExposure, false);
  assert.equal(vk.params.responsiveMask, true);
  assert.equal(vk.params.jitterOffsetY, -0.375);
  assert.deepEqual(vk.params.velocityScale, [1, 1]);
  const dx = prepareTemporal(select("xess", "d3d12"), input);
  assert.equal(dx.provider, "xess");
  assert.equal(dx.params.inputState, "D3D12_RESOURCE_STATE_NON_PIXEL_SHADER_RESOURCE");
  assert.equal(dx.params.outputState, "D3D12_RESOURCE_STATE_UNORDERED_ACCESS");
});

test("Streamline obtains normalized motion, unjittered matrices and viewport-specific tags", () => {
  const input = frame("rear");
  input.camera.view[12] = -4;
  input.camera.projection[0] = 2;
  const sl = prepareTemporal(select("dlss"), input);
  assert.equal(sl.provider, "dlss");
  assert.deepEqual(sl.params.mvecScale, [1 / 1280, 1 / 720]);
  assert.equal(sl.params.cameraViewToClip[0], 2);
  assert.equal(sl.params.clipToCameraView[0], 0.5);
  assert.equal(sl.params.cameraPosition[0], 4);
  assert.deepEqual(sl.params.jitterOffset, [0.25, -0.375]);
  assert.equal(sl.params.tags.kBufferTypeDepth.id, "depth");
  assert.equal(sl.params.viewport, "rear");
  assert.equal(sl.params.useAutoExposure, true);
});

test("The native boundary rejects cross-device, untracked, aliased and incompatible resources", () => {
  const provider = select("fsr");
  const input = frame();
  const color = input.color;
  for (const change of [
    { id: "" },
    { device: "gpu1" },
    { state: "" },
    { width: 512 },
    { height: 0 },
    { format: "r32float" as const },
    { samples: 4 },
  ]) {
    assert.throws(
      () => prepareTemporal(provider, { ...input, color: { ...color, ...change } }),
      /color|mode/i,
    );
  }
  assert.throws(
    () => prepareTemporal(provider, { ...input, output: { ...input.output, id: color.id } }),
    /aliased/,
  );
  assert.throws(
    () => prepareTemporal(provider, { ...input, exposure: texture("exposure", "r32float") }),
    /exposure/,
  );
  assert.throws(() => prepareTemporal(provider, { ...input, quality: "ultra" }), /mode/);
  assert.throws(
    () => prepareTemporal(provider, { ...input, responsive: texture("mask", "r8unorm") }),
    /mask/,
  );
  assert.throws(
    () =>
      prepareTemporal(provider, {
        ...input,
        command: { ...input.command, inputsReady: input.command.outputReady },
      }),
    /command/i,
  );
});

test("Camera, motion convention and time are validated before any host work", () => {
  const selected = select("dlss");
  const input = frame();
  assert.throws(() => prepareTemporal(selected, { ...input, jitter: [0.7, 0] }), /jitter/);
  assert.throws(() => prepareTemporal(selected, { ...input, deltaMs: -2 }), /time/);
  assert.throws(() => prepareTemporal(selected, { ...input, preExposure: 0 }), /exposure/);
  assert.throws(
    () => prepareTemporal(selected, { ...input, camera: { ...input.camera, near: 600 } }),
    /camera/,
  );
  assert.throws(
    () =>
      prepareTemporal(selected, {
        ...input,
        camera: { ...input.camera, view: new Float32Array(16) },
      }),
    /matrix/,
  );
  Object.assign(input.motion, { jittered: true });
  assert.throws(() => prepareTemporal(selected, input), /motion/);
});

test("Every provider rejects singular camera matrices and unusable native float values", () => {
  const input = frame();
  input.camera.view.fill(0);
  for (const provider of ["fsr", "dlss", "xess"] as const) {
    const selected = select(provider);
    assert.throws(() => prepareTemporal(selected, input), /matrix/);
    assert.throws(() => prepareTemporal(selected, { ...frame(), preExposure: 1e-40 }), /exposure/);
    assert.throws(() => prepareTemporal(selected, { ...frame(), deltaMs: 1e41 }), /time/);
  }
});
