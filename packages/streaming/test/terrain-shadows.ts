import { Catalog } from "@crystal/agent";
import { plane, transform } from "@crystal/geometry";
import { readPixels, submitCommands } from "@crystal/gpu";
import { Renderer } from "@crystal/renderer";
import { Memory } from "@crystal/resources";
import { VirtualShadows } from "@crystal/shadows";
import { terrainShadowOperations } from "@crystal/streaming/agent";
import { createClipmap, heightmap } from "@crystal/streaming/clipmap";
import { createTerrainShadows } from "@crystal/streaming/terrain-shadows";
import { reader } from "./clipmap.ts";

function check(value: boolean, reason: string) {
  if (!value) throw Error(reason);
}

function setup(device: GPUDevice) {
  const memory = new Memory();
  const shadow = new VirtualShadows({ pageSize: 32, maxLevel: 4, capacity: 96, maxWrites: 96 });
  const renderer = new Renderer(device, "rgba8unorm", { memory, shadow });
  const land = heightmap({
    width: 33,
    height: 33,
    origin: [-1, -1],
    spacing: 1 / 16,
    values: Float32Array.from({ length: 33 ** 2 }, (_, i) => (i % 33 >= 24 ? 0.85 : 0)),
  });
  const field = land.upload(device, memory);
  const options = { field, memory, tiles: 2, segments: 16, spacing: 1 / 16, inset: 0.02 };
  const before = memory.status();
  const map = createTerrainShadows(device, renderer, options);
  return {
    memory,
    shadow,
    renderer,
    land,
    field,
    map,
    options,
    before,
    async destroy() {
      map.destroy();
      check(
        memory.status().vram.pending >= map.stats().vram,
        "Terrain shadows released before submission",
      );
      field.destroy();
      renderer.destroy();
      await device.queue.onSubmittedWorkDone();
      check(memory.status().count === 0, "Terrain shadows leaked resources");
    },
  };
}

export async function checkShadowTerrainLayout(device: GPUDevice) {
  const set = setup(device);
  const { map, land, memory, before } = set;
  const copy = reader(device, 17 ** 2);
  try {
    const { vram, ram, tiles, span, triangles } = map.stats();
    check(span === 2 && tiles === 2 && triangles === 2048, "Incomplete world grid");
    check(memory.status().vram.used === before.vram.used + vram, "Incorrect terrain VRAM cost");
    check(
      memory.status().ram.used === before.ram.used + ram && ram < 2048,
      "Unexpected CPU height storage",
    );
    const draw = () =>
      submitCommands(device, (encoder) => {
        const batches = map.update(encoder);
        check(
          batches.every((b) => b.shadowOnly && b.revision === 0),
          "Terrain entered camera rendering",
        );
        check(Math.abs(batches[0].instances[0].model[13] + 0.02) < 1e-6, "Terrain inset missing");
      });
    draw();
    draw();
    check(map.stats().builds === 4 && map.stats().dirty === 0, "Unchanged terrain rebuilt");
    const seams = new Map<string, number>();
    for (const mesh of map.meshes) {
      const points = await copy.copy(mesh.vertex);
      for (let i = 0; i < points.length; i += 4) {
        const [x, h, z] = points.subarray(i, i + 3);
        check(Math.abs(h - land.heightAt(x, z)) < 1e-6, "Proxy height differs from shared field");
        const id = [x, z].join(",");
        seams.set(id, (seams.get(id) ?? 0) + 1);
      }
    }
    check(seams.size === 33 ** 2 && seams.get("0,0") === 4, "Grid borders disagree");
    map.invalidate([0.2, 0.2, 0.8, 0.8]);
    draw();
    check(
      map.meshes.map((mesh) => mesh.revision).join() === "1,1,1,2",
      "Unrelated tiles invalidated",
    );
    map.invalidate([0, 0, 0, 0]);
    check(map.stats().dirty === 4, "Shared boundary refresh excluded a neighbor");
    draw();
    check(map.stats().builds === 9, "Refresh count diverged from GPU work");
  } finally {
    copy.destroy();
    await set.destroy();
  }
}

export async function checkShadowTerrainMotion(device: GPUDevice) {
  const set = setup(device);
  const { map, field, renderer, memory, shadow } = set;
  const clip = createClipmap(device, renderer, {
    field,
    memory,
    segments: 32,
    levels: 2,
    spacing: 1 / 16,
    batch: { castShadow: false },
  });
  const target = device.createTexture({
    size: [64, 64],
    format: "rgba8unorm",
    usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC,
  });
  const floor = renderer.createMesh(plane(2, 2));
  const base = { mesh: floor, instances: [{ model: transform() }], castShadow: false };
  async function draw(x: number, terrain: boolean, enabled = true) {
    submitCommands(device, (encoder) => {
      const camera = {
        position: [x, 2, 0] as const,
        viewProjection: new Float32Array([1, 0, 0, 0, 0, 0, 0.25, 0, 0, -1, 0, 0, -x, 0, 0.5, 1]),
      };
      const receive = terrain ? clip.update(encoder, camera.position) : [base];
      renderer.render(encoder, target.createView(), {
        width: 64,
        height: 64,
        msaa: false,
        camera,
        shadows: enabled,
        batches: [...receive, ...map.update(encoder)],
        environment: {
          fogDensity: 0,
          sunColor: [3, 3, 3],
          sunDirection: [1, 1, 0],
          shadowRadius: 2,
          ambient: [0.05, 0.05, 0.05],
        },
      });
    });
    await shadow.collect();
    return (await readPixels(device, target)).data;
  }
  try {
    const off = await draw(0, false, false);
    await draw(0, false);
    const on = await draw(0, false);
    const center = 32 * 256 + 32 * 4;
    check(on[center] + 60 < off[center], "Off-camera ridge did not shade a receiver");
    await draw(0, true);
    await draw(0, true);
    const moving = await draw(0.125, true);
    check(moving[center] + 60 < off[center], "Ridge shadow lost during clipmap movement");
    check(
      map.stats().builds === 4 && shadow.stats().invalidated === 0,
      "Clipmap movement reset the sun pool",
    );
    check((await renderer.readStats()).visible === 2, "Terrain proxies entered visibility stats");
  } finally {
    target.destroy();
    clip.destroy();
    floor.destroy();
    await set.destroy();
  }
}

export async function checkShadowTerrainAgent(device: GPUDevice) {
  const set = setup(device);
  const { map } = set;
  const catalog = new Catalog();
  const remove = catalog.install(terrainShadowOperations(map, "ridge"));
  const reader = catalog.connect(["read"]),
    editor = catalog.connect(["debug", "write"]);
  try {
    submitCommands(device, (encoder) => map.update(encoder));
    check(
      (await reader.invoke("ridge.stats")).ok && !(await reader.invoke("ridge.refresh")).ok,
      "Bad proxy permissions",
    );
    check((await editor.invoke("ridge.tile", { index: 3 })).ok, "Missing terrain tile");
    check(!(await editor.invoke("ridge.tile", { index: 4 })).ok, "Out-of-range tile accepted");
    check(
      !(await editor.invoke("ridge.refresh", { bounds: [2, 1, 0, 0] })).ok,
      "Invalid bounds accepted",
    );
    check(
      (await editor.invoke("ridge.refresh", { bounds: [-0.8, -0.8, -0.2, -0.2] })).ok &&
        map.stats().dirty === 1,
      "Incorrect dirty rectangle",
    );
    const error = Error("Discarded terrain recording");
    try {
      submitCommands(device, (encoder) => {
        map.update(encoder);
        throw error;
      });
    } catch (thrown) {
      if (thrown !== error) throw thrown;
    }
    check(
      map.stats().dirty === 1 && map.tile(0).dirty,
      "Aborted frame lost the pending terrain tile",
    );
    submitCommands(device, (encoder) => map.update(encoder));
    check(
      map.stats().dirty === 0 && map.stats().builds === 6,
      "Failed to restore canceled terrain",
    );
  } finally {
    remove();
    await set.destroy();
  }
}

export async function checkShadowTerrainBudget(device: GPUDevice) {
  const memory = new Memory({ vram: 58000 });
  const renderer = new Renderer(device, "rgba8unorm", { memory, shadowSize: 16 });
  const base = memory.status().count;
  const field = {
    bounds: [0, 1] as const,
    wgsl: "fn terrain(p:vec2f, pitch:f32)->TerrainPoint{return TerrainPoint(0.,vec3f(0.,1.,0.),p,vec3f(1.));}",
  };
  const cases = [
    {},
    { tiles: 0 },
    { spacing: NaN },
    { inset: -2 },
    { origin: [Infinity, 0] as const },
  ];
  try {
    for (const settings of cases) {
      let rejected = false;
      try {
        createTerrainShadows(device, renderer, {
          field,
          memory,
          tiles: 2,
          segments: 16,
          ...settings,
        }).destroy();
      } catch (error) {
        rejected = error instanceof RangeError;
      }
      await device.queue.onSubmittedWorkDone();
      check(rejected && memory.status().count === base, "Bad terrain layout leaked allocations");
    }
  } finally {
    renderer.destroy();
  }
}

export async function checkShadowTerrainOffset(device: GPUDevice) {
  const memory = new Memory();
  const renderer = new Renderer(device, "rgba8unorm", { memory, shadowSize: 16 });
  const field = {
    bounds: [0, 128] as const,
    wgsl: `fn terrain(p:vec2f,pitch:f32)->TerrainPoint{
      return TerrainPoint(0.5 * (p.x+8620.25), vec3f(0.,1.,0.), p, vec3f(1.));
    }`,
  };
  const origin = [-8620.25, -5350.5] as const;
  const map = createTerrainShadows(device, renderer, {
    field,
    memory,
    origin,
    tiles: 2,
    segments: 16,
    spacing: 8,
  });
  const copy = reader(device, 17 ** 2);
  try {
    submitCommands(device, (encoder) => map.update(encoder));
    const corner = await copy.copy(map.meshes[3].vertex);
    const [x, z] = map.tile(3).origin;
    check(
      corner[0] === x && corner[2] === z && corner[1] === 64,
      "Non-centered terrain grid sampled the wrong world position",
    );
    check(
      x === origin[0] + 128 && z === origin[1] + 128,
      "World origin did not offset grid coordinates",
    );
    map.invalidate([0, 0, 100, 100]);
    check(map.stats().dirty === 0, "Distant edits invalidated a local caster set");
  } finally {
    map.destroy();
    copy.destroy();
    renderer.destroy();
    await device.queue.onSubmittedWorkDone();
    check(memory.status().count === 0, "Local terrain grid leaked");
  }
}
