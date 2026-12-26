import { type Firework, FireworkRenderer } from "@crystal/effects";
import type { Memory, Optional } from "@crystal/engine";
import { lookAt, type Vec3 } from "@crystal/geometry";
import type { Frame } from "@crystal/renderer";
import { home, type Progress } from "./play.ts";

const gold = [1, 0.258, 0.013] as const;
const rose = [1, 0.011, 0.053] as const;
const jade = [0.006, 0.716, 0.435] as const;
const lilac = [0.31, 0.081, 1] as const;
const view = lookAt(home.eye, home.look);
export const period = 7.2;
type Cue = readonly [number, Vec3, number, Vec3, Vec3];
// Each framing sets a center and radius in the overview before moving the eye.
export const cues: Cue[] = [
  [1.61, gold, 0.87, [0.554, 0.139, 0.127], [0.53, 0.206, 0.113]],
  [1.96, rose, 0.31, [0.249, 0.148, 0.086], [0.212, 0.153, 0.071]],
  [2.065, jade, 0.18, [0.642, 0.273, 0.078], [0.787, 0.278, 0.059]],
  [2.76, rose, 0.73, [0.473, 0.116, 0.072], [0.372, 0.272, 0.058]],
  [3.44, gold, 0.35, [0.643, 0.107, 0.082], [0.711, 0.119, 0.076]],
  [4.36, lilac, 0.17, [0.554, 0.167, 0.109], [0.483, 0.238, 0.118]],
  [4.72, gold, 0.55, [0.201, 0.125, 0.073], [0.213, 0.119, 0.066]],
  [5.13, rose, 0.43, [0.686, 0.211, 0.076], [0.785, 0.278, 0.065]],
  [5.96, gold, 1, [0.512, 0.125, 0.118], [0.509, 0.178, 0.129]],
  [6.4, jade, 0.32, [0.176, 0.133, 0.083], [0.168, 0.217, 0.066]],
  [7.26, rose, 0.56, [0.644, 0.156, 0.102], [0.712, 0.195, 0.098]],
  [7.67, gold, 0.31, [0.451, 0.106, 0.073], [0.325, 0.261, 0.078]],
];

function placement(wide: Vec3, phone: Vec3, aspect: number, fovY: number, distance: number) {
  const factor = Math.min(1, Math.max(0, (aspect - 0.53) / 0.77));
  const coord = (index: number) => phone[index] + (wide[index] - phone[index]) * factor;
  const span = 2 * Math.tan(fovY / 2) * distance;
  const dx = (coord(0) - 0.5) * aspect * span;
  const dy = (0.5 - coord(1)) * span;
  const axis = (i: number) =>
    home.eye[i] + dx * view[4 * i] + dy * view[4 * i + 1] - distance * view[4 * i + 2];
  const origin: Vec3 = [axis(0), axis(1), axis(2)];
  return { origin, radius: coord(2) * span * Math.min(1, aspect / 0.44) };
}

export function display(time: number, aspect: number, fovY: number) {
  const shells: Firework[] = [];
  for (const [i, [at, color, willow, wide, phone]] of cues.entries()) {
    const cycle = Math.floor((time - at + 0.86) / period);
    const age = time - at - cycle * period;
    if (cycle < 0 || age < -0.86 || age > 2.46) continue;
    const seed = i * 13 + (cycle % 43);
    shells.push({
      ...placement(wide, phone, aspect, fovY, 96 + (i % 3) * 2),
      age,
      color,
      seed,
      willow,
    });
  }
  return shells;
}

export function festival(device: GPUDevice, memory: Memory, motion: boolean) {
  let main: Optional<FireworkRenderer>, mirror: Optional<FireworkRenderer>;
  let shells: Firework[] = [];
  function destroy() {
    main?.destroy();
    mirror?.destroy();
    main = mirror = undefined;
    shells = [];
  }
  function update(state: Progress, aspect: number, fovY: number) {
    if (!state.won || !state.night) {
      if (main) destroy();
      return;
    }
    shells = display(state.festival, aspect, fovY);
    if (main || !shells.length) return;
    try {
      main = new FireworkRenderer(device, "rgba16float", { memory, motion, msaa: !motion });
      mirror = new FireworkRenderer(device, "rgba16float", { memory, sparkScale: 1.62 });
    } catch (error) {
      destroy();
      throw error;
    }
  }
  function draw(renderer: Optional<FireworkRenderer>, pass: GPURenderPassEncoder, frame: Frame) {
    renderer?.draw(pass, frame.camera.viewProjection, frame.width, frame.height, shells);
  }
  return {
    update,
    destroy,
    reflection: (pass: GPURenderPassEncoder, frame: Frame) => draw(mirror, pass, frame),
    main: (pass: GPURenderPassEncoder, frame: Frame) => draw(main, pass, frame),
    stats: () => ({ active: shells.length, bytes: main ? FireworkRenderer.bytes * 2 : 0 }),
  };
}
