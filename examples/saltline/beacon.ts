import type { Plant } from "@crystal/flora";
import { cylinder, lathe, sphere, torus, transform, type Vec3 } from "@crystal/geometry";
import type { Renderer } from "@crystal/renderer";
import { SetBuilder } from "./build.ts";
import { headland, islandElevation, sampleHash } from "./islands.ts";

const iron: Vec3 = [0.025, 0.058, 0.066],
  coral: Vec3 = [0.77, 0.043, 0.016],
  shell: Vec3 = [0.88, 0.815, 0.66];
export function lantern(dx: number, dy: number, dz: number): Vec3 {
  return [headland.x + dx, headland.height + dy, headland.z + dz];
}
function radial(radius: number, angle: number, y: number) {
  return lantern(radius * Math.sin(angle), y, radius * Math.cos(angle));
}

export function beaconLayout() {
  const posts = Array.from({ length: 34 }, (_, i) => radial(3.68, (i * 2 * Math.PI) / 34, 24));
  const treads = Array.from({ length: 11 }, (_, i) =>
    lantern(0.32, 1.83 - i * 0.165, -4.9 - i * 0.355),
  );
  const lights = [lantern(0, 26.8, 0)];
  return { posts, treads, lights };
}

export function optic(time: number) {
  const yaw = 2.315 + ((time % 12) * Math.PI) / 6;
  return transform(radial(1.92, yaw, 26.8), [0, yaw, 0], [1.15, 1.11, 0.69]);
}

function tower(kit: SetBuilder) {
  const { solid, pipe } = kit.solids();
  const { posts, treads } = beaconLayout();
  const shellWall = { surface: "stone" } as const;
  const body = lathe(
    [
      [5.18, -3],
      [5.18, 0.82],
      [4.99, 1.04],
      [4.74, 1.13],
      [4.74, 1.5],
      [4.27, 1.94],
      [4.24, 1.99],
      [4.19, 2.07],
      [3.7, 2.07],
      [3.69, 2.15],
      [2.73, 20.95],
      [2.73, 21.1],
      [2.98, 21.4],
      [3.08, 22.4],
      [3.28, 22.48],
      [3.4, 23.1],
      [3.75, 23.53],
      [3.75, 23.8],
    ],
    80,
    shell,
  );
  kit.add(body, shellWall, { model: transform(lantern(0, 0, 0)), roughness: 0.79 });
  function drum(
    y: number,
    h: number,
    rb: number,
    rt: number,
    color: Vec3,
    metallic = 0.04,
    glow = 0,
  ) {
    kit.add(
      cylinder(rb, rt, h, 48, color),
      {},
      { model: transform(lantern(0, y + h / 2, 0)), metallic, emissive: glow, roughness: 0.46 },
    );
  }
  for (const y of [5.65, 13.85]) {
    const a = 3.71 - (y - 2.15) * 0.051;
    drum(y, 3.85, a + 0.04, a - 0.157, coral);
  }
  drum(23.82, 0.24, 4, 4, iron, 0.45);
  drum(24.04, 1.5, 2.52, 2.3, coral);
  drum(25.52, 0.19, 2.53, 2.53, iron, 0.3);
  drum(25.7, 2.62, 1.97, 1.97, [0.06, 0.137, 0.189], 0.72);
  drum(28.28, 0.28, 2.38, 2.38, iron, 0.85);
  drum(28.55, 1.65, 2.45, 0.11, coral, 0.4);
  drum(30.16, 2.28, 0.079, 0.066, iron, 0.5);
  kit.add(
    sphere(0.21, 16, 8, [0.79, 0.33, 0.067]),
    {},
    { model: transform(lantern(0, 30.38, 0)), metallic: 0.7 },
  );
  for (const p of posts) pipe(p, [p[0], p[1] + 1.18, p[2]], 0.055, iron);
  const rim = kit.group(torus(3.68, 0.053, 64, 6, iron));
  for (const h of [24.34, 24.73, 25.17]) rim.push({ model: transform(lantern(0, h, 0)) });
  for (let i = 0; i < 16; i++) {
    const angle = (i * Math.PI) / 8;
    pipe(radial(2, angle, 25.6), radial(2, angle, 28.45), 0.112, iron);
    if (i % 2) continue;
    for (const y of [3.5, 11.6, 19.7]) {
      const r = 3.71 - (y - 2.07) * 0.051;
      solid(transform(radial(r, angle, y), [-0.05, angle, 0], [0.77, 1.67, 0.18]), shell);
      solid(transform(radial(r + 0.08, angle, y), [-0.05, angle, 0], [0.59, 1.4, 0.12]), iron);
      solid(transform(radial(r + 0.12, angle, y - 0.08), [0, angle, 0], [0.58, 0.07, 0.12]), shell);
    }
  }
  const lens = kit.group(sphere(0.83, 24, 10));
  const batch = kit.batches[kit.batches.length - 1];
  kit.batches[kit.batches.length - 1] = { mesh: batch.mesh, instances: lens };
  lens.push({
    model: optic(0),
    tint: [1, 0.44, 0.08],
    emissive: 8,
  });
  for (const tread of treads)
    solid(transform(tread, [0, 0, 0], [2.37, 0.21, 0.4]), [0.45, 0.406, 0.35]);
  solid(transform(lantern(0.32, 2.98, -3.68), [0, 0, 0], [1.32, 2.14, 0.16]), iron);
  return (time: number) => {
    lens[0].model = optic(time);
  };
}

function keeper(kit: SetBuilder) {
  const { solid, pipe } = kit.solids();
  solid(transform(lantern(-7.2, 1.3, 1.4), [0, 0, 0], [4.8, 4.55, 10]), shell);
  for (const side of [1, -1]) {
    solid(
      transform(lantern(-7.2 + side * 1.3, 4.078, 1.4), [0, 0, -side * 0.364], [3.01, 0.29, 10.58]),
      [0.47, 0.108, 0.039],
    );
    for (let i = 0; i < 4; i++) {
      const z = -2.3 + 2.4 * i;
      solid(transform(lantern(-7.2 + side * 2.4, 1.89, z), [0, 0, 0], [0.29, 1.52, 0.97]), iron);
    }
  }
  solid(transform(lantern(-8.21, 4.49, 3.7), [0, 0, 0], [0.73, 1.8, 0.61]), shell);
  for (let i = 0; i < 32; i++) {
    const theta = (i * Math.PI) / 16;
    pipe(radial(9.36, theta, 0), radial(9.36, theta, 1.13), 0.094, shell);
  }
  kit.add(torus(9.36, 0.065, 64, 6, shell), {}, { model: transform(lantern(0, 1.12, 0)) });
}

export function islandGarden() {
  const plants: Plant[] = [];
  for (let i = 0; i < 178; i++) {
    const angle = i * 2.39,
      r = 12 + sampleHash(i, 1, 34) * 24;
    const x = headland.x + r * Math.sin(angle),
      z = headland.z + r * Math.cos(angle);
    const y = islandElevation(headland, x, z);
    if (y < 2) continue;
    const k = sampleHash(i, 7, 17);
    const tree = k > 0.83 && z > headland.z - 7;
    plants.push({
      position: [x, y - 0.47, z],
      kind: tree ? (i % 2 ? "pine" : "cypress") : "shrub",
      height: tree ? 6 + k * 3 : 1.4 + k * 1.8,
    });
  }
  return plants;
}

export function createBeacon(renderer: Renderer) {
  const kit = new SetBuilder(renderer);
  try {
    const update = tower(kit);
    keeper(kit);
    return Object.assign(kit, { update });
  } catch (e) {
    kit.destroy();
    throw e;
  }
}
