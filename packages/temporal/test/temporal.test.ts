import assert from "node:assert/strict";
import { test } from "node:test";
import { type NativeDevice, selectTemporal } from "@crystal/temporal";

const mode = {
  quality: "quality",
  render: { width: 1280, height: 720 },
  output: { width: 1920, height: 1080 },
};
const capability = { supported: true, version: "test-runtime", modes: [mode] } as const;
const device: NativeDevice = {
  id: "gpu:0",
  api: "vulkan",
  providers: {
    dlss: { supported: false, reason: "unsupported device" },
    fsr: capability,
    xess: capability,
  },
};
test("Only explicit native probes may enable a provider, preserving the requested order", () => {
  const web = selectTemporal({ api: "webgpu" }, ["dlss", "xess", "fsr"]);
  assert.equal(web.available, false);
  if (!web.available) assert.match(web.reasons.join(), /WebGPU/);
  const chosen = selectTemporal(device, ["dlss", "xess", "fsr"]);
  assert.ok(chosen.available);
  assert.equal(chosen.provider, "xess");
  assert.equal(chosen.device, "gpu:0");
  const absent = selectTemporal(device, ["dlss"]);
  assert.ok(!absent.available);
  assert.match(absent.reasons.join(), /unsupported device/);
  const invalid = { ...device, providers: { fsr: { ...capability, modes: [] } } };
  assert.equal(selectTemporal(invalid, ["fsr"]).available, false);
});

test("A mismatched XeSS aspect ratio does not enter the supported mode list", () => {
  const wrong = { ...mode, render: { width: 1024, height: 768 } };
  const providers = { xess: { ...capability, modes: [wrong] }, fsr: capability };
  const selected = selectTemporal({ ...device, providers }, ["xess", "fsr"]);
  assert.ok(selected.available);
  assert.equal(selected.provider, "fsr");
});
