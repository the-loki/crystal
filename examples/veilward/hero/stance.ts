import type { Vec3 } from "@crystal/geometry";
import type { Motion } from "./pose.ts";

export function phase(t: number, start: number, end: number) {
  const k = Math.min(1, Math.max(0, (t - start) / (end - start)));
  return k * k * (3 - 2 * k);
}

function blend(a: Vec3, b: Vec3, t: number): Vec3 {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}
function torso(m: Motion, k: number, center: Vec3, spine: Vec3, head: Vec3) {
  const [x, y, z] = blend([m.sway, m.height, m.offset], center, k);
  m.height = y;
  m.sway = x;
  m.offset = z;
  m.spine = blend(m.spine, spine, k);
  m.head = blend(m.head, head, k);
}
function sword(m: Motion, k: number, arm: Vec3, bend: number, blade: Vec3) {
  m.rightArm = blend(m.rightArm, arm, k);
  m.rightBend += (bend - m.rightBend) * k;
  m.blade = blend(m.blade, blade, k);
}
function brace(m: Motion, k: number, arm: Vec3, bend: number) {
  m.leftArm = blend(m.leftArm, arm, k);
  m.leftBend += (bend - m.leftBend) * k;
}

export function guard(m: Motion, t: number, k = 1) {
  const breath = 1 - Math.cos(Math.PI * 2 * t);
  const lift = 0.019 * breath;
  m.left.x = 0.233;
  m.left.z = 0.238;
  m.left.toe = 0.12;
  m.right.x = -0.224;
  m.right.z = -0.183;
  m.right.toe = -0.48;
  torso(
    m,
    k,
    [-0.013, 0.855 - lift * 0.46, 0.025],
    [0.133 + lift * 0.22, 0.176, -0.048],
    [-0.122, -0.184, 0.026],
  );
  sword(m, k, [-0.266 - lift, -0.022, -0.614], -1.69, [0.812 + lift, 1.373 - lift * 0.67, 0.166]);
  brace(m, k, [-1.156, -0.668, 1.176], -2.032);
}

export function parry(m: Motion, t: number) {
  guard(m, 0);
  if (t === 0 || t === 1) return;
  const block = phase(t, 0, 0.188);
  torso(m, block, [-0.106, 0.77, 0.019], [0.211, -0.492, 0.07], [-0.193, 0.417, -0.025]);
  sword(m, block, [-1.375, -0.282, -0.972], -1.74, [1.053, -1.223, 0.776]);
  brace(m, block, [0.311, 0.057, 0.763], -2.029);
  const counter = phase(t, 0.188, 14 / 34);
  torso(m, counter, [0.024, 0.761, 0.151], [0.342, 0.448, -0.111], [-0.223, -0.416, 0.064]);
  sword(m, counter, [-1.137, -0.514, -0.593], -0.934, [0.023, -0.009, 0.929]);
  brace(m, counter, [1.11, -0.236, 1.166], -1.21);
  const pull = phase(t, 0.482, 0.672);
  torso(m, pull, [-0.035, 0.806, 0.056], [0.194, 0.277, -0.03], [-0.165, -0.263, 0.044]);
  sword(m, pull, [-0.874, -0.297, -0.599], -1.597, [0.11, 0.563, 1.137]);
  brace(m, pull, [0.016, -0.202, 0.718], -1.45);
  guard(m, 0, phase(t, 0.672, 1));
}

export function heal(m: Motion, t: number) {
  if (t === 0 || t === 1) return;
  const hold = 1 - phase(t, 0.687, 1);
  const prayer = phase(t, 0, 0.307) * hold;
  torso(m, prayer, [0.057, 0.772, -0.039], [0.298, -0.306, 0.113], [0.141, 0.078, -0.063]);
  sword(m, prayer, [0.462, 0.18, -0.518], -0.651, [-0.313, -1.884, 0.718]);
  brace(m, prayer, [-0.782, -0.448, 1.175], -2.148);
  const pulse = phase(t, 0.307, 0.58) * hold;
  torso(m, pulse, [0.014, 0.925, 0.008], [0.081, -0.064, 0.033], [-0.366, 0.08, -0.071]);
  sword(m, pulse, [0.616, 0.505, -0.606], -1.334, [-0.346, -1.661, 0.418]);
  brace(m, pulse, [-1.049, -0.593, 1.073], -2.033);
}

export function catchBlade(m: Motion, weight: number) {
  const raise = phase(weight, 0, 0.734) * (1 - phase(weight, 0.734, 1));
  m.rightArm = [m.rightArm[0] - 0.524 * raise, m.rightArm[1], m.rightArm[2]];
  m.blade = [m.blade[0] + 0.537 * raise, m.blade[1], m.blade[2]];
  m.height -= 0.051 * raise;
}

function airborne(m: Motion, t: number) {
  const launch = 0.141,
    land = 0.646;
  if (t <= launch || t >= land) return;
  const v = (t - launch) / (land - launch);
  const rise = 4 * v * (1 - v);
  const tuck = rise * rise;
  // Accelerate briefly, rotate at constant speed, brake before contact.
  const ramp = 0.124;
  const distance = Math.min(v, 1 - v);
  const sweep = distance < ramp ? (distance * distance) / (2 * ramp) : distance - 0.5 * ramp;
  const turn = sweep / (1 - ramp);
  m.turn = -2 * Math.PI * (v <= 0.5 ? turn : 1 - turn);
  m.left.x += 0.074 * tuck;
  m.left.y = 0.287 * rise + 0.239 * tuck;
  m.left.z += 0.208 * tuck;
  m.left.pitch = 0.202 * tuck;
  m.right.x -= 0.092 * tuck;
  m.right.y = 0.287 * rise + 0.087 * tuck;
  m.right.z -= 0.242 * tuck;
  m.right.pitch = 0.611 * tuck;
}

export function burst(m: Motion, t: number) {
  if (t === 0 || t === 1) return;
  const recovery = 1 - phase(t, 0.777, 1);
  const coil = phase(t, 0, 0.164) * recovery;
  torso(m, coil, [-0.109, 0.702, -0.066], [0.285, -0.722, -0.094], [-0.147, 0.521, 0.034]);
  sword(m, coil, [-0.73, 0.552, -0.949], -1.965, [0.298, -2.467, 0.658]);
  brace(m, coil, [0.669, 0.339, 0.974], -2.101);
  airborne(m, t);
  const uncoil = phase(t, 0.164, 0.411) * recovery;
  torso(m, uncoil, [-0.011, 1.123, 0.06], [0.187, 0.293, -0.17], [-0.136, -0.493, -0.11]);
  sword(m, uncoil, [0.336, 0.26, -0.872], -0.071, [0.192, -1.321, 1.416]);
  brace(m, uncoil, [0.701, -0.694, 1.596], -1.24);
  m.blade = [
    m.blade[0] - 0.388 * phase(t, 0.331, 0.613) * recovery,
    m.blade[1] - 0.197 * phase(t, 0.352, 0.556) * recovery,
    m.blade[2],
  ];
  const land = phase(t, 0.554, 0.746) * recovery;
  torso(m, land, [-0.079, 0.626, 0.144], [0.543, -0.499, -0.145], [-0.324, 0.278, 0.079]);
  sword(m, land, [0.193, -0.868, -0.827], -0.464, [-0.161, -2.22, 1.023]);
  brace(m, land, [-0.692, 0.237, 1.21], -0.532);
}

export function fall(m: Motion, t: number) {
  const sink = phase(t, 0.137, 0.787);
  const braceHit = phase(t, 0, 0.16) * (1 - phase(t, 0.16, 0.442));
  const rest = phase(t, 0.68, 0.972);
  const bounce = Math.sin(Math.PI * phase(t, 0.787, 0.958));
  torso(m, braceHit, [-0.025, 0.879, -0.04], [-0.347, -0.274, 0.18], [-0.247, 0.32, 0.13]);
  torso(
    m,
    sink,
    [-0.021, 0.198 + 0.057 * bounce, -0.664],
    [-1.493 - 0.026 * rest, 0.06 - 0.21 * sink, 0.07],
    [0.048 + 0.16 * rest, 0.38 + 0.14 * rest, 0.21],
  );
  m.belt = phase(t, 0.044, 0.586);
  m.left.pitch = -1.27 * sink;
  m.right.pitch = -1.064 * sink;
  m.left.z -= 0.02 * sink;
  m.right.z += 0.127 * sink;
  m.left.y += 0.031 * phase(t, 0.137, 0.448) - 0.016 * rest;
  m.right.y += 0.031 * phase(t, 0.137, 0.45) - 0.014 * rest;
  brace(m, sink, [0.35, -0.71, 0.43], -1.872);
  sword(m, sink, [0.182, -0.212, -1.48], -0.153, [-0.064, -1.43, 0.076]);
}
