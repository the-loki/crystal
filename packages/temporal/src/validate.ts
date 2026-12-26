import { invert } from "@crystal/geometry";
import type { TemporalFrame, Texture } from "./frame.ts";
import type { Selected, Size } from "./select.ts";

function equal(a: Size, b: Size) {
  return a.width === b.width && a.height === b.height;
}
function token(value: unknown) {
  return typeof value === "string" && Boolean(value.trim());
}
function positive(value: number) {
  const f32 = Math.fround(value);
  return Number.isFinite(f32) && f32 > 0;
}
function cameraInputs({ camera, deltaMs, jitter, preExposure, motion, colorSpace }: TemporalFrame) {
  if (!positive(deltaMs)) throw RangeError("Invalid frame time in milliseconds");
  if (!positive(preExposure) || !positive(1 / preExposure))
    throw RangeError("Invalid pre-exposure");
  if (
    jitter.length !== 2 ||
    ![jitter[0], jitter[1]].every((n) => Number.isFinite(n) && Math.abs(n) <= 0.5)
  )
    throw RangeError("Invalid jitter in render pixels");
  if (
    !positive(camera.near) ||
    !positive(camera.far) ||
    Math.fround(camera.near) >= Math.fround(camera.far) ||
    !positive(camera.fovY) ||
    Math.fround(camera.fovY) >= Math.PI ||
    typeof camera.invertedDepth !== "boolean"
  )
    throw RangeError("Invalid perspective camera");
  for (const matrix of [camera.projection, camera.view]) {
    if (matrix.length !== 16 || !matrix.every(Number.isFinite))
      throw RangeError("Invalid camera matrix");
  }
  if (colorSpace !== "linear-scRGB") throw Error("Expected linear HDR color");
  if (
    motion.jittered !== false ||
    motion.includesCamera !== true ||
    motion.dilated !== false ||
    motion.direction !== "current-to-previous" ||
    motion.space !== "render-pixels"
  )
    throw Error("Invalid motion vector convention");
}

function resources(selected: Selected, frame: TemporalFrame) {
  const { color, output, depth, motion, exposure, reactive, transparency, responsive } = frame;
  const ids = new Set<string>();
  function verify(name: string, value: Texture, format: Texture["format"], size: Size) {
    if (
      !token(value.id) ||
      value.device !== selected.device ||
      !token(value.state) ||
      value.samples !== 1 ||
      value.format !== format ||
      !equal(value, size)
    )
      throw Error(`Invalid ${name} texture`);
    if (ids.has(value.id)) throw Error(`Unexpected aliased texture ${name}`);
    ids.add(value.id);
  }
  if (
    !selected.modes.some(
      (mode) =>
        mode.quality === frame.quality && equal(mode.render, color) && equal(mode.output, output),
    )
  )
    throw Error("Resolution or quality outside the probed modes");
  verify("color", color, "rgba16float", color);
  verify("output", output, "rgba16float", output);
  verify("depth", depth, "depth32float", color);
  verify("motion", motion, "rg16float", color);
  if (exposure) verify("exposure", exposure, "r32float", { width: 1, height: 1 });
  if (
    (responsive && selected.provider !== "xess") ||
    ((reactive || transparency) && selected.provider !== "fsr")
  )
    throw Error("Unsupported history mask");
  if (reactive) verify("reactive", reactive, "r8unorm", color);
  if (transparency) verify("transparency", transparency, "r8unorm", color);
  if (responsive) verify("responsive", responsive, "r8unorm", color);
}

export function validate(selected: Selected, frame: TemporalFrame) {
  if (!token(frame.view) || !Number.isSafeInteger(frame.index) || frame.index < 0)
    throw Error("Invalid view or frame index");
  const { command } = frame;
  if (
    command.device !== selected.device ||
    ![command.id, command.inputsReady, command.outputReady].every(token) ||
    command.inputsReady === command.outputReady
  )
    throw Error("Invalid command or synchronization tokens");
  cameraInputs(frame);
  resources(selected, frame);
  return { world: invert(frame.camera.view), clipToCameraView: invert(frame.camera.projection) };
}
