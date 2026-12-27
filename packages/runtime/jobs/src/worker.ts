interface Reply<T> {
  value: T;
  transfer?: readonly ArrayBuffer[];
}

export function serve<I, O>(handler: (input: I, id: number) => Reply<O> | Promise<Reply<O>>) {
  if (typeof document !== "undefined") throw Error("A dedicated job worker is required");
  globalThis.onmessage = async ({
    data: { id, input },
  }: MessageEvent<{ id: number; input: I }>) => {
    try {
      const { value, transfer = [] } = await handler(input, id);
      globalThis.postMessage({ id, value }, { transfer: [...transfer] });
    } catch (reason) {
      const error = reason instanceof Error ? reason.message : "Worker job failed";
      globalThis.postMessage({ id, error });
    }
  };
}
