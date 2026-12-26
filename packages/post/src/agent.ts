import { operation, schema as s } from "@crystal/agent";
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
