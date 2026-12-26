import { invert, multiply } from "@crystal/geometry";
import type { TemporalFrame } from "./frame.ts";
import type { Backend, Selected } from "./select.ts";
import { validate } from "./validate.ts";

function fsr(frame: TemporalFrame) {
  const { camera } = frame;
  return {
    motionVectorScale: [1, 1],
    jitterOffset: frame.jitter,
    frameTimeDelta: frame.deltaMs,
    preExposure: frame.preExposure,
    cameraNear: camera.invertedDepth ? camera.far : camera.near,
    cameraFar: camera.invertedDepth ? camera.near : camera.far,
    cameraFovAngleVertical: camera.fovY,
    autoExposure: !frame.exposure,
    invertedDepth: camera.invertedDepth,
    hdr: true,
    viewSpaceToMetersFactor: 1,
  };
}

function xess(frame: TemporalFrame, api: Backend) {
  const vk = api === "vulkan";
  return {
    inputState: vk
      ? "VK_IMAGE_LAYOUT_SHADER_READ_ONLY_OPTIMAL"
      : "D3D12_RESOURCE_STATE_NON_PIXEL_SHADER_RESOURCE",
    outputState: vk ? "VK_IMAGE_LAYOUT_GENERAL" : "D3D12_RESOURCE_STATE_UNORDERED_ACCESS",
    invertedDepth: frame.camera.invertedDepth,
    jitterOffsetX: frame.jitter[0],
    jitterOffsetY: frame.jitter[1],
    velocityScale: [1, 1],
    highResolutionMotion: false,
    exposureMultiplier: 1 / frame.preExposure,
    autoExposure: !frame.exposure,
    responsiveMask: Boolean(frame.responsive),
  };
}

function dlss(
  frame: TemporalFrame,
  { world, clipToCameraView }: ReturnType<typeof validate>,
  previous?: Float32Array,
) {
  const { camera, color, output, depth, motion } = frame;
  const current = multiply(camera.projection, camera.view);
  const clipToPrevClip = previous
    ? multiply(previous, invert(current))
    : new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
  return {
    viewport: frame.view,
    mvecScale: [1 / color.width, 1 / color.height],
    jitterOffset: frame.jitter,
    tags: {
      kBufferTypeDepth: depth,
      kBufferTypeMvec: motion,
      kBufferTypeScalingInputColor: color,
      kBufferTypeScalingOutputColor: output,
      ...(frame.exposure ? { kBufferTypeExposure: frame.exposure } : {}),
    },
    preExposure: frame.preExposure,
    useAutoExposure: !frame.exposure,
    colorBuffersHDR: true,
    depthInverted: camera.invertedDepth,
    cameraMotionIncluded: true,
    motionVectorsJittered: false,
    motionVectorsDilated: false,
    motionVectors3D: false,
    cameraNear: camera.near,
    cameraFar: camera.far,
    cameraFOV: camera.fovY,
    cameraAspectRatio: color.width / color.height,
    cameraPosition: world.slice(12, 15),
    cameraRight: world.slice(0, 3),
    cameraUp: world.slice(4, 7),
    cameraForward: world.slice(8, 11).map((x) => -x),
    cameraViewToClip: camera.projection.slice(),
    clipToCameraView,
    clipToPrevClip,
    prevClipToClip: invert(clipToPrevClip),
  };
}

export function prepareTemporal(selected: Selected, frame: TemporalFrame) {
  return dispatch(selected, frame);
}
export type Dispatch = ReturnType<typeof dispatch>;

export function dispatch(selected: Selected, frame: TemporalFrame, previous?: Float32Array) {
  const matrices = validate(selected, frame);
  const reset = previous === undefined;
  switch (selected.provider) {
    case "fsr":
      return { provider: "fsr", frame, reset, params: fsr(frame) } as const;
    case "xess":
      return { provider: "xess", frame, reset, params: xess(frame, selected.api) } as const;
    case "dlss":
      return { provider: "dlss", frame, reset, params: dlss(frame, matrices, previous) } as const;
  }
}
