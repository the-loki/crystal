import { createRain, rainMesh, type Vector } from "@crystal/effects";
import { BudgetError, Memory } from "@crystal/resources";

function check(ok: boolean, message: string) {
  if (!ok) throw Error(message);
}
export async function checkRain(device: GPUDevice) {
  const { vertices } = rainMesh(1537);
  const memory = new Memory();
  const size = vertices.byteLength;
  const target = device.createBuffer({
    size,
    usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC,
  });
  const read = device.createBuffer({
    size,
    usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
  });
  const field = createRain(device, target, { seed: 8976, memory });
  const eye: Vector = [-560, 1450, 8000];
  const steady = { eye, time: 137.28, radius: 32, strength: 0.87 };
  async function shot(time: number, velocity: Vector = [0, 0, 0], camera = eye) {
    const encoder = device.createCommandEncoder();
    field.encode(encoder, { ...steady, velocity, time, eye: camera });
    encoder.copyBufferToBuffer(target, 0, read, 0, size);
    device.queue.submit([encoder.finish()]);
    await read.mapAsync(GPUMapMode.READ);
    const values = new Float32Array(read.getMappedRange()).slice();
    read.unmap();
    return values;
  }
  try {
    const idle = device.createCommandEncoder();
    check(
      !field.encode(idle, { ...steady, strength: 0 }),
      "Dry weather submitted a rain simulation",
    );
    check(field.inspect().updates === 0, "Dry weather touched storage");
    const a = await shot(137.25);
    const b = await shot(137.25, [305, 0, 27]);
    check(a.every(Number.isFinite) && b.every(Number.isFinite), "Invalid rain vertices");
    let active = 0,
      forward = 0,
      falling = 0,
      tall = 0;
    for (let i = 0; i < a.length; i += 48) {
      if (a[i + 8] <= 0) continue;
      active++;
      if (a[i + 1] > a[i + 25]) falling++;
      if (b[i + 24] < b[i]) forward++;
      const length = Math.hypot(b[i] - b[i + 24], b[i + 1] - b[i + 25], b[i + 2] - b[i + 26]);
      if (length > 1.68) tall++;
      check(a[i + 6] === -1 && a[i + 18] === 1, "Ribbon lost its edge coordinates");
      check(a[i + 8] <= steady.strength, "Invalid rain intensity");
    }
    check(
      active > 270 && active < 1120 && active === falling && active === forward && !tall,
      "Rain direction, density or shutter drifted",
    );
    const moved = await shot(137.3);
    check(
      moved.some((v, i) => v !== a[i]),
      "Rain failed to advance",
    );
    const again = await shot(137.25);
    check(
      again.every((v, i) => v === a[i]),
      "Rewinding rain diverged",
    );
    const shifted = await shot(137.25, [0, 0, 0], [eye[0] + 0.75, eye[1], eye[2]]);
    for (let i = 0; i < a.length; i += 48) {
      if (a[i + 8] < 0.05) continue;
      const center = (v: Float32Array) => (v[i] + v[i + 36]) * 0.5;
      check(
        Math.abs(center(shifted) - center(a) + 0.75) < 0.0001,
        "A streak slid across the world",
      );
    }
    const duplicate = device.createCommandEncoder();
    field.encode(duplicate, steady);
    let rejected = false;
    try {
      field.encode(duplicate, steady);
    } catch {
      rejected = true;
    }
    check(rejected, "Multiple views overwrote the same uniforms");
    device.queue.submit([duplicate.finish()]);
    const wrapped = await shot(137.25, [0, 0, 0], [eye[0] + 64, eye[1], eye[2]]);
    check(
      wrapped.every((v, i) => v === a[i]),
      "Rain moved with the camera",
    );
    check(
      memory.status().ram.used > 0 && memory.status().vram.used > 0,
      "Rain omitted its resources",
    );
  } finally {
    field.destroy();
    field.destroy();
    read.destroy();
    target.destroy();
  }
  await device.queue.onSubmittedWorkDone();
  check(!memory.status().vram.used && !memory.status().ram.used, "Rain did not release storage");
}

export function checkRainAllocation(device: GPUDevice) {
  const memory = new Memory({ ram: 4096, vram: 1 });
  const target = device.createBuffer({ size: 24 * 8, usage: GPUBufferUsage.STORAGE });
  try {
    const field = createRain(device, target, { memory });
    field.destroy();
    throw Error("Exceeded rain budget");
  } catch (error) {
    if (!(error instanceof BudgetError)) throw error;
  } finally {
    target.destroy();
  }
  check(
    !memory.status().ram.used && !memory.status().vram.used,
    "Failed rain setup retained memory",
  );
}
