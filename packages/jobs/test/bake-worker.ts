import { serve } from "@crystal/jobs/worker";
import { type BakeOptions, bakeLightmap } from "@crystal/lights/baked";

// Only the test pair rendezvous. A serial dispatcher could never complete this exchange.
async function meet(pair: string) {
  const bus = new BroadcastChannel(pair);
  try {
    await new Promise<void>((resolve) => {
      bus.onmessage = ({ data }) => {
        if (data === "ready") bus.postMessage("ack");
        resolve();
      };
      bus.postMessage("ready");
    });
  } finally {
    bus.close();
  }
}
serve(async ({ pair, ...input }: BakeOptions & { pair?: string }) => {
  if (pair) await meet(pair);
  const start = performance.timeOrigin + performance.now();
  const { width, height, pixels } = bakeLightmap(input);
  const end = performance.timeOrigin + performance.now();
  return { value: { width, height, pixels, start, end }, transfer: [pixels.buffer] };
});
