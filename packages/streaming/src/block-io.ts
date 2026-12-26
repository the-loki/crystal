import { bounded, type Digest } from "./block-codec.ts";

export function validateDigest(ref: Digest, max: number) {
  bounded(ref.bytes, max);
  const hash = ref.sha256;
  if (typeof hash !== "string" || !/^[A-Za-z0-9+/]{43}=$/.test(hash) || btoa(atob(hash)) !== hash)
    throw RangeError("Expected a SHA-256 digest in Base64");
}

async function exact(stream: ReadableStream<Uint8Array>, bytes: number, signal: AbortSignal) {
  const reader = stream.getReader();
  const result = new Uint8Array(bytes);
  let used = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      signal.throwIfAborted();
      if (done) break;
      if (value.length > bytes - used) throw RangeError("Geometry block exceeds expected length");
      result.set(value, used);
      used += value.length;
    }
    if (used !== bytes) throw RangeError("Incomplete geometry block");
    return result;
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

export async function download(url: URL, ref: Digest, signal: AbortSignal) {
  signal.throwIfAborted();
  const response = await fetch(url, {
    mode: "same-origin",
    credentials: "omit",
    redirect: "error",
    cache: "no-store",
    referrerPolicy: "no-referrer",
    integrity: `sha256-${ref.sha256}`,
    signal,
  });
  const declared = response.headers.get("Content-Length");
  if (
    response.status !== 200 ||
    !response.body ||
    (declared !== null && Number(declared) !== ref.bytes)
  ) {
    await response.body?.cancel();
    throw Error("Expected a complete geometry block response");
  }
  return exact(response.body, ref.bytes, signal);
}

export function expandedSize(bytes: Uint8Array<ArrayBuffer>, max: number) {
  if (bytes.length < 18) throw RangeError("Truncated geometry gzip");
  const footer = new DataView(bytes.buffer, bytes.byteOffset + bytes.length - 4, 4);
  return bounded(footer.getUint32(0, true), max);
}

export function inflate(bytes: Uint8Array<ArrayBuffer>, size: number, signal: AbortSignal) {
  signal.throwIfAborted();
  // Backpressure also limits input to a decoder whose trailer understates the expansion.
  let offset = 0;
  const source = new ReadableStream<Uint8Array<ArrayBuffer>>({
    pull(controller) {
      const chunk = bytes.subarray(offset, offset + 4096);
      controller.enqueue(chunk);
      offset += chunk.length;
      if (offset === bytes.length) controller.close();
    },
  });
  return exact(source.pipeThrough(new DecompressionStream("gzip"), { signal }), size, signal);
}
