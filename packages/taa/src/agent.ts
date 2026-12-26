import { operation, schema as s } from "@crystal/agent";
import type { TemporalView } from "./view.ts";

export function taaOperations(taa: TemporalView, prefix = "taa") {
  const coordinate = s.integer({ minimum: 0 });
  return [
    operation({
      id: `${prefix}.stats`,
      permission: "read",
      summary: "Inspect temporal history size, age, exposure, projection jitter and last reset",
      input: s.object({}),
      run: () => taa.inspect(),
    }),
    operation({
      id: `${prefix}.sample`,
      permission: "debug",
      summary:
        "Sample linear HDR color, effective history age and nearest depth at an output pixel",
      input: s.object({ x: coordinate, y: coordinate }),
      run: ({ x, y }) => taa.readPixel(x, y),
    }),
    operation({
      id: `${prefix}.reset`,
      permission: "write",
      summary: "Discard this view's temporal history and restart the jitter sequence",
      input: s.object({}),
      run: () => {
        taa.reset();
        return taa.inspect();
      },
    }),
  ];
}
