import { type ParticlePool, ParticleRenderer } from "@crystal/effects";
import type { Engine, Frame, Memory, Optional, Reservation } from "@crystal/engine";
import { Fog } from "@crystal/fog";
import { camera, multiply, plane, transform } from "@crystal/geometry";
import { type Batch, Renderer } from "@crystal/renderer";
import { VirtualShadows } from "@crystal/shadows";
import { createTerrain } from "@crystal/streaming";
import { TemporalAA, TemporalUpscaler } from "@crystal/taa";
import { SceneView } from "@crystal/view";
import { clouds, moonlight, sunset, water } from "./atmosphere.ts";
import { climate } from "./climate.ts";
import { decor } from "./drift.ts";
import { festival } from "./festival.ts";
import { garden } from "./garden.ts";
import { landmarks } from "./landmarks.ts";
import { landing, lighting } from "./lighting.ts";
import { Model } from "./model.ts";
import { height, terrainColor } from "./mountains.ts";
import type { Input, Progress } from "./play.ts";
import { lakeTiles } from "./ripples.ts";

const flip = transform([0, 0, 0], [0, 0, 0], [1, -1, 1]);
const mirrorFormat = "rgba16float";
function mirror(device: GPUDevice, memory: Memory) {
  let image: Optional<GPUTexture>;
  let ticket: Optional<Reservation>;
  function destroy() {
    image?.destroy();
    ticket?.release(device.queue.onSubmittedWorkDone());
    image = undefined;
    ticket = undefined;
  }
  function target(w: number, h: number) {
    const width = Math.ceil(w * 0.66),
      height = Math.ceil(h * 0.66);
    if (!image || image.width !== width || image.height !== height) {
      destroy();
      ticket = memory.reserve("Lake reflection", { vram: width * height * 8 });
      image = device.createTexture({
        label: "Pagoda · mirror",
        format: mirrorFormat,
        size: [width, height],
        usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING,
      });
    }
    return { width, height, view: image.createView() };
  }
  return { target, destroy };
}
function upload(renderer: Renderer, memory: Memory) {
  const scene = new Model();
  landmarks(scene);
  garden(scene);
  const groups = scene.batches();
  const bytes = groups.reduce((n, g) => n + g.instances.length * 64, 0);
  const ticket = memory.reserve("Garden instance transforms", { ram: bytes });
  const count = groups.reduce((n, g) => n + g.instances.length, 0);
  const triangles = groups.reduce(
    (n, g) => n + (g.mesh.indices.length * g.instances.length) / 3,
    0,
  );
  const batches = scene.upload(renderer);
  const perInstance = groups.map((g) => g.mesh.indices.length / 3);
  return { batches, count, triangles, ticket, perInstance };
}
function moved(state: () => Progress) {
  let last: Optional<Pick<Progress, "night" | "strength" | "eye"> & { time: number }>;
  return (time: number) => {
    const { night, strength, eye } = state();
    const resetHistory =
      !!last &&
      (night !== last.night ||
        strength !== last.strength ||
        time < last.time ||
        time - last.time > 0.125 ||
        Math.hypot(eye[0] - last.eye[0], eye[1] - last.eye[1], eye[2] - last.eye[2]) > 2);
    last = { night, strength, eye, time };
    return resetHistory;
  };
}

function extensions(
  pipeline: SceneView,
  second: Renderer,
  reflections: ReturnType<typeof mirror>,
  lake: Batch,
  display: ReturnType<typeof festival>,
  sparks: ParticleRenderer,
  particles: ParticlePool,
) {
  pipeline.graph.use("Lake and fireflies", (passes) => [
    {
      name: "Reflection",
      writes: ["mirror"],
      run: ({ encoder, scene }) => {
        const { position, viewProjection } = scene.camera;
        const camera = {
          position: [position[0], -position[1], position[2]] as const,
          viewProjection: multiply(viewProjection, flip),
        };
        const { width, height, view } = reflections.target(scene.width, scene.height);
        second.render(encoder, view, {
          camera,
          width,
          height,
          environment: scene.environment ?? {},
          batches: scene.batches.filter((batch) => batch !== lake),
          time: scene.time ?? 0,
          clipPlane: [0, 1, 0, 0],
          msaa: false,
          overlay: display.reflection,
          shadows: false,
        });
        lake.albedoMap = view;
      },
    },
    ...passes.map((pass) =>
      pass.name === "Forward" ? { ...pass, reads: [...(pass.reads ?? []), "mirror"] } : pass,
    ),
    {
      name: "Fireflies",
      reads: ["screen"],
      sideEffect: true,
      run: ({ encoder, target, output }) =>
        sparks.render(
          encoder,
          target,
          particles,
          output.camera.viewProjection,
          output.width,
          output.height,
        ),
    },
  ]);
}

function configure(view: SceneView, options: URLSearchParams) {
  const fog = options.get("fog");
  const scale = options.get("tsr");
  view.graph.select({
    ...(fog && ["off", "height", "volume"].includes(fog) ? { fog } : {}),
    ...(options.get("exposure") === "auto" ? { exposure: "auto" } : {}),
    ...(options.get("bloom") === "0" ? { bloom: "off" } : {}),
    ...(scale && ["quality", "balanced", "performance", "native"].includes(scale)
      ? { resolution: scale }
      : {}),
  });
}
export function scenery(
  engine: Engine<Input>,
  state: () => Progress,
  particles: ParticlePool,
  options: URLSearchParams,
) {
  const { device, format } = engine.surface;
  const memory = engine.resources;
  const tsr = ["1", "quality", "balanced", "performance", "native"].includes(
    options.get("tsr") ?? "",
  )
    ? new TemporalUpscaler(device, { memory })
    : undefined;
  const taa = !tsr && options.get("taa") === "1" ? new TemporalAA(device, { memory }) : undefined;
  const temporal = tsr ?? taa;
  const weather = climate(engine);
  const changed = moved(state);
  const tiles = lakeTiles(device, memory);
  const lamps = lighting();
  const shadow = new VirtualShadows({ pageSize: 192, maxLevel: 4, capacity: 96, maxWrites: 5 });
  const pipeline = new SceneView(device, format, {
    memory,
    occlusion: true,
    ...(temporal ? { temporal } : {}),
    exposure: { min: 0.67, max: 1.65, gray: 0.135 },
    fog: new Fog(device, { memory }),
    shadow,
    material: tiles.binding,
    lights: lamps.lights,
    skyWGSL: clouds,
    surfaceWGSL: water,
  });
  const { renderer, post, graph } = pipeline;
  configure(pipeline, options);
  const sparks = new ParticleRenderer(device, format, 2048, memory);
  const second = new Renderer(device, mirrorFormat, { memory, shadowSize: 1, skyWGSL: clouds });
  const reflections = mirror(device, memory);
  const world = upload(renderer, memory);
  const movement = decor(renderer);
  const terrain = createTerrain(renderer, {
    memory,
    center: [0, 0],
    size: 218,
    height,
    color: terrainColor,
    segments: 28,
    skirt: 3.4,
    maxDepth: 3,
    rootError: 7,
    maxBytes: 4 * 1024 ** 2,
    maxLoads: 6,
    surface: "stone",
  });
  const porch = landing(renderer, device, memory);
  const lake: Batch = {
    mesh: renderer.createMesh(plane(90, 81)),
    instances: [{ model: transform() }],
    surface: "custom",
    castShadow: false,
    revision: 0,
  };
  const display = festival(device, memory, !!temporal);
  extensions(pipeline, second, reflections, lake, display, sparks, particles);
  const viewFor = (width: number, height: number) => {
    const aspect = width / height;
    const fovY = Math.max(0.699, Math.min(1.15, 0.928 / aspect));
    const eye = camera({
      position: state().eye,
      target: state().look,
      aspect,
      fovY,
      near: 0.081,
      far: 201,
    });
    return { eye, stream: { position: eye.position, height, fovY, errorPixels: 9 } };
  };
  const stats = async () => {
    const {
      instances,
      batches,
      visible,
      uploadedBytes,
      occluded,
      occludedByBatch,
      occlusionLevels,
    } = await renderer.readStats();
    const occludedTriangles = world.perInstance.reduce(
      (sum, n, i) => sum + n * occludedByBatch[i],
      0,
    );
    return {
      count: world.count,
      triangles: world.triangles,
      instances,
      batches,
      visible,
      frustumCulled: instances - visible - occluded,
      occluded,
      occludedTriangles,
      occlusionLevels,
      uploadedBytes,
      taa: taa ? { enabled: true, ...taa.inspect() } : { enabled: false },
      tsr: tsr ? { enabled: true, ...tsr.inspect() } : { enabled: false },
      fog: pipeline.fog?.inspect(),
      graph: graph.inspect(),
      post: post.inspect(),
      particles: particles.inspect(),
      fireworks: display.stats(),
      lights: await lamps.lights.readStats(),
    };
  };
  const pages = () => {
    const { resident, residentBytes, pending, budgetLimited, released } = terrain.stats();
    return {
      shadow: shadow.stats(),
      tiles: tiles.stats(),
      terrain: { resident, residentBytes, pending, budgetLimited, released },
    };
  };
  const refresh = () => {
    shadow.invalidate();
    tiles.invalidate();
    terrain.retry();
    pipeline.reset();
    return { scheduled: true };
  };
  async function warmup(width: number, height: number) {
    await terrain.settle(viewFor(width, height).stream);
  }
  function draw(frame: Frame) {
    const { eye, stream } = viewFor(frame.width, frame.height);
    lamps.update(state(), world.batches);
    display.update(state(), frame.width / frame.height, stream.fovY);
    const batches = [
      ...world.batches,
      porch.batch,
      ...movement(frame.time),
      ...terrain.update(stream),
    ];
    tiles.update();
    const view = {
      ...weather.sample(state()),
      resetHistory: changed(frame.time),
      occlusion: state().occlusion,
      overlay: display.main,
      width: frame.width,
      height: frame.height,
      camera: eye,
      environment: state().night ? moonlight : sunset,
      batches: [...batches, lake],
      time: frame.time,
    };
    pipeline.render(frame.encoder, frame.view, view);
    const read = tiles.capture(frame.encoder);
    frame.afterSubmit(() => {
      void read().catch(console.error);
    });
  }
  function dispose() {
    world.ticket.release();
    porch.destroy();
    tiles.destroy();
    display.destroy();
    sparks.destroy();
    terrain.destroy();
    weather.dispose();
    pipeline.destroy();
    reflections.destroy();
    second.destroy();
  }
  return { draw, dispose, stats, warmup, pages, refresh, viewFor, pipeline, zones: weather.zones };
}
