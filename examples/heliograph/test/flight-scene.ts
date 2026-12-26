import { camera, transform } from "@crystal/geometry";
import { openGPU, type Pixels } from "@crystal/gpu";
import type { Vec3 } from "@crystal/renderer";
import { Memory } from "@crystal/resources";
import type { SkyOptions } from "@crystal/sky";
import { createBasin } from "../basin.ts";

interface Shot {
  eye: Vec3;
  look: Vec3;
  fov?: number;
  time?: number;
  warmup?: number;
  hide?: boolean;
  vehicle?: Vec3;
  rotation?: Vec3;
  gear?: number;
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
  const basin = await createBasin(surface, memory);
  const init = await device.popErrorScope();
  if (init) throw Error(init.message);
  async function snap(shot: Shot) {
    const { eye, look, active = 0, time = 18, rotation = [0, Math.PI, -0.11], gear = 0 } = shot;
    if (shot.shadow !== undefined) basin.stage.cloudShadows?.configure({ strength: shot.shadow });
    const cam = camera({
      position: eye,
      target: look,
      aspect: width / height,
      fovY: shot.fov ?? 1.02,
      near: 0.29,
      far: 85000,
    });
    const position = shot.vehicle ?? [eye[0], eye[1] - 5, eye[2] - 17];
    const craft = {
      model: transform(position, rotation),
      position,
      throttle: 0.65,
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
      ...basin.inspect(),
      ram: memory.status(),
      ...(shot.photo && { image: image(pixels) }),
    };
  }
  async function close() {
    basin.destroy();
    await device.queue.onSubmittedWorkDone();
    memory.close();
    surface.destroy();
    return memory.status();
  }
  return { snap, close };
}
