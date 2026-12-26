import { Jobs } from "@crystal/jobs";
import { type BakeOptions, bakeLightmap, type Lightmap, uploadLightmap } from "@crystal/lightmap";
import { Memory } from "@crystal/resources";

function verify(ok: unknown, message: string): asserts ok {
  if (!ok) throw Error(message);
}

type Input = BakeOptions & { pair?: string };
type Baked = Pick<Lightmap, "width" | "height" | "pixels"> & { start: number; end: number };
function room(height: number, pair: string): Input {
  const receiver = { origin: [0, 0, 0], u: [4, 0, 0], v: [0, 0, 4], normal: [0, 1, 0] } as const;
  return {
    receiver,
    pair,
    width: 144,
    height: 96,
    samples: 6,
    patches: [
      {
        ...receiver,
        origin: [0, height, 0],
        normal: [0, -1, 0],
        albedo: [0.7, 0.3, 0.2],
        irradiance: [6, 3, 1],
      },
    ],
    blockers: [{ origin: [1, 0.5, 1], u: [1, 0, 0], v: [0, 0, 1] }],
  };
}

async function upload(map: Baked) {
  const adapter = await navigator.gpu.requestAdapter();
  verify(adapter, "GPU adapter missing");
  const device = await adapter.requestDevice();
  try {
    device.pushErrorScope("validation");
    const texture = uploadLightmap(device, map);
    verify(texture.width === map.width && texture.height === map.height, "wrong dimensions");
    await device.queue.onSubmittedWorkDone();
    texture.destroy();
    const error = await device.popErrorScope();
    verify(!error, error?.message ?? "upload failed");
  } finally {
    device.destroy();
  }
}

export async function parallel() {
  const memory = new Memory();
  const pool = new Jobs<Input, Baked>({
    url: new URL("./bake.js", import.meta.url),
    workers: 2,
    memory,
    timeoutMs: 10000,
  });
  const pair = crypto.randomUUID(),
    inputs = [room(1, pair), room(2, pair)];
  try {
    const jobs = inputs.map((input) =>
      pool.run(input, { bytes: input.width * input.height * 8 + 8192 }),
    );
    verify(pool.stats().running === 2, "two workers needed");
    const results = await Promise.all(jobs);
    for (const [index, { id, value }] of results.entries()) {
      verify(id === index + 1, "wrong submission order");
      const expected = bakeLightmap(inputs[index]);
      const actual = new Uint16Array(value.pixels.buffer),
        reference = new Uint16Array(expected.pixels.buffer);
      verify(
        actual.length === reference.length && actual.every((v, i) => v === reference[i]),
        "lightmap differs",
      );
    }
    await upload(results[0].value);
    const maps = results.map((r) => r.value);
    const overlap = Math.min(...maps.map((m) => m.end)) - Math.max(...maps.map((m) => m.start));
    return { overlap, values: maps.reduce((n, m) => n + m.pixels.length, 0) };
  } finally {
    pool.dispose();
    verify(memory.status().count === 0, "worker reservations retained");
  }
}

type Echo = { data: Uint32Array<ArrayBuffer>; previous: number };
async function expectFailure(work: Promise<unknown>, pattern: RegExp) {
  const label = await work.then(
    () => "unexpected success",
    (error) => String(error),
  );
  verify(pattern.test(label), label);
}

export async function recovery() {
  const memory = new Memory();
  const url = new URL("./echo.js", import.meta.url);
  const pool = new Jobs<"fail" | "wait" | Echo["data"], Echo>({
    url,
    memory,
    workers: 1,
    maxQueue: 1,
  });
  try {
    const source = new Uint32Array([6, 5, 4]);
    const moved = pool.run(source, { transfer: [source.buffer] });
    verify(!source.byteLength, "input was not transferred");
    const { value } = await moved;
    verify(value.data[0] === 7 && value.data[1] === 5, "round-trip values");
    const copied = new Uint32Array([14]);
    const again = await pool.run(copied);
    verify(
      again.value.previous === 0 && again.value.data[0] === 15 && copied[0] === 14,
      "output transfer and snapshot",
    );
    const slow = pool.run("wait", { timeoutMs: 100 });
    const queued = pool.run(copied);
    await expectFailure(slow, /TimeoutError/);
    verify((await queued).value.data[0] === 15, "timeout recovery");
    const controller = new AbortController();
    const canceled = pool.run("wait", { signal: controller.signal });
    controller.abort();
    await expectFailure(canceled, /AbortError/);
    await expectFailure(pool.run("fail"), /Expected compute error/);
    verify((await pool.run(copied)).value.data[0] === 15, "compute failure recovery");
    pool.trim();
    verify(!memory.status().count, "idle worker RAM not released");
  } finally {
    pool.dispose();
  }
}
