/// <reference lib="es2025.float16" />

import { Catalog } from "@crystal/agent";
import { Fog, type FogOptions } from "@crystal/fog";
import { fogOperations } from "@crystal/fog/agent";
import {
  camera,
  lookAt,
  multiply,
  orthographic,
  plane,
  transform,
  type Vec3,
} from "@crystal/geometry";
import { submitCommands } from "@crystal/gpu";
import { ForwardPlus } from "@crystal/lights";
import { type Frame, Renderer, type RendererOptions } from "@crystal/renderer";
import { Memory } from "@crystal/resources";
import { VirtualShadows } from "@crystal/shadows";

function close(value: number, expected: number, tolerance = 0.003) {
  if (!(Math.abs(value - expected) < tolerance)) throw Error(`Expected ${expected}, got ${value}`);
}
function fixture(device: GPUDevice, extra: RendererOptions = {}) {
  const memory = new Memory();
  const renderer = new Renderer(device, "rgba16float", {
    memory,
    sampleDepth: true,
    shadowSize: 128,
    ...extra,
  });
  const fog = new Fog(device, { memory });
  const color = device.createTexture({
    size: [65, 65],
    format: "rgba16float",
    usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC,
  });
  const buffer = device.createBuffer({
    size: 8,
    usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST,
  });
  const mesh = renderer.createMesh(plane(30, 30));
  const wall = {
    mesh,
    instances: [{ model: transform([0, 0, 0], [Math.PI / 2, 0, 0]), emissive: 1 }],
  };
  const view = color.createView();
  const scene = (eye: Vec3 = [0, 0, 4], target: Vec3 = [0, 0, 0]): Frame => ({
    width: 65,
    height: 65,
    camera: camera({
      position: eye,
      target,
      aspect: 1,
    }),
    batches: [wall],
    msaa: false,
    shadows: false,
    environment: {
      sunColor: [0, 0, 0],
      ambient: [0, 0, 0],
      skyHorizon: [0, 0, 0],
      skyTop: [0, 0, 0],
      fogDensity: 0,
    },
  });
  async function paint(settings: FogOptions, frame = scene(), x = 32, y = 32) {
    const encoder = device.createCommandEncoder();
    renderer.render(encoder, view, frame);
    fog.render(encoder, color, renderer.screenInputs(), settings);
    encoder.copyTextureToBuffer({ texture: color, origin: { x, y } }, { buffer }, [1, 1]);
    device.queue.submit([encoder.finish()]);
    await buffer.mapAsync(GPUMapMode.READ);
    const rgba = Array.from(new Float16Array(buffer.getMappedRange()));
    buffer.unmap();
    return rgba;
  }
  async function destroy() {
    renderer.destroy();
    fog.destroy();
    fog.destroy();
    buffer.destroy();
    color.destroy();
    await device.queue.onSubmittedWorkDone();
    if (memory.status().count) throw Error("Retained fog resources");
  }
  return { fog, paint, scene, destroy, color, renderer, memory };
}

export async function checkFogRemoteDepth(device: GPUDevice) {
  const { color, fog, destroy } = fixture(device);
  const buffer = device.createBuffer({
    size: 8,
    usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST,
  });
  const depth = device.createTexture({
    size: [65, 65],
    format: "depth32float",
    usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING,
  });
  const near = 0.001,
    far = 200000,
    z = near / (far - near);
  async function sample(
    mode: "height" | "volume",
    depthClearValue: number,
    sky: boolean,
    offset = 0,
  ) {
    const encoder = device.createCommandEncoder();
    encoder
      .beginRenderPass({
        colorAttachments: [
          { view: color.createView(), loadOp: "clear", clearValue: [1, 0, 0, 1], storeOp: "store" },
        ],
        depthStencilAttachment: {
          view: depth.createView(),
          depthLoadOp: "clear",
          depthClearValue,
          depthStoreOp: "store",
        },
      })
      .end();
    fog.render(
      encoder,
      color,
      {
        camera: camera({
          position: [offset, 0, offset],
          target: [offset - 1, 0, offset - 2],
          aspect: 1,
          near,
          far,
        }),
        depth,
        sunDirection: [0, 1, 0],
        sunColor: [0, 0, 0],
        preExposure: 1,
        shadowBias: 0,
        lightProjection: transform(),
      },
      {
        mode,
        sky,
        layers: [{ density: 0.00002 }],
        distance: 100000,
        color: [0, 0, 0],
        tileSize: 8,
        slices: 64,
      },
    );
    encoder.copyTextureToBuffer({ texture: color, origin: [32, 32] }, { buffer }, [1, 1]);
    device.queue.submit([encoder.finish()]);
    await buffer.mapAsync(GPUMapMode.READ);
    const value = new Float16Array(buffer.getMappedRange())[0];
    buffer.unmap();
    return value;
  }
  try {
    for (const mode of ["height", "volume"] as const) {
      // This positive depth rounds away if converted to the forward convention first.
      close(await sample(mode, z * (far / 50000 - 1), false), Math.exp(-1));
      close(await sample(mode, z * (far / 50000 - 1), false, 500000), Math.exp(-1));
      close(await sample(mode, 0, false), 1);
      close(await sample(mode, 0, true), Math.exp(-2));
      close(await sample(mode, 1, true), 1);
    }
  } finally {
    buffer.destroy();
    depth.destroy();
    await destroy();
  }
}

export async function checkHeightFog(device: GPUDevice) {
  const { paint, scene, destroy } = fixture(device);
  try {
    const layer = { height: 0, density: 0.25, falloff: 0.5 };
    const options: FogOptions = { mode: "height", layers: [layer], color: [0, 0, 1], sun: 0 };
    const clear = await paint({ mode: "off" });
    close(clear[0], 1);
    for (const msaa of [true, false]) {
      const c = await paint(options, { ...scene(), msaa });
      close(c[0], Math.exp(-1));
      close(c[2], 1);
      close(c[3], 1);
      const high = await paint(options, { ...scene([0, 2, 4], [0, 2, 0]), msaa });
      close(high[0], Math.exp(-Math.exp(-1)));
    }
    const diagonal = await paint(options, scene([0, 3, 4]));
    close(diagonal[0], Math.exp((-1.25 * (1 - Math.exp(-1.5))) / 1.5));
    const position: Vec3 = [0, 0, 4];
    const parallel = {
      position,
      viewProjection: multiply(
        orthographic(-3.25, 3.25, -3.25, 3.25, 0.1, 20),
        lookAt(position, [0, 0, 0]),
      ),
    };
    close(
      (await paint(options, { ...scene(), camera: parallel }, 22, 12))[0],
      Math.exp(-Math.exp(-1)),
    );
    const horizontal = await paint(options, scene([0, 0.00001, 4]));
    close(horizontal[0], Math.exp(-1));
    const layers = await paint({
      ...options,
      layers: [layer, { ...layer, falloff: 0 }],
      start: 1,
      distance: 2,
    });
    close(layers[0], Math.exp(-0.5));
    close((await paint({ ...options, start: 5 }))[0], 1);
    const sky = {
      ...scene(),
      batches: [],
      environment: {
        sunColor: [0, 0, 0] as const,
        skyHorizon: [0, 0, 0] as const,
        skyTop: [0, 0, 0] as const,
        exposure: 3,
      },
    };
    close((await paint({ ...options, sky: false }, sky))[2], 0);
    close(
      (await paint({ ...options, distance: 4, sky: true }, sky))[2],
      3 * (1 - Math.exp(-1)),
      0.008,
    );
  } finally {
    await destroy();
  }
}

export async function checkHeightValidation(device: GPUDevice) {
  const { fog, paint, destroy } = fixture(device);
  try {
    for (const bad of [
      { mode: "unsupported" } as unknown as FogOptions,
      { layers: [{ density: -1 }] },
      { layers: [{ density: 0 }, { density: 1 }, { density: 2 }] },
      { start: 1, distance: 1 },
      { anisotropy: 1 },
      { color: [1, NaN, 0] as const },
    ]) {
      let failed = false;
      try {
        await paint(bad);
      } catch (e) {
        failed = e instanceof RangeError;
      }
      if (!failed) throw Error(`Invalid atmosphere was accepted ${JSON.stringify(bad)}`);
    }
    await paint({ layers: [{ density: 0.1 }], sky: false });
    if (fog.inspect().mode !== "height" || fog.inspect().gridBytes !== 0)
      throw Error("The height path must not allocate 3D textures");
    await paint({ mode: "off" });
    if (fog.inspect().mode !== "off") throw Error("Stale fog activation");
  } finally {
    await destroy();
  }
}

export async function checkVolumeGrid(device: GPUDevice) {
  const { fog, paint, scene, destroy } = fixture(device);
  try {
    const settings: FogOptions = {
      mode: "volume",
      distance: 4,
      slices: 32,
      tileSize: 8,
      layers: [{ density: 0.25 }],
      color: [0, 0, 1],
      sun: 0,
    };
    for (const msaa of [false, true]) {
      const rgba = await paint(settings, { ...scene(), msaa });
      close(rgba[0], Math.exp(-1));
      close(rgba[2], 1);
      close(rgba[3], 1);
      const stats = fog.inspect();
      if (stats.mode !== "volume" || stats.gridBytes !== 9 * 9 * 33 * 8)
        throw Error("Unexpected froxel allocation");
      const near = await fog.readCell(4, 4, 0);
      close(near.transmittance, 1);
      close(near.scattering[2], 0);
      const middle = await fog.readCell(4, 4, 16);
      close(middle.transmittance, Math.exp(-0.25));
      close(middle.scattering[2], 1 - Math.exp(-0.25));
      const far = await fog.readCell(4, 4, 32);
      close(far.transmittance, Math.exp(-1));
    }
    const partial = await paint({ ...settings, distance: 16 });
    close(partial[0], Math.exp(-1));
    const clear = await paint({ ...settings, layers: [] });
    close(clear[0], 1);
    await paint({ mode: "height" });
    if (fog.inspect().gridBytes !== 0) throw Error("3D texture outlived the volume mode");
    if (
      !(await fog.readCell(0, 0, 0).then(
        () => false,
        () => true,
      ))
    )
      throw Error("Discarded grid allowed a readback");
  } finally {
    await destroy();
  }
}

export async function checkAdvectedFog(device: GPUDevice) {
  const { paint, destroy } = fixture(device);
  const cloud = {
    shape: { type: "box", center: [0, 0, 2], halfExtents: [6, 6, 2] },
    density: 0.26,
  } as const;
  const settings: FogOptions = {
    mode: "volume",
    distance: 4,
    tileSize: 4,
    slices: 64,
    color: [0, 0, 0],
    layers: [],
  };
  const sample = async (time: number, scale = 3, amount = 1, offset = 0) => {
    const noise = {
      scale: [scale, scale, scale] as const,
      velocity: [1, 0, 0] as const,
      offset: [offset, 0, 0] as const,
      amount,
    };
    return (await paint({ ...settings, time, volumes: [{ ...cloud, noise }] }))[0];
  };
  try {
    const fixed = (await paint({ ...settings, volumes: [cloud] }))[0];
    const points = [];
    for (let i = 0; i < 15; i++) points.push(await sample(i));
    if (Math.max(...points) - Math.min(...points) < 0.17)
      throw Error("Expected visible variation in drifting fog");
    close(await sample(8), points[8], 0.0001);
    close(await sample(3, 3, 1, 5), points[8], 0.0001);
    close(await sample(8 + 4096 * 3 * 1e6), points[8], 0.0001);
    close(await sample(-4096 * 3 + 8), points[8], 0.001);
    close(await sample(4, 3, 0), fixed, 0.0001);
    close((await paint({ ...settings, volumes: [cloud] }))[0], fixed, 0.0001);
    close(await sample(4, 0.0001), fixed, 0.004);
    for (const args of [
      [1, 0, 1],
      [0, 1, -1],
      [Infinity, 1, 1],
      [0, 1, NaN],
    ] as const) {
      let invalid = false;
      try {
        await sample(args[0], args[1], args[2]);
      } catch (e) {
        if (!(e instanceof RangeError)) throw e;
        invalid = true;
      }
      if (!invalid) throw Error("Invalid flow altered fog");
    }
  } finally {
    await destroy();
  }
}

export async function checkVolumeShapes(device: GPUDevice) {
  const { paint, destroy } = fixture(device);
  const center = [0, 0, 2] as const;
  const sphere = { shape: { type: "sphere", center, radius: 1 }, density: 0.5 } as const;
  const options: FogOptions = {
    mode: "volume",
    layers: [],
    distance: 4,
    slices: 128,
    tileSize: 8,
    color: [0, 0, 0],
  };
  try {
    const quat = Math.sin(Math.PI / 4);
    for (const shape of [
      sphere.shape,
      { type: "box", center, halfExtents: [1, 1, 0.25], rotation: [0, quat, 0, quat] },
      { type: "capsule", a: [0, 0, 1.5], b: [0, 0, 2.5], radius: 0.5 },
    ] as const) {
      const c = await paint({ ...options, volumes: [{ shape, density: 0.5 }] });
      close(c[0], Math.exp(-1), 0.014);
    }
    const bright = { ...sphere, emission: [0, 0, 2] as const };
    const front = await paint({ ...options, volumes: [bright, sphere] });
    const back = await paint({ ...options, volumes: [sphere, bright] });
    close(front[0], Math.exp(-2), 0.012);
    close(front[2], Math.exp(-2) + 2 * (1 - Math.exp(-2)), 0.015);
    close(front[2], back[2]);
    const beyond = await paint({
      ...options,
      distance: 16,
      volumes: [{ ...sphere, shape: { type: "sphere", center: [0, 0, -2], radius: 1 } }],
    });
    close(beyond[0], 1);
    const smaller = await paint({ ...options, volumes: [{ ...sphere, weight: 0.5 }] });
    close(smaller[0], Math.exp(-0.5), 0.014);
    const outside = await paint({ ...options, volumes: [{ ...sphere, enabled: false }] });
    close(outside[0], 1);
  } finally {
    await destroy();
  }
}

const medium: FogOptions = {
  mode: "volume",
  layers: [{ density: 0.25 }],
  color: [0, 0, 0],
  distance: 4,
  tileSize: 8,
  slices: 32,
  anisotropy: 0,
};

export async function checkVolumeLighting(device: GPUDevice) {
  for (const projected of [false, true]) {
    const lights = new ForwardPlus({ maxLights: 4 });
    const { paint, scene, destroy } = fixture(device, {
      lights,
      ...(projected ? { shadow: new VirtualShadows({ pageSize: 32, capacity: 4 }) } : {}),
    });
    try {
      const wall = scene();
      const sky = { ...wall, batches: [] };
      const beam = {
        ...wall,
        shadows: true,
        environment: {
          ...wall.environment,
          sunDirection: [0, 0, -1] as const,
          sunColor: [4 * Math.PI, 0, 0] as const,
          shadowRadius: 4,
        },
      };
      const blocked = await paint(medium, beam);
      const clear = await paint({ ...medium, shadows: false }, beam);
      close(clear[0] - blocked[0], 1 - Math.exp(-1), 0.03);
      // The four-meter beam occupies one quarter of the sun's depth interval.
      const lifted = await paint(medium, {
        ...beam,
        environment: { ...beam.environment, shadowBias: 0.25 },
      });
      close(lifted[0], clear[0]);
      const point = {
        type: "point",
        position: [0, 0, 2],
        color: [1, 0, 0],
        intensity: 2,
        radius: 1.5,
      } as const;
      lights.setLights([point]);
      const lit = await paint(medium, sky);
      if (lit[0] < 0.1 || lit[1] > 0.001) throw Error("Point did not illuminate the fog");
      close((await paint({ ...medium, lights: 0 }, sky))[0], 0);
      lights.setLights([
        { ...point, type: "spot", direction: [1, 0, 0], innerAngle: 0.15, outerAngle: 0.45 },
      ]);
      close((await paint(medium, sky))[0], 0);
      lights.setLights([]);
      close((await paint(medium, sky))[0], 0);
      const lamp = { shape: { type: "global" }, density: 0, emission: [1, 0, 0] } as const;
      close((await paint({ ...medium, layers: [], volumes: [lamp] }, sky))[0], 4);
    } finally {
      await destroy();
    }
  }
}
export async function checkVolumeBudget(device: GPUDevice) {
  const { renderer, fog, paint, scene, destroy, memory, color } = fixture(device);
  try {
    await paint({ ...medium, volumes: [{ shape: { type: "global" }, density: 1 }] });
    const previous = fog.inspect();
    const { used, limit } = memory.status().vram;
    const pressure = memory.reserve("Test pressure", { vram: limit - used - 1000 });
    let failed = false;
    try {
      await paint({ ...medium, slices: 128 });
    } catch (e) {
      failed = e instanceof RangeError;
    } finally {
      pressure.release();
    }
    if (
      !failed ||
      previous.gridBytes !== fog.inspect().gridBytes ||
      previous.volumes !== fog.inspect().volumes
    )
      throw Error("Budget failure corrupted the previous fog field");
    const before = await fog.readCell(1, 1, 32);
    close(before.transmittance, Math.exp(-5));
    try {
      submitCommands(device, (encoder) => {
        renderer.render(encoder, color.createView(), scene());
        fog.render(encoder, color, renderer.screenInputs(), medium);
        throw Error("Cancel fog");
      });
    } catch (error) {
      if (!(error instanceof Error) || error.message !== "Cancel fog") throw error;
    }
    if (
      !(await fog.readCell(1, 1, 4).then(
        () => false,
        () => true,
      ))
    )
      throw Error("Read an unsubmitted grid");
    await paint(medium);
    close((await fog.readCell(1, 1, 32)).transmittance, Math.exp(-1));
    await paint({ mode: "off" });
    await device.queue.onSubmittedWorkDone();
    if (memory.status().vram.used > used - previous.gridBytes) throw Error("Fog storage retained");
  } finally {
    await destroy();
  }
}

export async function checkVolumeAgent(device: GPUDevice) {
  const { fog, paint, destroy } = fixture(device);
  const catalog = new Catalog();
  let config: FogOptions = {};
  const remove = catalog.install(
    fogOperations(fog, "air", (settings) => {
      config = settings;
    }),
  );
  try {
    const reader = catalog.connect(["read"]);
    const admin = catalog.connect(["write", "debug"]);
    if (
      (await reader.invoke("air.sample", { x: 0, y: 0, z: 0 })).ok ||
      (await reader.invoke("air.set", {})).ok
    )
      throw Error("Fog permission escape");
    for (const bad of [
      { slices: 500 },
      { volumes: [{ shape: { type: "global" }, density: 0.2, noise: { scale: [2, 3, 0] } }] },
      { mode: "volume", distance: 3, start: 8 },
      { color: [2, 3] },
      {
        volumes: [
          { shape: { type: "box", center: [0, 0, 0], halfExtents: [0, 1, 1] }, density: 1 },
        ],
      },
    ]) {
      if ((await admin.invoke("air.set", bad)).ok) throw Error("Accepted invalid fog parameters");
    }
    if (Object.keys(config).length) throw Error("Invalid configuration modified scene");
    const change = {
      ...medium,
      layers: [],
      volumes: [{ shape: { type: "global" }, density: 0.25 }],
    };
    const write = await admin.invoke("air.set", change);
    if (!write.ok) throw Error(JSON.stringify(write));
    const c = await paint(config);
    close(c[0], Math.exp(-1));
    const stats = await reader.invoke("air.stats", {});
    if (!stats.ok || (stats.value as { volumes: number }).volumes !== 1)
      throw Error("Fog stats unavailable");
    const sample = await admin.invoke("air.sample", { x: 4, y: 4, z: 32 });
    if (!sample.ok) throw Error("Fog sample unavailable");
    close((sample.value as { transmittance: number }).transmittance, Math.exp(-1));
    const noisy = {
      shape: { type: "global" },
      density: 0.2,
      noise: { scale: [2, 3, 5], amount: 0.72, velocity: [1, 0, -1] },
    };
    if (!(await admin.invoke("air.set", { volumes: [noisy] })).ok)
      throw Error("Valid fog noise could not be applied");
    if ((await admin.invoke("air.sample", { x: 9, y: 4, z: 0 })).ok)
      throw Error("Accepted out-of-range sample");
  } finally {
    remove();
    await destroy();
  }
}
