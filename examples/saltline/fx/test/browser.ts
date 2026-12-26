import { Game } from "@crystal/core";
import { camera, transform, transformPoint, type Vec3 } from "@crystal/geometry";
import { openGPU, type Pixels } from "@crystal/gpu";
import { createPhysics, interpolatePose, physicsSystem, vehicleState } from "@crystal/physics";
import { Renderer } from "@crystal/renderer";
import { Memory, ResourceScope } from "@crystal/resources";
import { mount, SetBuilder } from "../../build.ts";
import { carSurfaceWGSL, createCar } from "../../car/index.ts";
import { circuitGeometry, circuitSurfaceWGSL } from "../../circuit.ts";
import { coast, driving, gates, type RaceInput, racer, startGrid } from "../../race.ts";
import { createSpeedFx, speedSurfaceWGSL } from "../index.ts";

type Save = (name: string, data: string) => Promise<void>;
async function save(name: string, { width, height, data }: Pixels, cb: Save) {
  const canvas = new OffscreenCanvas(width, height);
  const context = canvas.getContext("2d");
  if (!context) throw Error("No image canvas");
  context.putImageData(new ImageData(new Uint8ClampedArray(data), width, height), 0, 0);
  const bytes = new Uint8Array(await (await canvas.convertToBlob()).arrayBuffer());
  let binary = "";
  for (let i = 0; i < bytes.length; i += 16384)
    binary += String.fromCharCode(...bytes.subarray(i, i + 16384));
  await cb(name, btoa(binary));
}

function compare(name: string, before: Pixels, after: Pixels) {
  let changed = 0;
  for (let i = 0; i < after.data.length; i += 4) {
    for (let j = 0; j < 3; j++) {
      if (Math.abs(before.data[i + j] - after.data[i + j]) > 19) {
        changed++;
        break;
      }
    }
  }
  // The hollow arc and cut-out gate shards leave the driving line visible.
  const coverage = name === "charge" ? 0.042 : 0.4;
  if (changed < 420 || changed > after.width * after.height * coverage)
    throw Error(`${name} changed ${changed} pixels`);
  console.log(name, changed, "pixels changed");
}

function track(kit: SetBuilder) {
  for (const { variant, mesh } of circuitGeometry()) {
    const tint: Vec3 = variant === 1 ? [0.027, 0.034, 0.035] : [1, 1, 1];
    kit.add(
      mesh,
      { surface: "custom", pbr: kit.material({ variant }) },
      { tint, model: transform() },
    );
  }
}

const width = 2560,
  height = 1440;
export async function run(output: Save) {
  const gpu = await openGPU(new OffscreenCanvas(width, height));
  const { device, format } = gpu;
  const memory = new Memory(),
    scope = new ResourceScope();
  const game = new Game<RaceInput>();
  try {
    const { world } = game;
    const grid = startGrid(world);
    const solver = await createPhysics(grid.physics);
    game.use(physicsSystem(solver)).use(driving);
    const renderer = scope.own(
      new Renderer(device, format, {
        memory,
        shadowSize: 2048,
        surfaceWGSL: [speedSurfaceWGSL, carSurfaceWGSL, circuitSurfaceWGSL].join("\n"),
      }),
    );
    const kit = scope.own(new SetBuilder(renderer));
    track(kit);
    const car = scope.own(createCar(renderer));
    const before = memory.usage();
    const fx = createSpeedFx(renderer, memory);
    game.use(fx);
    const usage = memory.usage();
    console.log(
      "GPU",
      device.adapterInfo.vendor,
      "RAM",
      usage.ram.used - before.ram.used,
      "VRAM",
      usage.vram.used - before.vram.used,
    );
    const player = grid.cars[0];
    const read = () => world.require(player, racer);
    async function shot(
      name: string,
      position: Vec3 = [0, 2.41, -6.91],
      aim: Vec3 = [0, 1.04, 3.48],
    ) {
      const r = read(),
        base = mount(r.distance, r.lane, 0);
      const eye = transformPoint(base, position);
      const target = transformPoint(base, aim);
      const cam = camera({
        position: eye,
        target,
        aspect: width / height,
        fovY: 0.827,
        near: 0.113,
        far: 1300,
      });
      const p = interpolatePose(world, player, 0.68);
      car.update(
        transform(p.position, p.rotation),
        world.require(player, vehicleState).wheels,
        r.brake,
        r.boost,
      );
      const time = game.tick / game.hz;
      fx.update(eye, time, 0.68);
      const capture = (enabled: boolean) =>
        gpu.capture(({ encoder, view }) => {
          const batches = [...kit.batches, ...car.batches, ...(enabled ? fx.batches : [])];
          renderer.render(encoder, view, {
            camera: cam,
            batches,
            width,
            height,
            time,
            environment: {
              shadowCenter: target,
              shadowRadius: 22,
              shadowBias: 0.00018,
              sunDirection: [-0.72, 0.64, -0.41],
            },
          });
        });
      const reference = await capture(false);
      const picture = await capture(true);
      compare(name, reference, picture);
      if (fx.stats.dropped) throw Error("Effect pool exhausted");
      console.log(name, JSON.stringify(fx.stats));
      await save(name, picture, output);
    }
    const drive = { ...coast, gas: 1 };
    game.send(drive);
    await game.step(387);
    game.send({ ...drive, boost: true });
    await game.step(22);
    await shot("boost", [-3.47, 1.65, -5.96], [0, 0.617, -1.74]);
    game.send({ type: "restart" });
    game.send(drive);
    await game.step(510);
    game.send({ ...coast, handbrake: true, gas: 0.32, left: 0.27 });
    await game.step(18);
    await shot("skid", [-4.2, 1.571, -6.83], [0, 0.67, -1.64]);
    game.send({ type: "restart" });
    game.send(drive);
    await game.step(343);
    game.send({ type: "assist" });
    game.send({ ...drive, left: 1 });
    for (let n = 0; n < 190 && !fx.stats.sparks; n++) await game.step();
    await game.step(7);
    await shot("strike");
    game.send({ type: "restart" });
    game.send({ type: "assist" });
    game.send({ ...drive, boost: true });
    let prev = 0,
      gateTick = 0;
    for (let n = 0; n < 60 * 55; n++) {
      await game.step();
      const r = read();
      if (!gateTick && r.gates) gateTick = game.tick;
      if (gateTick && game.tick === gateTick + 6) await shot("charge");
      if (r.done) break;
      const next = gates[r.lastGate + 1];
      if (!next || r.distance < 65) continue;
      const left = Math.abs(next[1] - r.goal) > 0.08 ? Math.sign(next[1] - r.goal) : 0;
      if (left !== prev) {
        game.send({ ...drive, boost: true, left });
        prev = left;
      }
    }
    if (!gateTick || read().gates !== gates.length || !read().done) throw Error("Invalid drive");
    await game.step(53);
    await shot("finish");
    game.send({ type: "restart" });
    await game.step();
    if (fx.update([0, 0, 0], 0).length) throw Error("Restart retained effects");
    if (gpu.inspect().issues.length) throw Error(JSON.stringify(gpu.inspect().issues));
  } finally {
    await game.dispose();
    scope.destroy();
    await device.queue.onSubmittedWorkDone();
    gpu.destroy();
  }
  if (memory.status().count) throw Error("Leaked resources");
  console.log("PASS speed effects");
}
