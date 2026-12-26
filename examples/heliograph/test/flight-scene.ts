import { Game } from "@crystal/core";
import { camera, type Quat, transform } from "@crystal/geometry";
import { openGPU, type Pixels } from "@crystal/gpu";
import type { Vec3 } from "@crystal/renderer";
import { Memory } from "@crystal/resources";
import type { SkyOptions } from "@crystal/sky";
import { createBasin } from "../basin.ts";
import { cycle } from "../weather/cycle.ts";

interface Shot {
  eye: Vec3;
  look: Vec3;
  fov?: number;
  time?: number;
  hour?: number;
  warmup?: number;
  hide?: boolean;
  vehicle?: Vec3;
  velocity?: Vec3;
  rotation?: Vec3 | Quat;
  up?: Vec3;
  gear?: number;
  throttle?: number;
  active?: number;
  transit?: number;
  sky?: SkyOptions;
  shadow?: number;
  photo?: boolean;
}

function digest({ data }: Pixels) {
  let a = 255,
    b = 0,
    sum = 0;
  for (let j = 0; j < data.length; j += 439 * 4) {
    for (let i = 0; i < 3; i++) {
      const c = data[j + i];
      a = Math.min(a, c);
      b = Math.max(b, c);
      sum = (Math.imul(sum, 31) + c) >>> 0;
    }
  }
  return { contrast: b - a, digest: sum };
}
function image({ data, width, height }: Pixels) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw Error("Cannot encode a frame");
  ctx.putImageData(new ImageData(new Uint8ClampedArray(data), width, height), 0, 0);
  return canvas.toDataURL("image/png").split(",")[1];
}

export async function start() {
  const width = 2560,
    height = 1440;
  const surface = await openGPU(new OffscreenCanvas(width, height));
  const { device } = surface;
  const memory = new Memory({ vram: 1700 * 1024 ** 2 });
  device.pushErrorScope("validation");
  const game = new Game();
  const basin = await createBasin(surface, memory, { world: game.world });
  game.use(basin.partition);
  const init = await device.popErrorScope();
  if (init) throw Error(init.message);
  async function snap(shot: Shot) {
    const { eye, look, active = 0, time = 18, rotation = [0, Math.PI, -0.11], gear = 0 } = shot;
    game.world.singleton(cycle).hour = shot.hour ?? 17;
    basin.follow(eye);
    await game.step(6);
    if (shot.shadow !== undefined) basin.stage.cloudShadows?.configure({ strength: shot.shadow });
    const cam = camera({
      position: eye,
      target: look,
      aspect: width / height,
      ...(shot.up && { up: shot.up }),
      fovY: shot.fov ?? 1.02,
      near: 0.29,
      far: 85000,
    });
    const position = shot.vehicle ?? [eye[0], eye[1] - 5, eye[2] - 17];
    const craft = {
      model: transform(position, rotation),
      velocity: shot.velocity ?? ([0, 0, 0] as Vec3),
      position,
      throttle: shot.throttle ?? 0.65,
      hover: gear,
      boost: 0.3,
      bank: rotation[2],
      pitch: rotation[0],
      gear,
      scan: active,
    };
    const shotData = {
      camera: cam,
      active,
      time,
      ...(!shot.hide && { craft }),
      ...(shot.sky && { sky: shot.sky }),
      ...(shot.transit !== undefined && { transit: shot.transit }),
    };
    device.pushErrorScope("validation");
    for (let i = 0; i < (shot.warmup ?? 8); i++) {
      surface.frame((frame) => basin.render(frame, { ...shotData, resetHistory: i === 0 }));
      await basin.settle();
    }
    const pixels = await surface.capture((frame) => basin.render(frame, shotData));
    await basin.settle();
    const failure = await device.popErrorScope();
    if (failure) throw Error(failure.message);
    const issues = surface.inspect().issues;
    if (issues.length) throw Error(JSON.stringify(issues));
    return {
      width,
      height,
      ...digest(pixels),
      atmosphere: basin.stage.sky.inspect(),
      ...basin.inspect(),
      ram: memory.status(),
      ...(shot.photo && { image: image(pixels) }),
    };
  }
  async function cross(x = 7008, z = 7352, frames = 144, speed = 310) {
    device.pushErrorScope("validation");
    let minActive = 1024,
      failed = 0;
    const changes = new Set<string>(),
      sectors = new Set<number>();
    const elapsed: number[] = [];
    const at = (z: number): Vec3 => [x, Math.max(0, basin.heightAt(x, z)) + 8, z];
    basin.follow(at(z));
    await game.step(6);
    const initialSky = basin.stage.sky.inspect().updates;
    const begin = performance.now();
    for (let i = 0; i < frames; i++) {
      const position = at(z - (i * speed) / 60);
      const start = performance.now();
      basin.follow(position);
      await game.step();
      surface.frame((frame) =>
        basin.render(frame, {
          camera: camera({
            position,
            target: at(position[2] - 90),
            aspect: width / height,
            fovY: 1.03,
            near: 0.29,
            far: 85000,
          }),
          time: 12 + i / 60,
          active: 0,
          resetHistory: i === 0,
        }),
      );
      elapsed.push(performance.now() - start);
      if ((i + 1) % 3 === 0) await device.queue.onSubmittedWorkDone();
      const { partition, stones } = basin.inspect();
      minActive = Math.min(minActive, partition.active);
      sectors.add(Math.floor(position[2] / 1024));
      changes.add(stones.join(","));
      failed += partition.blocked + partition.failed;
    }
    const wall = performance.now() - begin;
    await basin.settle();
    const error = await device.popErrorScope();
    if (error) throw Error(error.message);
    const issues = surface.inspect().issues;
    if (issues.length) throw Error(JSON.stringify(issues));
    elapsed.sort((a, b) => a - b);
    const { shadows, relief, scans } = basin.inspect();
    failed +=
      shadows.feedbackErrors + relief.failed + scans.reduce((a, s) => a + s.feedback.errors, 0);
    const ram = memory.status();
    return {
      frames,
      minActive,
      crossings: sectors.size,
      skyChanges: basin.stage.sky.inspect().updates - initialSky,
      viewChanges: changes.size,
      failed,
      denied: ram.denied,
      wall,
      vram: ram.vram.peak,
      ram: ram.ram.peak,
      p50: elapsed[frames >> 1],
      p95: elapsed[Math.floor(frames * 0.95)],
    };
  }
  async function close() {
    await game.dispose();
    basin.destroy();
    await device.queue.onSubmittedWorkDone();
    memory.close();
    surface.destroy();
    return memory.status();
  }
  return { snap, cross, close };
}
