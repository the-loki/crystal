import { randomStream } from "@crystal/engine";
import { type MeshPart, merge, surface, transform } from "@crystal/geometry";
import type { Batch, Instance, Renderer } from "@crystal/renderer";
import { brick, type MeshData, tau, type Vec3, zero } from "./model.ts";
import { mapleColors } from "./trees.ts";

function leafShape(): MeshData {
  const points = [
    [0, -0.48],
    [-0.72, -0.69],
    [-0.381, -0.31],
    [-1, -0.03],
    [-0.73, 0.068],
    [-0.329, 0.101],
    [-0.739, 0.81],
    [-0.214, 0.456],
    [0, 1.21],
    [0.214, 0.456],
    [0.739, 0.81],
    [0.329, 0.101],
    [0.73, 0.068],
    [1, -0.03],
    [0.381, -0.31],
    [0.72, -0.69],
  ];
  const vertices = [0, 0.08, 0, 0, 1, 0, 0.5, 0.5, 1.042, 1.139, 0.843, 0.89];
  const indices: number[] = [];
  for (let i = 0; i < points.length; i++) {
    const [x, z] = points[i],
      y = 0.174 * Math.abs(x) - 0.149 * z + 0.055 * Math.sin(i * 2.91);
    vertices.push(x, y, z, 0, 1, 0, x * 0.432 + 0.5, z * 0.432 + 0.5, 1, 0.822, 0.674, 0.91);
    indices.push(0, i + 1, ((i + 1) % points.length) + 1);
  }
  return { vertices: new Float32Array(vertices), indices: new Uint32Array(indices) };
}

function paperLamp() {
  const shade: Vec3 = [0.069, 0.025, 0.01];
  const pieces: MeshPart[] = [
    {
      mesh: brick,
      model: transform([0, 0.53, 0], zero, [0.882, 0.941, 0.882]),
      color: [1, 0.492, 0.105],
    },
  ];
  for (const h of [0.059, 1.054])
    pieces.push({
      mesh: brick,
      model: transform([0, h, 0], zero, [1.07, 0.083, 1.07]),
      color: shade,
    });
  for (const x of [-0.451, 0.451])
    for (const z of [-0.451, 0.451])
      pieces.push({
        mesh: brick,
        model: transform([x, 0.51, z], zero, [0.059, 0.973, 0.059]),
        color: shade,
      });
  return merge(pieces);
}

export function riverLights() {
  const random = randomStream(51);
  return Array.from({ length: 34 }, (_, i) => {
    const a = random(),
      x = -4.9 + 13.12 * a;
    const z = 4.767 + 0.105 * i + random() * 2.76;
    return { x, z, size: 0.144 + random() * 0.171, yaw: random() * tau };
  });
}
const paper = riverLights();
const falling = (() => {
  const random = randomStream(1097);
  return Array.from({ length: 176 }, (_, i) => ({
    x: random() * 26 - 11,
    y: random() * 10,
    z: random() * 14 - 3,
    flutter: random() * tau,
    size: 0.023 + random() ** 2 * 0.091,
    speed: 0.395 + random() * 0.688,
    color: mapleColors[i % 6],
  }));
})();
export function drift(time: number): Instance[] {
  return falling.map(({ x, y, z, flutter, size, speed, color }, i) => {
    const age = time * speed + flutter;
    const travel = 10 - y + time * speed;
    const h = 10 - (travel % 10);
    const motionId = i + falling.length * Math.floor(travel / 10);
    const model = transform(
      [x + Math.sin(age) * 0.762, h, z + 0.42 * Math.sin(age * 1.81)],
      [age * 1.22, age * 1.71, Math.cos(age * 1.03)],
      size,
    );
    return { model, motionId, tint: color, emissive: 0.096 };
  });
}
function lanterns(time: number): Instance[] {
  return paper.map(({ x, z, size, yaw }, i) => {
    const a = time * 0.411 + yaw;
    const model = transform(
      [x + 0.211 * Math.sin(a), 0.017 + 0.013 * Math.sin(a * 4), z + 0.1 * Math.cos(a * 0.656)],
      [0.022 * Math.sin(a), yaw + 0.111 * Math.cos(a), 0.025 * Math.cos(a)],
      size,
    );
    return {
      model,
      motionId: i,
      tint: i % 3 ? [1, 0.92, 0.792] : [1, 0.565, 0.273],
      emissive: 1.91 + 0.2 * Math.sin(2 * a),
    };
  });
}
function flock(time: number): Instance[] {
  const birds: Instance[] = [];
  for (let i = 0; i < 9; i++) {
    const f = time * 0.721 + i * 0.494;
    const x = -8 + ((f + 14) % 43),
      z = -21 - Math.abs(4 - i) * 1.629;
    const y = 10.61 + 0.348 * Math.abs(4 - i) + 0.14 * Math.cos(f * 2.81);
    for (const sign of [-1, 1])
      birds.push({
        motionId: birds.length + 18 * Math.floor((f + 14) / 43),
        model: transform(
          [x, y, z],
          [sign * 0.61 * Math.cos(f * 3.88), 0.56, 0.06],
          [0.31, 0.31, 0.31 * sign],
        ),
        tint: [0.012, 0.014, 0.013],
      });
  }
  return birds;
}
export function decor(renderer: Renderer) {
  const wing = surface(2, 4, (u, v) => [
    (u - 0.55) * (0.055 + 0.62 * (1 - v)) - 0.45 * v * v,
    0.33 * Math.sin(v * 3.11),
    v * 1.237,
  ]);
  const batch = (data: MeshData): Batch => ({
    mesh: renderer.createMesh(data),
    instances: [],
    castShadow: false,
  });
  const leaves = batch(leafShape()),
    lamps = batch(paperLamp()),
    birds = batch(wing);
  const layers = [leaves, lamps, birds];
  let last = -1;
  return (time: number) => {
    if (time !== last) {
      leaves.instances = drift(time);
      lamps.instances = lanterns(time);
      birds.instances = flock(time);
      for (const item of layers) item.revision = time;
      last = time;
    }
    return layers;
  };
}
