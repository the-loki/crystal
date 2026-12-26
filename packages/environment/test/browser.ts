/// <reference lib="es2025.float16" />
import { EnvironmentProbe, probeSize } from "@crystal/environment";
import { submitCommands } from "@crystal/gpu";
import { BudgetError, Memory } from "@crystal/resources";

function check(ok: unknown, message: string): asserts ok {
  if (!ok) throw Error(message);
}
function close(value: number, expected: number, tolerance = 0.013) {
  check(Math.abs(value - expected) <= tolerance, `Expected ${expected}, got ${value}`);
}
function rejected(action: () => void, kind: ErrorConstructor | typeof BudgetError = Error) {
  try {
    action();
  } catch (e) {
    if (e instanceof kind) return;
    throw e;
  }
  throw Error("Expected a probe error");
}
const options = { size: 32, samples: 64 };
function source(device: GPUDevice, sample: (u: number, v: number) => number[]) {
  const width = 256,
    height = 128;
  const texture = device.createTexture({
    size: [width, height],
    format: "rgba16float",
    usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
  });
  const data = new Float16Array(width * height * 4);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++)
      data.set([...sample((x + 0.5) / width, (y + 0.5) / height), 1], (y * width + x) * 4);
  device.queue.writeTexture({ texture }, data, { bytesPerRow: 8 * width }, [width, height]);
  return texture;
}
async function clear(device: GPUDevice, memory: Memory) {
  await device.queue.onSubmittedWorkDone();
  await new Promise((resolve) => setTimeout(resolve, 0));
  check(memory.status().count === 0, "Retained environment resources");
}
export async function probeConstantLighting(device: GPUDevice) {
  const memory = new Memory();
  const poor = new Memory({ vram: probeSize(options).bytes - 1 });
  rejected(() => new EnvironmentProbe(device, { ...options, memory: poor }), BudgetError);
  check(!poor.status().count, "Failed probe leaked memory");
  const probe = new EnvironmentProbe(device, { ...options, memory });
  const rgb = [2, 0.25, 0.0625];
  const texture = source(device, () => rgb);
  try {
    check(memory.status().vram.used === probeSize(options).bytes, "Unexpected probe budget");
    check(!probe.inspect().valid, "An empty probe should not supply lighting");
    submitCommands(device, (e) => {
      check(probe.update(e, texture, 3), "First update was skipped");
      check(!probe.update(e, texture, 3), "Duplicate update");
    });
    for (const face of [0, 1, 2, 3, 4, 5])
      for (const [map, mip] of [
        ["diffuse", 0],
        ["specular", 0],
        ["specular", 2],
        ["specular", 5],
      ] as const) {
        const color = await probe.sample({ map, mip, face, x: 0, y: 0 });
        for (const [i, expected] of rgb.entries()) close(color[i], expected);
      }
    const [nearNormal, edge] = await Promise.all([
      probe.sample({ map: "brdf", x: 125, y: 4 }),
      probe.sample({ map: "brdf", x: 11, y: 4 }),
    ]);
    close(nearNormal[0], 1);
    close(nearNormal[1], 0);
    check(edge[1] > 0.51, "Missing Fresnel amplification at grazing angles");
    rejected(() =>
      submitCommands(device, (e) => {
        check(probe.update(e, texture, 4), "Changed revision was ignored");
        throw Error("Cancelled bake");
      }),
    );
    check(!probe.inspect().valid, "An aborted bake may not be reused");
    submitCommands(device, (e) =>
      check(probe.update(e, texture, 3), "Missing recovery after abort"),
    );
    check(probe.inspect().bakes === 2, "Wrong number of submitted bakes");
  } finally {
    probe.destroy();
    probe.destroy();
    texture.destroy();
    rejected(() => probe.update(device.createCommandEncoder(), texture));
    await clear(device, memory);
  }
}

import { camera, plane, transform } from "@crystal/geometry";
import { ForwardPlus } from "@crystal/lights";
import { Renderer } from "@crystal/renderer";

function direction(u: number, v: number) {
  const az = (u - 0.5) * 2 * Math.PI;
  const lat = v * Math.PI;
  return [
    0.5 + 0.5 * Math.cos(az) * Math.sin(lat),
    0.5 + 0.5 * Math.cos(lat),
    0.5 + 0.5 * Math.sin(az) * Math.sin(lat),
  ];
}

function scene(device: GPUDevice) {
  const memory = new Memory();
  const probe = new EnvironmentProbe(device, { ...options, memory, samples: 256 });
  const renderer = new Renderer(device, "rgba16float", {
    memory,
    indirect: probe,
    lights: new ForwardPlus(),
    shadowSize: 64,
    motion: true,
  });
  const mesh = renderer.createMesh(plane(4, 4));
  const pbr = renderer.createMaterial({ alphaCutoff: 0.25, variant: 3 });
  const target = device.createTexture({
    size: [65, 65],
    usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC,
    format: "rgba16float",
  });
  const readback = device.createBuffer({
    size: 8,
    usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
  });
  const model = transform([0, 0, 0], [Math.PI / 2, 0, 0]);
  const eye = camera({ position: [0, 0, 3], target: [0, 0, 0], aspect: 1 });
  function record(e: GPUCommandEncoder, roughness = 0.065, metallic = 1, mapped = false) {
    renderer.render(e, target.createView(), {
      camera: eye,
      environment: { ambient: [4, 4, 4], sunColor: [0, 0, 0], fogDensity: 0 },
      width: 65,
      height: 65,
      batches: [{ mesh, instances: [{ model, roughness, metallic }], ...(mapped ? { pbr } : {}) }],
    });
    e.copyTextureToBuffer({ texture: target, origin: [32, 32, 0] }, { buffer: readback }, [1, 1]);
  }
  async function draw(roughness = 0.065, metallic = 1, mapped = false) {
    submitCommands(device, (e) => record(e, roughness, metallic, mapped));
    await readback.mapAsync(GPUMapMode.READ);
    const rgb = Array.from(new Float16Array(readback.getMappedRange()));
    readback.unmap();
    return rgb;
  }
  async function destroy() {
    renderer.destroy();
    probe.destroy();
    target.destroy();
    readback.destroy();
    await clear(device, memory);
  }
  return { probe, draw, record, destroy };
}

export async function probeOrientationAndRoughness(device: GPUDevice) {
  const { probe, draw, record, destroy } = scene(device);
  const texture = source(device, direction);
  try {
    rejected(() => submitCommands(device, record));
    submitCommands(device, (e) => probe.update(e, texture));
    for (const face of [0, 1, 2, 3, 4, 5]) {
      const sample = await probe.sample({ map: "specular", face, x: 16, y: 16 });
      const lambert = await probe.sample({ map: "diffuse", face, x: 16, y: 16 });
      for (let i = 0; i < 3; i++) {
        const axis = (i === Math.floor(face / 2) ? 1 : 0) * (face % 2 === 0 ? 1 : -1);
        close(sample[i], 0.5 + axis * 0.5, 0.025);
        close(lambert[i], 0.5 + axis / 3, 0.035);
      }
    }
    const mirror = await draw();
    close(mirror[0], 0.5, 0.026);
    close(mirror[1], 0.5, 0.026);
    close(mirror[2], 1, 0.036);
    const rough = await draw(1, 1, true);
    check(
      rough[2] < mirror[2] - 0.1 && rough[2] > 0.72,
      "Roughness did not filter the directional probe",
    );
    probe.configure({ yaw: Math.PI / 2, intensity: 0.75 });
    const rotated = await draw();
    close(rotated[0], 0, 0.024);
    close(rotated[2], 0.375, 0.026);
    probe.configure({ box: { center: [0, 0, 0], halfExtents: [2, 2, 2], position: [1.5, 0, 0] } });
    const projected = await draw();
    close(projected[0], 0.2, 0.035);
    close(projected[2], 0.9, 0.035);
    probe.configure({ intensity: 0 });
    close((await draw(0.45, 0, true))[0], 0);
    check(probe.inspect().bakes === 1, "Orientation changes must not rebake the probe");
    probe.destroy();
    rejected(() => submitCommands(device, record));
  } finally {
    texture.destroy();
    await destroy();
  }
}

import { Catalog } from "@crystal/agent";
import { environmentOperations } from "@crystal/environment/agent";

export async function probeAgent(device: GPUDevice) {
  const probe = new EnvironmentProbe(device, options);
  const catalog = new Catalog();
  const remove = catalog.install(environmentOperations(probe, "shore"));
  const reader = catalog.connect(["read"]),
    admin = catalog.connect(["write", "debug"]);
  const texture = source(device, () => [0.4, 2, 1]);
  const sample = { map: "diffuse", face: 4, x: 12, y: 7 };
  try {
    const state = await reader.invoke("shore.stats", {});
    check(state.ok && !(state.value as { valid: boolean }).valid, "Empty status");
    check(!(await reader.invoke("shore.sample", sample)).ok, "Missing debug permission check");
    check(!(await reader.invoke("shore.configure", {})).ok, "Missing write permission check");
    check(!(await admin.invoke("shore.sample", sample)).ok, "Reading an empty probe must fail");
    submitCommands(device, (e) => probe.update(e, texture, 1));
    check((await admin.invoke("shore.sample", sample)).ok, "Could not read a probe sample");
    for (const bad of [
      { ...sample, x: 32 },
      { ...sample, mip: 1 },
      { ...sample, face: 6 },
      { ...sample, x: -1 },
      { ...sample, map: "brdf" },
    ])
      check(!(await admin.invoke("shore.sample", bad)).ok, "Read outside probe bounds");
    check(
      (await admin.invoke("shore.configure", { yaw: 0.4, intensity: 0.75 })).ok,
      "Missing settings",
    );
    for (const bad of [
      { intensity: -0.1 },
      { box: { center: [0, 0, 0], halfExtents: [1, 0, 1] } },
      { box: { center: [0, 0, 0], halfExtents: [1, 1, 1], position: [1.1, 0, 0] } },
    ])
      check(!(await admin.invoke("shore.configure", bad)).ok, "Invalid settings");
    close(probe.inspect().settings.intensity ?? 0, 0.75);
    check(
      (await admin.invoke("shore.invalidate", {})).ok && probe.inspect().dirty,
      "Probe was not invalidated",
    );
    submitCommands(device, (e) =>
      check(probe.update(e, texture, 1), "Invalidation did not force an update"),
    );
    check(!probe.inspect().dirty && probe.inspect().bakes === 2, "Unexpected bake state");
  } finally {
    remove();
    probe.destroy();
    texture.destroy();
  }
}

export async function probeWhiteFurnace(device: GPUDevice) {
  const { probe, draw, destroy } = scene(device);
  const white = source(device, () => [1, 1, 1]);
  const high = source(device, () => [4, 4, 4]);
  try {
    submitCommands(device, (e) => probe.update(e, white, 1));
    for (const roughness of [0.065, 0.25, 0.5, 0.8, 1]) {
      for (const metal of [0, 1]) {
        const rgb = await draw(roughness, metal);
        for (const channel of rgb.slice(0, 3)) close(channel, 1, 0.018);
      }
    }
    submitCommands(device, (e) =>
      check(probe.update(e, high, 1), "Replacing the panorama did not trigger a bake"),
    );
    close((await draw(0.93, 1, true))[0], 4, 0.06);
  } finally {
    white.destroy();
    high.destroy();
    await destroy();
  }
}
