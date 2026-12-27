import { operation, schema as s } from "@crystal/agent";
import type { AerialClouds } from "./index.ts";

export function aerialOperations(clouds: AerialClouds, prefix = "sky.aerial") {
  return [
    operation({
      id: `${prefix}.stats`,
      permission: "read",
      summary: "Inspect depth-composited cloud quality, graph attachment, rays and resident bytes",
      input: s.object({}),
      run: () => clouds.inspect(),
    }),
    operation({
      id: `${prefix}.set`,
      permission: "write",
      summary: "Adjust aerial cloud resolution and maximum ray steps independently of the panorama",
      input: s.object({
        mode: s.optional(s.enum(["off", "half", "full"])),
        steps: s.optional(s.integer({ minimum: 4, maximum: 96 })),
      }),
      run(options) {
        clouds.configure(options);
        return clouds.inspect().settings;
      },
    }),
  ];
}
