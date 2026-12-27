/// <reference lib="es2025.float16" />
import { type Batch, type Frame, type MaterialOptions, Renderer } from "@crystal/renderer";
import { BudgetError, Memory } from "@crystal/resources";
import { projection } from "./projection.ts";

function check(value: unknown, reason: string): asserts value {
  if (!value) throw Error(reason);
}
function close(value: number, expected: number, tolerance = 0.002) {
  check(Math.abs(value - expected) <= tolerance, `Expected ${expected}, got ${value}`);
}
function model(x = 0, z = 0.5, w = 1) {
  return new Float32Array([w, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, 0, z, 1]);
}
const quad = {
  vertices: new Float32Array(
    [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ].flatMap(([x, y]) => [x, y, 0, 0, 0, -1, x / 2 + 0.5, y / 2 + 0.5, 1, 1, 1, 1]),
  ),
  indices: new Uint32Array([0, 1, 2, 0, 2, 3]),
};
function setup(device: GPUDevice, surfaceWGSL = "", motion = false) {
  const memory = new Memory();
  const renderer = new Renderer(device, "rgba16float", {
    memory,
    shadowSize: 128,
    motion,
    surfaceWGSL,
    occlusion: true,
  });
  const mesh = renderer.createMesh(quad);
  const target = device.createTexture({
    format: "rgba16float",
    size: [64, 64],
    usage: GPUTextureUsage.COPY_SRC | GPUTextureUsage.RENDER_ATTACHMENT,
  });
  const pixel = device.createBuffer({
    size: 8,
    usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
  });
  const textures: GPUTexture[] = [];
  function texture(bytes: number[], srgb = false) {
    const texture = device.createTexture({
      format: srgb ? "rgba8unorm-srgb" : "rgba8unorm",
      size: [1, 1],
      usage: GPUTextureUsage.COPY_DST | GPUTextureUsage.TEXTURE_BINDING,
    });
    textures.push(texture);
    device.queue.writeTexture({ texture }, new Uint8Array(bytes), {}, [1, 1]);
    return texture.createView();
  }
  const view = target.createView();
  async function draw(batches: Batch[], options: Partial<Frame> = {}) {
    const encoder = device.createCommandEncoder();
    renderer.render(encoder, view, {
      camera: { viewProjection: projection(), position: [0, 0, -1] },
      width: 64,
      height: 64,
      msaa: false,
      shadows: false,
      batches,
      environment: {
        ambient: [0, 0, 0],
        sunColor: [0, 0, 0],
        skyTop: [0, 0, 0],
        skyHorizon: [0, 0, 0],
        fogDensity: 0,
      },
      ...options,
    });
    encoder.copyTextureToBuffer(
      { texture: target, origin: [32, 32, 0] },
      { buffer: pixel },
      [1, 1],
    );
    device.queue.submit([encoder.finish()]);
    await pixel.mapAsync(GPUMapMode.READ);
    const rgb = Array.from(new Float16Array(pixel.getMappedRange()));
    pixel.unmap();
    return rgb;
  }
  function batch(options: MaterialOptions): Batch {
    return {
      mesh,
      pbr: renderer.createMaterial(options),
      instances: [{ model: model(), roughness: 0.5, metallic: 0.8 }],
      revision: 0,
    };
  }
  async function dispose() {
    renderer.destroy();
    target.destroy();
    pixel.destroy();
    for (const texture of textures) texture.destroy();
    await device.queue.onSubmittedWorkDone();
    check(memory.status().count === 0, "Retained material allocations");
  }
  return { renderer, memory, mesh, batch, draw, texture, dispose };
}

export async function checkInstanceParameter(device: GPUDevice) {
  for (const motion of [false, true]) {
    const { batch, draw, dispose } = setup(
      device,
      "s.emission=vec3f(abs(f.parameter), f.material.z, frame.surfaceParams.x);",
      motion,
    );
    try {
      const row = batch({});
      row.surface = "custom";
      const painted = { model: model(), parameter: -2.375, emissive: 0.125 };
      row.instances = [{ model: model(4), parameter: 42 }, painted];
      const rgb = await draw([row], { surfaceParams: [0.625, 0, 0, 0] });
      close(rgb[0], 2.375);
      close(rgb[1], 0.125);
      close(rgb[2], 0.625);
      row.revision = 1;
      row.instances = [{ model: model(4) }, { model: model() }];
      const reset = await draw([row]);
      close(reset[0], 0);
      close(reset[1], 0);
      row.revision = 2;
      row.instances = [{ model: model(), parameter: Number.NaN }];
      let rejected = false;
      try {
        await draw([row]);
      } catch (error) {
        rejected = error instanceof RangeError;
      }
      check(rejected, "Invalid instance parameter reached the GPU");
    } finally {
      await dispose();
    }
  }
}

export async function checkFrameSurfaceParams(device: GPUDevice) {
  for (const motion of [false, true]) {
    const { renderer, draw, batch, dispose } = setup(
      device,
      "s.emission=frame.surfaceParams.xyz*frame.surfaceParams.w;",
      motion,
    );
    try {
      const row = batch({});
      row.surface = "custom";
      close((await draw([row], { surfaceParams: [0.25, 0.75, 0.5, 2] }))[0], 0.5);
      close((await draw([row], { surfaceParams: [0.625, 0.75, 0.5, 1] }))[0], 0.625);
      check(
        (await renderer.readStats()).uploadedBytes === 0,
        "Uniform update invalidated static instances",
      );
      close((await draw([row]))[0], 0);
      let rejected = false;
      try {
        await draw([row], { surfaceParams: [1, NaN, 0, 0] });
      } catch (error) {
        rejected = error instanceof RangeError;
      }
      check(rejected, "Invalid surface parameter reached the GPU");
    } finally {
      await dispose();
    }
  }
}

export async function checkMaterialPrograms(device: GPUDevice) {
  const { batch, draw, dispose } = setup(device, "s.emission=vec3f(.125,.25,.5);");
  let compilations = 0;
  const surfaceWGSL = () => {
    compilations++;
    return {
      functions: "fn enamel()->f32 {return .75;}",
      body: "s.emission=vec3f(enamel(),.25,.125);",
    };
  };
  try {
    const ordinary = batch({ variant: 157 }),
      one = batch({ variant: 157, surfaceWGSL }),
      two = batch({ variant: 158, surfaceWGSL });
    ordinary.surface = one.surface = two.surface = "custom";
    check(compilations === 0, "Material shader compiled before being used");
    close((await draw([ordinary]))[0], 0.125);
    close((await draw([one]))[0], 0.75);
    close((await draw([two], { shadows: true }))[0], 0.75);
    close((await draw([ordinary]))[0], 0.125);
    check(Number(compilations) === 1, "Equivalent specialized material pipelines were rebuilt");
  } finally {
    await dispose();
  }
}

export async function checkPBRChannels(device: GPUDevice) {
  const { draw, batch, texture, dispose } = setup(
    device,
    "s.emission=vec3f(s.occlusion,s.roughness,s.metallic);",
  );
  try {
    const ormMap = texture([64, 170, 235, 0]);
    const combined = batch({ ormMap, occlusionStrength: 0.5 });
    combined.surface = "custom";
    const [ao, roughness, metallic] = await draw([combined]);
    close(ao, 0.5 + 32 / 255);
    close(roughness, 85 / 255);
    close(metallic, (0.8 * 235) / 255);
    const separate = batch({ ormMap, occlusionMap: texture([0, 240, 0, 255]) });
    separate.surface = "custom";
    close((await draw([separate], { msaa: true }))[0], 0);
    const emission = batch({ emissiveMap: texture([128, 255, 0, 0], true), emission: [4, 3, 0.5] });
    emission.albedoMap = texture([0, 0, 0, 255]);
    const [r, g, b] = await draw([emission]);
    close(r, 4 * ((128 / 255 + 0.055) / 1.055) ** 2.4, 0.01);
    close(g, 3);
    close(b, 0);
  } finally {
    await dispose();
  }
}

export async function checkPBRNormals(device: GPUDevice) {
  const { draw, batch, texture, renderer, dispose } = setup(device, "s.emission=0.5+0.5*s.normal;");
  try {
    const normalMap = texture([255, 128, 128, 255]);
    const item = batch({ normalMap });
    item.surface = "custom";
    const [r, g, b] = await draw([item]);
    close(r, 1);
    close(g, 0.5, 0.004);
    close(b, 0.5, 0.004);
    item.mesh = renderer.createMesh({
      ...quad,
      tangents: new Float32Array(Array(4).fill([0, 1, 0, 1]).flat()),
    });
    const [tx, ty] = await draw([item]);
    close(tx, 0.5, 0.004);
    close(ty, 1);
    item.pbr = renderer.createMaterial({ normalMap: texture([128, 255, 128, 0]) });
    close((await draw([item]))[0], 1);
    item.instances = [{ model: model(0, 0.5, -2) }];
    item.revision = 1;
    close((await draw([item]))[0], 0);
    item.pbr = renderer.createMaterial({ normalMap, normalScale: 0 });
    close((await draw([item]))[2], 0);
    const uvless = quad.vertices.slice();
    for (let i = 6; i < uvless.length; i += 12) uvless[i] = uvless[i + 1] = 0;
    item.mesh = renderer.createMesh({ vertices: uvless, indices: quad.indices });
    item.pbr = renderer.createMaterial({ normalMap });
    close((await draw([item]))[2], 0);
  } finally {
    await dispose();
  }
}

export async function checkPBRMask(device: GPUDevice) {
  const { draw, batch, texture, renderer, mesh, dispose } = setup(device);
  try {
    const leaf = batch({ alphaCutoff: 0.5, opacity: 0.5, emission: [2, 0, 0] });
    leaf.occluder = true;
    const far: Batch = {
      mesh,
      instances: [{ model: model(0, 0.8), tint: [0, 1, 0], emissive: 1 }],
    };
    close((await draw([leaf, far]))[0], 2);
    leaf.albedoMap = texture([255, 255, 255, 252]);
    close((await draw([leaf, far], { occlusion: true }))[1], 1);
    leaf.albedoMap = texture([255, 255, 255, 255]);
    leaf.pbr = renderer.createMaterial({
      maskMap: texture([0, 255, 255, 255]),
      alphaCutoff: 0.1,
      emission: [1, 0, 0],
    });
    close((await draw([leaf, far]))[1], 1);
    leaf.mesh = renderer.createMesh({ ...quad, vertexAlpha: new Float32Array(4).fill(0.1) });
    leaf.pbr = renderer.createMaterial({ alphaCutoff: 0.2, emission: [1, 0, 0] });
    close((await draw([leaf, far]))[1], 1);
    delete leaf.pbr;
    close((await draw([leaf, far]))[1], 0);
  } finally {
    await dispose();
  }
}

export async function checkPBRLifecycle(device: GPUDevice) {
  const { draw, batch, memory, renderer, dispose } = setup(device);
  try {
    const { limit, used } = memory.status().vram;
    const cap = memory.reserve("Other assets", { vram: limit - used });
    let rejected = false;
    try {
      renderer.createMaterial({ emission: [1, 0, 0] });
    } catch (e) {
      rejected = e instanceof BudgetError;
    }
    check(rejected, "Material ignored the shared budget");
    cap.release();
    const part = batch({ emission: [1, 0, 0] });
    await draw([part]);
    await draw([part]);
    check((await renderer.readStats()).uploadedBytes === 0, "Static material reuploaded instances");
    part.pbr?.destroy();
    part.pbr?.destroy();
    check(
      await draw([part]).then(
        () => false,
        (e) => String(e).includes("material"),
      ),
      "Released material rendered again",
    );
  } finally {
    await dispose();
  }
}

export async function checkPBRVariant(device: GPUDevice) {
  const { draw, batch, renderer, dispose } = setup(
    device,
    "s.emission=vec3f(f32(materialVariant()&255u),s.occlusion,0);",
  );
  try {
    const item = batch({ variant: 65535 });
    item.surface = "custom";
    close((await draw([item]))[0], 255);
    item.pbr = renderer.createMaterial({ variant: 17 });
    close((await draw([item]))[0], 17);
    delete item.pbr;
    close((await draw([item]))[0], 0);
    for (const options of [
      { variant: 65536 },
      { variant: -1 },
      { variant: 1.5 },
      { opacity: 1.1 },
      { coat: 1.001 },
      { coatRoughness: -0.1 },
      { alphaCutoff: -1 },
      { normalScale: Infinity },
      { emission: [1, -1, 1] as const },
    ]) {
      let failed = false;
      try {
        renderer.createMaterial(options);
      } catch (error) {
        failed = error instanceof RangeError;
      }
      check(failed, "Invalid surface accepted");
    }
  } finally {
    await dispose();
  }
}

export async function checkPBRStandardShadow(device: GPUDevice) {
  const { draw, batch, mesh, renderer, texture, dispose } = setup(device);
  const ground: Batch = { mesh, castShadow: false, instances: [{ model: model(0, 0.85) }] };
  const blocker = batch({ alphaCutoff: 0.5 });
  blocker.instances = [{ model: model(1.6, 0.05, 0.5) }];
  const environment = {
    sunDirection: [2, 0, -1],
    sunColor: [3, 3, 3],
    ambient: [0, 0, 0],
    skyTop: [0, 0, 0],
    skyHorizon: [0, 0, 0],
    fogDensity: 0,
    shadowCenter: [0, 0, 0.4],
    shadowRadius: 2,
    shadowBias: 0.001,
  } as const;
  const paint = async () => (await draw([ground, blocker], { environment, shadows: true }))[0];
  try {
    const shaded = await paint();
    blocker.albedoMap = texture([255, 255, 255, 0]);
    const lit = await paint();
    check(lit > shaded + 0.2, `Discarded fragment wrote shadow depth ${shaded} ${lit}`);
    blocker.albedoMap = texture([255, 255, 255, 255]);
    blocker.transparent = true;
    close(await paint(), lit);
    blocker.transparent = false;
    blocker.mesh = renderer.createMesh({ ...quad, vertexAlpha: new Float32Array(4).fill(0.2) });
    close(await paint(), lit);
    ground.pbr = renderer.createMaterial({ occlusionMap: texture([0, 0, 0, 255]) });
    close(await paint(), lit);
  } finally {
    await dispose();
  }
}

export async function checkSurfaceData(device: GPUDevice) {
  for (const motion of [false, true]) {
    const memory = new Memory();
    const renderer = new Renderer(device, "rgba16float", {
      motion,
      surfaceData: true,
      memory,
      shadowSize: 4,
    });
    const mesh = renderer.createMesh(quad);
    const pbr = renderer.createMaterial({ variant: 8 });
    const target = device.createTexture({
      size: [33, 33],
      format: "rgba16float",
      usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC,
    });
    const buffer = device.createBuffer({
      size: 32,
      usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST,
    });
    const frame: Frame = {
      camera: { viewProjection: projection(), position: [0, 0, -2] },
      width: 33,
      height: 33,
      environment: {
        sunColor: [0, 0, 0],
        ambient: [0.5, 0.5, 0.5],
        fogDensity: 0.09,
        fogColor: [0, 0, 0],
        exposure: 2,
      },
      batches: [
        { mesh, pbr, instances: [{ model: model(0, 0.5, 0.5), roughness: 0.36, metallic: 0 }] },
        {
          mesh,
          pbr: renderer.createMaterial({ opacity: 0.5, emission: [4, 0, 0] }),
          transparent: true,
          instances: [{ model: model(0, 0.25), roughness: 0.2, metallic: 1 }],
        },
      ],
    };
    try {
      for (const direct of [false, true]) {
        const encoder = device.createCommandEncoder();
        renderer.render(
          encoder,
          target.createView(),
          direct
            ? {
                ...frame,
                environment: {
                  ...frame.environment,
                  sunDirection: [0, 0, -1],
                  sunColor: [1, 1, 1],
                },
              }
            : frame,
        );
        const { indirect, normalRoughness, depth } = renderer.screenInputs();
        check(
          depth.sampleCount === 1 && indirect && normalRoughness,
          "Missing single-sampled surface outputs",
        );
        check(
          indirect.format === "rgba16float" && normalRoughness.format === "rgba8unorm",
          "Unexpected surface formats",
        );
        check(indirect.width === 33 && normalRoughness.height === 33, "Surface size mismatch");
        const copy = (texture: GPUTexture, offset: number, x = 16) =>
          encoder.copyTextureToBuffer({ texture, origin: [x, 16, 0] }, { buffer, offset }, [1, 1]);
        copy(target, 0);
        copy(indirect, 8);
        copy(normalRoughness, 16);
        copy(normalRoughness, 20, 0);
        copy(indirect, 24, 0);
        device.queue.submit([encoder.finish()]);
        await buffer.mapAsync(GPUMapMode.READ);
        const data = buffer.getMappedRange();
        const albedo = new Float16Array(data);
        const normal = new Uint8Array(data, 16, 4);
        check(albedo[4] > 0.55 && albedo[4] < 1, "Incorrect pre-exposed bounce");
        if (direct) check(albedo[0] > albedo[4] + 0.4, "Direct light was attenuated");
        else check(albedo[0] > 3, "Glass over opaque lost its emission");
        close(albedo[7], 0.04);
        close(normal[0] / 255, 1);
        close(normal[1] / 255, 1);
        close(normal[2] / 255, 0.36, 0.003);
        check(normal[3] === 255, "Missing normal");
        check(
          new Uint8Array(data, 20).every((n) => n === 0),
          "Sky occupied the surface attachments",
        );
        buffer.unmap();
      }
      let error = false;
      try {
        renderer.render(device.createCommandEncoder(), target.createView(), {
          ...frame,
          msaa: true,
        });
      } catch (e) {
        error = e instanceof RangeError;
      }
      check(error, "Expected a single sampling constraint");
    } finally {
      renderer.destroy();
      target.destroy();
      buffer.destroy();
      await device.queue.onSubmittedWorkDone();
      check(memory.status().count === 0, "Surface data leaked on disposal");
    }
  }
}

export async function materialSampler(device: GPUDevice) {
  const { renderer, batch, draw, dispose } = setup(
    device,
    "s.emission=s.albedo+vec3f(0.,0.,s.roughness);",
  );
  const image = device.createTexture({
    size: [2, 1],
    format: "rgba8unorm",
    usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
  });
  device.queue.writeTexture(
    { texture: image },
    new Uint8Array([255, 0, 32, 255, 0, 255, 64, 255]),
    {},
    [2, 1],
  );
  const map = image.createView();
  try {
    const mesh = renderer.createMesh({
      ...quad,
      vertices: quad.vertices.map((v, i) => (i % 12 === 6 ? 1.25 : v)),
    });
    const repeated = batch({
      sampler: device.createSampler({ addressModeU: "repeat" }),
      ormMap: map,
    });
    const clamped = batch({ ormMap: map });
    for (const group of [clamped, repeated]) {
      group.mesh = mesh;
      group.surface = "custom";
      group.albedoMap = map;
    }
    const a = await draw([repeated]);
    close(a[0], 1);
    close(a[1], 0);
    close(a[2], 32 / 255);
    const b = await draw([clamped]);
    close(b[0], 0);
    close(b[1], 1);
    close(b[2], 64 / 255 + 0.5);
  } finally {
    image.destroy();
    await dispose();
  }
}

export async function transparentGlass(device: GPUDevice) {
  const { renderer, draw, batch, texture, dispose } = setup(
    device,
    "s.emission=vec3f(0.,1.,0.);s.opacity=.5;",
  );
  try {
    const body = batch({ emission: [0, 0, 1] });
    const glass = batch({ emission: [1, 0, 0], opacity: 0.5 });
    glass.albedoMap = texture([255, 255, 255, 128]);
    glass.instances = [{ model: model(0, 0.35) }];
    glass.transparent = true;
    glass.occluder = true;
    const behind = batch({ emission: [0, 1, 0] });
    behind.instances = [{ model: model(0, 0.8) }];
    behind.transparent = true;
    const [r, g, b, a] = await draw([glass, body, behind], { shadows: true });
    close(r, 64 / 255);
    close(g, 0);
    close(b, 1 - 64 / 255);
    close(a, 1);
    check(!(await renderer.readStats()).occlusionLevels, "Glass used as an occluder");
    const other = {
      mesh: glass.mesh,
      instances: [{ model: model(0, 0.2) }],
      surface: "custom",
      transparent: true,
    } as const;
    const msaa = await draw([glass, other, body], { msaa: true });
    close(msaa[0], 32 / 255);
    close(msaa[1], 0.5);
    close(msaa[2], 0.5 - 32 / 255);
    const sky = await draw([other]);
    close(sky[1], 0.5);
    close(sky[3], 1);
  } finally {
    await dispose();
  }
}

export async function clearCoat(device: GPUDevice) {
  const { draw, batch, dispose } = setup(device);
  try {
    const base = batch({ emission: [1, 0, 0] });
    const polished = batch({ emission: [1, 0, 0], coat: 1, coatRoughness: 0.15 });
    const satin = batch({ emission: [1, 0, 0], coat: 1, coatRoughness: 0.7 });
    close((await draw([base]))[0], 1);
    close((await draw([polished]))[0], 0.96);
    const options = {
      environment: {
        sunDirection: [0, 0, -1],
        sunColor: [1, 1, 1],
        ambient: [0, 0, 0],
        fogDensity: 0,
      },
    } as const;
    const peak = (await draw([polished], options))[1];
    const blurred = (await draw([satin], options))[1];
    check(peak > blurred + 1, "Glossy top layer did not concentrate the solar reflection");
  } finally {
    await dispose();
  }
}

export async function checkCustomFootprint(device: GPUDevice) {
  const { draw, batch, dispose } = setup(device, "s.emission=vec3f(uvWidth,0.);");
  try {
    const item = batch({ alphaCutoff: 0.5 });
    item.surface = "custom";
    for (const maps of [true, false]) {
      if (!maps) delete item.pbr;
      const [u, v] = await draw([item]);
      close(u, 1 / 64, 0.0001);
      close(v, 1 / 64, 0.0001);
    }
  } finally {
    await dispose();
  }
}

export async function transparentOrder(device: GPUDevice) {
  const { renderer, draw, batch, mesh, dispose } = setup(
    device,
    "s.emission=s.albedo;s.opacity=.5;",
  );
  const blocker = batch({});
  blocker.occluder = true;
  blocker.instances = [{ model: model(0, 0.85) }];
  try {
    for (const count of [
      2048, 33, 63, 64, 65, 96, 97, 128, 129, 255, 256, 257, 511, 513, 8193, 16387, 1,
    ]) {
      const row: Batch = { mesh, transparent: true, surface: "custom", instances: [], revision: 0 };
      const layers = [];
      const expected = [0, 0, 0];
      for (let i = 0; i < count; i++) {
        const clip = i % 6 === 4 || (count > 4096 && i < count - 1000 && i % 47 !== 1);
        const tint: [number, number, number] = [0, 0, 0];
        tint[(i * 13 + Math.floor(i / 127)) % 3] = 1;
        layers.push({ model: model(clip ? 5 : 0, 0.64 - (i / count) * 0.24), tint });
        if (!clip) for (let j = 0; j < 3; j++) expected[j] = (expected[j] + tint[j]) * 0.5;
      }
      row.instances = layers;
      const drawn = layers.filter((l) => l.model[12] === 0).length;
      for (const useHierarchy of [true, false]) {
        row.transparent = useHierarchy ? "foreground" : true;
        const batches = useHierarchy ? [row, blocker] : [row];
        for (let n = 0; n < 3; n++) {
          const result = await draw(batches);
          const stats = await renderer.readStats();
          check(stats.occlusionLevels > 0 === useHierarchy, "Unexpected transparent culling pass");
          check(stats.visibleByBatch[0] === drawn, "Transparent compaction lost a visible surface");
          for (let j = 0; j < 3; j++) close(result[j], expected[j], 0.003);
        }
      }
    }
  } finally {
    await dispose();
  }
}
