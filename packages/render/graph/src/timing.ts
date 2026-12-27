export interface PassTiming {
  id: number;
  parent: number;
  name: string;
  cpuEncodeMs: number;
  cpuSelfMs: number;
  failed: boolean;
}

type Observer = (timing: PassTiming) => void;
export interface PassClock {
  readonly encoder: GPUCommandEncoder;
  write(
    name: string,
    kind: "render" | "compute",
    parent: number,
  ): GPUComputePassDescriptor["timestampWrites"];
}
const observers: {
  observe: Observer;
  next: number;
  parent: number;
  childrenMs: number;
  clock?: PassClock;
}[] = [];

export function currentPass() {
  return observers.at(-1);
}

export function timedPass<T extends GPURenderPassDescriptor | GPUComputePassDescriptor>(
  encoder: GPUCommandEncoder,
  descriptor: T,
): T {
  const scope = currentPass();
  if (scope?.clock?.encoder !== encoder || descriptor.timestampWrites) return descriptor;
  const kind = "colorAttachments" in descriptor ? "render" : "compute";
  const timestampWrites = scope.clock.write(descriptor.label || kind, kind, scope.parent);
  return timestampWrites ? { ...descriptor, timestampWrites } : descriptor;
}

// Encoding is synchronous. Never carry an observer across a promise or another frame.
export function tracePasses(observe: Observer, encode: () => void, clock?: PassClock) {
  observers.push({ observe, next: 0, parent: 0, childrenMs: 0, ...(clock && { clock }) });
  try {
    encode();
  } finally {
    observers.pop();
  }
}
