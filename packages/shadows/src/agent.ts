import { operation, schema as s } from "@crystal/agent";
import type { VirtualShadows } from "./index.ts";

export function shadowOperations(shadow: VirtualShadows, prefix = "shadows") {
  return [
    operation({
      id: `${prefix}.stats`,
      permission: "read",
      summary: "Inspect sun shadow levels, memory, receiver demand, reuse and caster batch culling",
      input: s.object({}),
      run: () => shadow.stats(),
    }),
    operation({
      id: `${prefix}.probe`,
      permission: "read",
      summary: "Inspect the resident sun shadow page and world-space texel size at one position",
      input: s.object({ position: s.vector(3) }),
      run: ({ position }) => shadow.probe(position),
    }),
    operation({
      id: `${prefix}.budget`,
      permission: "write",
      summary: "Limit shadow pages redrawn per frame without reallocating the pool",
      input: s.object({ maxWrites: s.integer({ minimum: 1 }) }),
      run({ maxWrites }) {
        shadow.setWriteBudget(maxWrites);
        return { maxWrites };
      },
    }),
    operation({
      id: `${prefix}.invalidate`,
      permission: "write",
      summary: "Discard stale shadow demand and rebuild sun depth on the next shadow frame",
      input: s.object({}),
      run() {
        shadow.invalidate();
        return { scheduled: true };
      },
    }),
  ];
}
