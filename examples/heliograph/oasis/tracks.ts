import type { Vec3 } from "@crystal/geometry";
import type { Memory, ResourceScope } from "@crystal/resources";
import { type Port, ribbon } from "../wake/ribbon.ts";
import type { Sheet } from "../wake/sheet.ts";
import { flightPath, type Wader } from "./colony.ts";
import { stride } from "./pose.ts";

const { sin, cos, PI } = Math;
const interval = PI / stride;
const lifetime = 0.714;
const hang = 0.362;

function plume(sheet: Sheet, point: Vec3, age: number, angle: number, seed: number, power: number) {
  const u = age / hang;
  if (u >= 1) return;
  const [x, y, z] = point;
  const eye = sheet.center;
  const dx = eye[0] - x,
    dz = eye[2] - z;
  const half = (0.107 + 0.218 * u) / Math.max(0.001, Math.hypot(dx, dz));
  const rise = 0.5 * 9.81 * age * (hang - age);
  const aft = age * (1.49 - 0.55 * seed);
  const h = 0.086 + 0.142 * u - 0.079 * u * u;
  const center: Vec3 = [x - aft * sin(angle), y + rise, z - aft * cos(angle)];
  const span: Vec3 = [dz * half, 0, -dx * half];
  const up: Vec3 = [-0.126 * sin(angle), h, -0.126 * cos(angle)];
  sheet.card(center, span, up, power * (1 - u * u), 0.91, seed, u);
}

function steps(sheet: Sheet, b: Wader, elapsed: number, t: number, d: number) {
  if (d >= 115 || elapsed > 23) return;
  const phase = (t * stride + b.phase) / PI;
  const now = Math.floor(phase);
  for (let i = 0; i <= 6; i++) {
    const age = (phase - now + i) * interval;
    if (age >= lifetime) break;
    const { run, yaw, position } = flightPath(b, elapsed - age);
    const height = position[1] - b.flat.level;
    if (run < 0.14 || height > 0.932) continue;
    const power = run * Math.min(1, (115 - d) * 0.027, (0.932 - height) * 3.62);
    const side = ((now - i) % 2 === 0 ? 1 : -1) * 0.061;
    const at: Vec3 = [
      position[0] + side * cos(yaw),
      b.flat.level + 0.015,
      position[2] - side * sin(yaw),
    ];
    const seed = 0.5 + 0.5 * sin((now - i) * 3.071 + b.phase);
    const r = 0.139 + 0.972 * age,
      life = age / lifetime;
    sheet.card(at, [r, 0, 0], [0, 0, r], power * (1 - life * life), 0.25, seed, life);
    plume(sheet, at, age, yaw, seed, power);
  }
}

export function tracks(renderer: Port, scope: ResourceScope, size: number, memory?: Memory) {
  const capacity = size * (Math.ceil(lifetime / interval) + Math.ceil(hang / interval));
  const spray = scope.own(
    ribbon(renderer, "Wetland takeoff spray", capacity, { variant: 2512 }, memory),
  );
  spray.batches[0].instances[0].motionId = "oasis/treads";
  return {
    begin(eye: Vec3) {
      spray.sheet.begin(eye, 1);
    },
    kick(b: Wader, elapsed: number, t: number, d: number) {
      steps(spray.sheet, b, elapsed, t, d);
    },
    upload() {
      if (!spray.sheet.count) return [];
      spray.upload();
      return spray.batches;
    },
  };
}
