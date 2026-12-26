import { Catalog } from "@crystal/agent";
import { readPixels, submitCommands } from "@crystal/gpu";
import { Renderer, type Vec3 } from "@crystal/renderer";
import { Memory } from "@crystal/resources";
import { clipmapOperations } from "@crystal/streaming/agent";
import { createClipmap, heightmap, type TerrainField } from "@crystal/streaming/clipmap";

function check(pass: boolean, message: string) {
  if (!pass) throw Error(message);
}

const field: TerrainField = {
  bounds: [-2, 2],
  wgsl: `
fn terrain(p:vec2f, pitch:f32)->TerrainPoint{
 let height=sin(p.x*0.37)*cos(p.y*0.85);
 return TerrainPoint(height, vec3f(0.,1.,0.), p, vec3f(0.,1.,0.));
}`,
};

function setup(device: GPUDevice) {
  const memory = new Memory();
  const renderer = new Renderer(device, "rgba8unorm", {
    memory,
    shadowSize: 32,
    surfaceWGSL: "s.albedo=vec3f(0);s.emission=f.color.rgb*4.;",
  });
  const map = createClipmap(device, renderer, {
    segments: 32,
    levels: 4,
    spacing: 0.5,
    memory,
    field,
    batch: { surface: "custom" },
  });
  return {
    memory,
    map,
    renderer,
    async destroy() {
      map.destroy();
      check(
        memory.status().vram.pending >= map.stats().vram,
        "Released terrain while GPU work is pending",
      );
      renderer.destroy();
      await device.queue.onSubmittedWorkDone();
      check(memory.status().count === 0, "Terrain allocations remained after release");
    },
  };
}

// Inspect the generated vertex storage before the indexed render pass.
export function reader(device: GPUDevice, n: number) {
  const pipeline = device.createComputePipeline({
    layout: "auto",
    compute: {
      module: device.createShaderModule({
        code: `
@group(0) @binding(0) var<storage,read> source:array<vec4f>;
@group(0) @binding(1) var<storage,read_write> dest:array<vec4f>;
@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) id:vec3u) {
 let i=id.x;
 if(i<arrayLength(&dest)){dest[i]=source[i*3u];}
}`,
      }),
    },
  });
  const bytes = n * 16;
  const output = device.createBuffer({
    size: bytes,
    usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC,
  });
  const staging = device.createBuffer({
    size: bytes,
    usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST,
  });
  return {
    async copy(vertex: GPUBuffer) {
      const group = device.createBindGroup({
        layout: pipeline.getBindGroupLayout(0),
        entries: [vertex, output].map((buffer, binding) => ({ binding, resource: { buffer } })),
      });
      submitCommands(device, (e) => {
        const pass = e.beginComputePass();
        pass.setPipeline(pipeline);
        pass.setBindGroup(0, group);
        pass.dispatchWorkgroups(Math.ceil(n / 64));
        pass.end();
        e.copyBufferToBuffer(output, 0, staging, 0, bytes);
      });
      await staging.mapAsync(GPUMapMode.READ);
      const data = new Float32Array(staging.getMappedRange()).slice();
      staging.unmap();
      return data;
    },
    destroy() {
      output.destroy();
      staging.destroy();
    },
  };
}

function boundary(data: Float32Array, half: number) {
  const coords = new Set<string>();
  for (let i = -half; i <= half; i++) {
    for (const [x, z] of [
      [i, half],
      [i, -half],
      [half, i],
      [-half, i],
    ]) {
      const j = ((z + 16) * 33 + x + 16) * 4;
      coords.add(data.subarray(j, j + 3).join(","));
    }
  }
  return coords;
}

export async function checkRingContinuity(device: GPUDevice) {
  const set = setup(device),
    { map } = set,
    inspect = reader(device, 33 * 33);
  try {
    for (const p of [
      [-2.501, 4, -0.501],
      [-0.01, 3, -0.01],
      [0, 3, 0],
      [0.49, 4, 1.9],
      [15999.75, 120, -15792.5],
    ] as const) {
      submitCommands(device, (e) => map.update(e, p));
      let finer = await inspect.copy(map.meshes[0].vertex);
      for (let i = 1; i < map.meshes.length; i++) {
        const coarser = await inspect.copy(map.meshes[i].vertex);
        const edge = boundary(finer, 16),
          rim = boundary(coarser, 8);
        check(
          edge.size === 64 && rim.size === 64 && [...edge].every((v) => rim.has(v)),
          `Nonmatching clipmap boundary ${p} at ${i}`,
        );
        finer = coarser;
      }
    }
  } finally {
    inspect.destroy();
    await set.destroy();
  }
}

export async function checkRingCoverage(device: GPUDevice) {
  const set = setup(device),
    { map, renderer } = set;
  const target = device.createTexture({
    size: [256, 256],
    format: "rgba8unorm",
    usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC,
  });
  try {
    for (const [x, z] of [
      [0, 0],
      [-1.55, 1.51],
      [1.51, -1.75],
      [16000, -16000],
    ]) {
      const position: Vec3 = [x, 40, z];
      const camera = {
        position,
        viewProjection: new Float32Array([
          1 / 55,
          0,
          0,
          0,
          0,
          0,
          0.01,
          0,
          0,
          -1 / 55,
          0,
          0,
          -x / 55,
          z / 55,
          0.5,
          1,
        ]),
      };
      submitCommands(device, (e) => {
        const batches = map.update(e, position);
        renderer.render(e, target.createView(), {
          batches,
          width: 256,
          height: 256,
          camera,
          shadows: false,
          msaa: false,
          environment: { fogDensity: 0, skyTop: [0, 0, 0], skyHorizon: [0, 0, 0] },
        });
      });
      const { data } = await readPixels(device, target);
      for (let i = 1; i < data.length; i += 4)
        check(data[i] > 120, `Uncovered terrain at ${x},${z}`);
    }
  } finally {
    target.destroy();
    await set.destroy();
  }
}

export async function checkRingOperations(device: GPUDevice) {
  const set = setup(device),
    { map } = set;
  const catalog = new Catalog();
  const detach = catalog.install(clipmapOperations(map, "land"));
  const viewer = catalog.connect(["read"]),
    director = catalog.connect(["read", "debug", "write"]);
  const step = () => submitCommands(device, (e) => map.update(e, [0, 0, 0]));
  try {
    step();
    step();
    check(map.stats().updates === 1 && map.stats().triangles === 6656, "Repeated terrain dispatch");
    check((await viewer.invoke("land.stats")).ok, "Missing terrain status");
    check(!(await viewer.invoke("land.refresh")).ok, "Read-only terrain refresh");
    check(!(await viewer.invoke("land.ring", { level: 0 })).ok, "Read-only grid inspection");
    check((await director.invoke("land.ring", { level: 3 })).ok, "Valid ring rejected");
    check(!(await director.invoke("land.ring", { level: 4 })).ok, "Invalid ring accepted");
    check((await director.invoke("land.refresh")).ok, "Failed terrain refresh");
    step();
    check(map.stats().updates === 2, "Terrain stayed stale after invalidation");
    const expected = Error("canceled terrain generation");
    try {
      submitCommands(device, (encoder) => {
        map.update(encoder, [97, 0, 75]);
        throw expected;
      });
    } catch (error) {
      if (error !== expected) throw error;
    }
    check(map.stats().dirty, "Canceled terrain was reused");
    submitCommands(device, (e) => map.update(e, [97, 0, 75]));
    check(!map.stats().dirty, "Terrain was not regenerated at the same position");
  } finally {
    detach();
    await set.destroy();
  }
}

export async function checkRingRelease(device: GPUDevice) {
  const memory = new Memory({ vram: 150000 });
  const renderer = new Renderer(device, "rgba8unorm", { memory, shadowSize: 32 });
  const baseline = memory.status().count;
  try {
    for (const source of [field, { ...field, bounds: [2, -2] as const }]) {
      let refused = false;
      try {
        createClipmap(device, renderer, { segments: 32, memory, field: source }).destroy();
      } catch (e) {
        refused = e instanceof RangeError;
      }
      await device.queue.onSubmittedWorkDone();
      check(
        refused && memory.status().count === baseline,
        "Partially allocated clipmap or invalid height range",
      );
    }
  } finally {
    renderer.destroy();
  }
}

export async function checkRingHeightmap(device: GPUDevice) {
  await verifyField(device, 0);
  await verifyField(device, 3);
}
async function verifyField(device: GPUDevice, border: number) {
  const memory = new Memory();
  const renderer = new Renderer(device, "rgba8unorm", { memory, shadowSize: 32 });
  const land = heightmap({
    width: 3 + 2 * border,
    height: 2 + 2 * border,
    spacing: 1,
    border,
    origin: [-1.25 - border * 2, -0.5 - border * 2],
    values: border
      ? Float32Array.from({ length: 72 }, (_, k) => (k * 13) % 37)
      : new Float32Array([1, 8, 2, -1, 22, 32]),
  });
  const field = land.upload(device, memory);
  const map = createClipmap(device, renderer, {
    field,
    memory,
    segments: 32,
    levels: 2,
    spacing: 0.5,
  });
  const copy = reader(device, 33 * 33);
  try {
    submitCommands(device, (e) => map.update(e, [0.25, 1, 0.25]));
    const points = await copy.copy(map.meshes[0].vertex);
    for (let i = 0; i < points.length; i += 4) {
      const expected = land.heightAt(points[i], points[i + 2]);
      check(Math.abs(points[i + 1] - expected) < 1e-4, "CPU and GPU elevations disagree");
    }
  } finally {
    map.destroy();
    field.destroy();
    copy.destroy();
    renderer.destroy();
    await device.queue.onSubmittedWorkDone();
  }
  check(memory.status().count === 0, "Leaked elevation texture");
}

export async function checkRingTraversal(device: GPUDevice) {
  const memory = new Memory();
  const renderer = new Renderer(device, "rgba8unorm", { memory, shadowSize: 64 });
  const map = createClipmap(device, renderer, { memory, field });
  const footprint = memory.status().vram.used;
  const inspect = reader(device, 129 ** 2);
  try {
    check(map.stats().span === 65536, "Default terrain extent");
    for (let i = 0; i < 65; i++) {
      const x = i * 500 - 16000,
        z = 16000 - i * 500;
      submitCommands(device, (e) => map.update(e, [x, 100, z]));
      check(memory.status().vram.used === footprint, "Working set grew during terrain traversal");
      if (i % 16 === 0) {
        const tile = await inspect.copy(map.meshes[0].vertex);
        const center = 4 * (129 * 64 + 64);
        check(tile[center] === x && tile[center + 2] === z, "Unreplenished terrain after movement");
        check(
          Math.abs(tile[center + 1] - Math.sin(x * 0.37) * Math.cos(z * 0.85)) < 0.003,
          "Stale vertex elevation",
        );
      }
    }
    console.log("Terrain clipmap", JSON.stringify(map.stats()));
  } finally {
    inspect.destroy();
    map.destroy();
    renderer.destroy();
    await device.queue.onSubmittedWorkDone();
  }
  check(memory.status().count === 0, "Leaked terrain buffers after crossing");
}
