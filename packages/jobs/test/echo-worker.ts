import type { Optional } from "@crystal/core";
import { serve } from "@crystal/jobs/worker";

let last: Optional<ArrayBuffer>;
serve((data: Uint32Array<ArrayBuffer> | "fail" | "wait") => {
  if (data === "fail") throw Error("Expected compute error");
  if (data === "wait") return new Promise<never>(() => {});
  const previous = last?.byteLength ?? -1;
  last = data.buffer;
  data[0] += 1;
  return { value: { data, previous }, transfer: [last] };
});
