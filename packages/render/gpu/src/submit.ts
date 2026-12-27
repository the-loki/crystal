type Callback = () => void;
const pending = new WeakMap<GPUCommandEncoder, Callback[]>();

// A raw encoder outside a managed submission stays under the caller's control.
export function onFrameAbort(encoder: GPUCommandEncoder, callback: Callback) {
  pending.get(encoder)?.push(callback);
}

export function notify(callbacks: readonly Callback[]) {
  let first: unknown;
  let failed = false;
  for (const callback of callbacks) {
    try {
      callback();
    } catch (error) {
      if (!failed) first = error;
      failed = true;
    }
  }
  if (failed) throw first;
}

export function submitCommands(
  device: GPUDevice,
  record: (encoder: GPUCommandEncoder) => void,
  label = "Frame",
) {
  const encoder = device.createCommandEncoder({ label });
  const cleanup: Callback[] = [];
  pending.set(encoder, cleanup);
  try {
    record(encoder);
    device.queue.submit([encoder.finish()]);
  } catch (error) {
    pending.delete(encoder);
    try {
      notify(cleanup);
    } catch (failure) {
      throw new AggregateError([error, failure], "Frame canceled and rollback failed", {
        cause: error,
      });
    }
    throw error;
  }
  pending.delete(encoder);
}
