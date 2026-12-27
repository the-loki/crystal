import type { Pipelines } from "./pipeline.ts";
import type { Targets } from "./targets.ts";
import type { Environment, Frame, ScreenInputs, ShadowPass } from "./types.ts";

const defaults: Environment = {
  sunDirection: [0.45, 0.66, -0.6],
  sunColor: [3.8, 3.22, 2.55],
  skyTop: [0.065, 0.22, 0.49],
  skyHorizon: [0.82, 0.92, 1.08],
  ambient: [0.36, 0.43, 0.5],
  fogColor: [0.62, 0.73, 0.85],
  fogDensity: 0.014,
  exposure: 1,
  shadowCenter: [0, 0, 0],
  shadowRadius: 30,
  shadowBias: 0.00035,
};

export function lightMatrix(uniforms: Float32Array) {
  return uniforms.subarray(44, 60);
}

export function writeFrame(
  out: Float32Array,
  frame: Frame,
  shadowSize: number,
  shadow?: ShadowPass,
) {
  const env = { ...defaults, ...frame.environment };
  const { viewProjection, position } = frame.camera;
  if (viewProjection.length !== 16) throw RangeError("Expected a 4x4 view projection matrix");
  if (Math.hypot(...env.sunDirection) < 1e-6) throw RangeError("The sun needs a direction");
  out.set(viewProjection, 0);
  out.set([...position, frame.time ?? 0], 16);
  out.set([...env.sunDirection, Number(frame.shadows ?? true)], 20);
  out.set([...env.sunColor, env.exposure], 24);
  out.set(
    [...env.ambient, frame.environment?.shadowBias ?? shadow?.defaultBias ?? env.shadowBias],
    28,
  );
  const baked = env.bakedIntensity ?? 1;
  if (baked < 0 || baked > 65504) throw RangeError("Invalid baked irradiance multiplier");
  out.set(env.skyTop, 32);
  out[35] = baked;
  out.set(env.skyHorizon, 36);
  const depth = frame.camera.eyeDepth;
  if (depth !== undefined && !(Math.fround(depth) > 0 && Number.isFinite(Math.fround(depth))))
    throw RangeError("Invalid depth at the camera origin");
  out[39] = depth ?? 0;
  out.set([...env.fogColor, env.fogDensity], 40);
  lightProjection(out, env);
  // Keep stationary receivers on the same shadow samples as the camera tracks a subject.
  if (shadowSize > 0) {
    const texel = 2 / shadowSize;
    out[56] = Math.round(out[56] / texel) * texel;
    out[57] = Math.round(out[57] / texel) * texel;
  }
  shadow?.alignProjection?.(lightMatrix(out));
  out.set(frame.clipPlane ?? [0, 0, 0, 1], 60);
  const inputs = frame.surfaceParams ?? [0, 0, 0, 0];
  if (inputs.length !== 4) throw RangeError("Expected four custom surface parameters");
  out.set(inputs, out.length - 4);
  if (!out.every(Number.isFinite)) throw RangeError("Invalid camera or environment");
}

function lightProjection(out: Float32Array, env: Environment) {
  const r = env.shadowRadius;
  if (!Number.isFinite(r) || r <= 0) throw RangeError("Invalid shadow radius");
  const length = Math.hypot(...env.sunDirection);
  const [x, y, z] = env.sunDirection.map((v) => v / length);
  const horizontal = Math.hypot(x, z);
  const right = horizontal > 0.000001 ? [z / horizontal, 0, -x / horizontal] : [1, 0, 0];
  const up = [y * right[2], z * right[0] - x * right[2], -y * right[0]];
  // Depth increases toward the sun. The center is 0.5 with two radii on either side.
  const depth = [x / 4, y / 4, z / 4];
  out.set([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.5, 1], 44);
  for (let i = 0; i < 3; i++) {
    const offset = 44 + i * 4;
    out.set([right[i] / r, up[i] / r, depth[i] / r], offset);
    for (let row = 0; row < 3; row++) out[56 + row] -= out[offset + row] * env.shadowCenter[i];
  }
}

export function readScreenInputs(
  u: Float32Array,
  targets: Targets,
  { lights, shadow, sunFilter }: Pipelines,
): ScreenInputs {
  return {
    depth: targets.depth(),
    ...targets.surfaces(),
    camera: {
      viewProjection: u.subarray(0, 16),
      position: [u[16], u[17], u[18]],
    },
    sunDirection: [u[20], u[21], u[22]],
    sunColor: [u[24], u[25], u[26]],
    preExposure: u[27],
    shadowBias: u[31],
    lightProjection: lightMatrix(u),
    ...(sunFilter?.screen && { sunFilter: sunFilter.screen }),
    ...(u[23] && shadow.screen ? { shadow: shadow.screen } : {}),
    ...(lights?.screen ? { lights: lights.screen() } : {}),
  };
}
