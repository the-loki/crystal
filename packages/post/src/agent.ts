import { operation, schema as s } from "@crystal/agent";
import type { FilmGrade } from "./film.ts";
import type { PostProcessor } from "./index.ts";

export function exposureOperations(post: PostProcessor, prefix = "exposure") {
  return [
    operation({
      id: `${prefix}.stats`,
      permission: "read",
      summary: "Inspect automatic exposure settings, lock, pending sample and buffer sizes",
      input: s.object({}),
      run: () => post.exposureStatus(),
    }),
    operation({
      id: `${prefix}.histogram`,
      permission: "debug",
      summary: "Read the last submitted HDR luminance histogram, target and adapted exposure",
      input: s.object({}),
      run: () => post.readExposure(),
    }),
    operation({
      id: `${prefix}.lock`,
      permission: "write",
      summary: "Hold the current exposure or resume adaptation without changing metering",
      input: s.object({ locked: s.boolean() }),
      run({ locked }) {
        post.lockExposure(locked);
        return post.exposureStatus();
      },
    }),
    operation({
      id: `${prefix}.reset`,
      permission: "write",
      summary: "Use the new metering target on the next submitted frame even when locked",
      input: s.object({}),
      run() {
        post.resetExposure();
        return post.exposureStatus();
      },
    }),
  ];
}

export function filmOperations(grade: FilmGrade, prefix = "grade") {
  const field = (minimum = 0, maximum = 1) => s.optional(s.number({ minimum, maximum }));
  const color = s.optional(s.vector(3, { minimum: -1, maximum: 1 }));
  return [
    operation({
      id: `${prefix}.stats`,
      permission: "read",
      summary: "Inspect the current HDR grade, camera white balance, split tones and texture",
      input: s.object({}),
      run: () => grade.inspect(),
    }),
    operation({
      id: `${prefix}.set`,
      permission: "write",
      summary:
        "Patch the next frame's HDR grade. Exposure and RGB split tones use stops, white balance uses kelvin.",
      input: s.object({
        stops: field(-8, 8),
        kelvin: field(4000, 25000),
        tint: field(-1),
        toe: field(),
        shoulder: field(),
        saturation: field(0, 2),
        bleach: field(),
        shadows: color,
        highlights: color,
        vignette: field(),
        grain: field(),
      }),
      run(patch) {
        grade.configure(patch);
        return grade.inspect();
      },
    }),
    operation({
      id: `${prefix}.reset`,
      permission: "write",
      summary: "Restore the film grade set when the camera was created",
      input: s.object({}),
      run() {
        grade.reset();
        return grade.inspect();
      },
    }),
  ];
}
