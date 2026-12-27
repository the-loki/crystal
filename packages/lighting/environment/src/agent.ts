import { operation, schema as s } from "@crystal/agent";
import type { EnvironmentProbe } from "./index.ts";

const index = s.integer({ minimum: 0 });
const position = s.vector(3, { minimum: -1e11, maximum: 1e11 });
const box = s.object({
  center: position,
  halfExtents: s.vector(3, { minimum: 1e-5, maximum: 1e11 }),
  position: s.optional(position),
});

export function environmentOperations(probe: EnvironmentProbe, prefix = "environment") {
  return [
    operation({
      id: `${prefix}.stats`,
      permission: "read",
      summary: "Inspect probe dimensions, memory, settings and last panorama revision",
      input: s.object({}),
      run: () => probe.inspect(),
    }),
    operation({
      id: `${prefix}.sample`,
      permission: "debug",
      summary: "Read one linear texel of a filtered cube face or the BRDF table",
      input: s.object({
        map: s.enum(["specular", "diffuse", "brdf"]),
        face: s.optional(s.integer({ minimum: 0, maximum: 5 })),
        mip: s.optional(index),
        x: index,
        y: index,
      }),
      run: async (point) => ({ rgba: await probe.sample(point) }),
    }),
    operation({
      id: `${prefix}.configure`,
      permission: "write",
      summary: "Replace probe intensity, yaw in radians and optional parallax box",
      input: s.object({
        intensity: s.optional(s.number({ minimum: 0, maximum: 65504 })),
        yaw: s.optional(s.number()),
        box: s.optional(box),
      }),
      run(settings) {
        probe.configure(settings);
        return probe.inspect().settings;
      },
    }),
    operation({
      id: `${prefix}.invalidate`,
      permission: "write",
      summary: "Force convolution on the next panorama update",
      input: s.object({}),
      run() {
        probe.invalidate();
        return { scheduled: true };
      },
    }),
  ];
}

import type { LocalReflections } from "./local.ts";

export function localReflectionOperations(local: LocalReflections, prefix = "localReflections") {
  const distance = s.optional(s.number({ minimum: 0.01, maximum: 1e8 }));
  return [
    operation({
      id: `${prefix}.stats`,
      permission: "read",
      summary: "Inspect the local specular capture, proxy counts and memory budget",
      input: s.object({}),
      run: () => local.inspect(),
    }),
    operation({
      id: `${prefix}.sample`,
      permission: "debug",
      summary: "Read premultiplied HDR radiance and coverage on a cube face",
      input: s.object({
        face: s.integer({ minimum: 0, maximum: 5 }),
        mip: s.optional(index),
        x: index,
        y: index,
      }),
      run: async (point) => ({ rgba: await local.sample(point) }),
    }),
    operation({
      id: `${prefix}.configure`,
      permission: "write",
      summary:
        "Replace capture range, influence radius, projection distance and reflection strength",
      input: s.object({
        range: s.optional(s.number({ minimum: 0.1, maximum: 1e8 })),
        radius: distance,
        projection: distance,
        strength: s.optional(s.number({ minimum: 0, maximum: 1 })),
      }),
      run(settings) {
        local.configure(settings);
        return local.inspect().settings;
      },
    }),
    operation({
      id: `${prefix}.invalidate`,
      permission: "write",
      summary: "Request a fresh local reflection at the next draw",
      input: s.object({}),
      run() {
        local.invalidate();
        return { scheduled: true };
      },
    }),
  ];
}
