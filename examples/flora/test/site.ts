import type { Plant, Species } from "@crystal/flora";
import { sphere, surface, transform } from "@crystal/geometry";
import type { Batch, Renderer, Vec3 } from "@crystal/renderer";
import { blend, random, scale, turn } from "../mesh.ts";

function path(z: number) {
  return Math.sin((z - 5) * 0.44) * 1.17 + Math.sin(z * 0.09) * 0.43;
}
function elevation(x: number, z: number) {
  const d = Math.abs(x - path(z));
  const hill = Math.min(1, d * 0.48);
  return (
    hill *
      (0.13 +
        0.12 * Math.sin(x * 1.26) * Math.cos(z * 0.84) +
        Math.min(3, d * 0.083) * (0.7 + 0.48 * Math.sin(z * 0.37))) +
    Math.max(0, -z - 8) * (0.125 + 0.063 * Math.cos(x * 0.36)) +
    0.054 * Math.cos(z * 1.87)
  );
}
export function site(renderer: Renderer, tropical: boolean) {
  const rng = random(601);
  const plants: Plant[] = [];
  const plant = (kind: Species, x: number, z: number, height: number) => {
    plants.push({ kind, position: [x, elevation(x, z) - 0.018, z], height });
  };
  if (tropical) {
    plant("banyan", 3, -2, 15);
    plant("banyan", -8, -6, 12);
    plant("palm", -4, 2, 7.5);
    for (let i = 0; i < 32; i++) plant("palm", rng(-30, 30), rng(-31, -9), rng(6, 13));
    for (let i = 0; i < 54; i++) plant("banyan", rng(-65, 65), rng(-63, -18), rng(11, 22));
  } else {
    plant("pine", -4.75, -1.5, 9.8);
    plant("palm", 5.1, 1, 7.8);
    plant("palm", 6.25, 0.2, 5.6);
    for (let i = 0; i < 14; i++)
      plant("cypress", rng(1.2, 3.9) + Math.sin(i), -5 - i * 1.85, rng(5, 8.55));
    for (let i = 0; i < 100; i++)
      plant(i % 2 ? "cypress" : "pine", rng(-50, 50), rng(-53, -15), rng(4.7, 10));
  }
  for (let i = 0; i < 6800; i++) {
    const x = rng(-17, 17),
      z = rng(-21, 11);
    const d = Math.abs(x - path(z));
    if (d < rng(0.62, 1.23)) continue;
    const herb = tropical ? "fern" : "lavender";
    if (i % 43 === 0 && d > 3.2) plant("shrub", x, z, rng(0.68, 1.6));
    else if (i % 4 === 0 && Math.cos(x * 1.84 + Math.sin(z * 2.3)) > -0.14)
      plant(herb, x, z, rng(0.32, 0.79));
    else if (tropical && i % 2) plant("moss", x, z, rng(0.074, 0.203));
    else plant("grass", x, z, rng(0.089, 0.47));
  }
  if (tropical) {
    for (let i = 0; i < 6; i++)
      plants.push({ kind: "ivy", position: [-0.83 + i * 0.67, 7, -0.3], height: rng(1.84, 4.12) });
  }
  for (let i = 0; i < 14; i++) {
    const x = 2.14 + 0.49 * Math.cos(i * 2.43);
    const z = (tropical ? 5.43 : 4.22) + 0.48 * Math.sin(i * 2.74);
    plant(tropical ? "fern" : "lavender", x, z, rng(0.48, 0.78));
  }
  const ground = renderer.createMesh(
    surface(
      256,
      256,
      (u, v) => {
        const x = (u - 0.5) * 100,
          z = 19 - v * 95;
        return [x, elevation(x, z), z];
      },
      (_u, _v, [x, , z]) => {
        const t = Math.min(1, Math.max(0, (Math.abs(x - path(z)) - 0.52) * 1.56));
        const shade: Vec3 = tropical ? [0.056, 0.07, 0.013] : [0.109, 0.116, 0.045];
        return scale(
          blend(tropical ? [0.152, 0.09, 0.048] : [0.364, 0.232, 0.114], shade, t),
          rng(0.72, 1.25),
        );
      },
    ),
  );
  const shape = sphere(1, 11, 7, () =>
    scale(tropical ? [0.127, 0.133, 0.082] : [0.269, 0.195, 0.122], rng(0.38, 1.33)),
  );
  for (let i = 0; i < shape.vertices.length; i += 12) {
    const [x, y, z] = shape.vertices.subarray(i, i + 3);
    const radius = 0.87 + 0.13 * Math.sin(x * 8 + z * 2) + 0.106 * Math.cos(y * 5.84 - z * 3.19);
    shape.vertices[i] = x * radius;
    shape.vertices[i + 1] = Math.sign(y) * Math.abs(y) ** 0.69 * radius - 0.19;
    shape.vertices[i + 2] = z * radius;
  }
  const rock = renderer.createMesh(shape);
  const dirt = renderer.createMaterial({ variant: 888 });
  const rocks = Array.from({ length: 2480 }, () => {
    const x = rng(-11, 11),
      z = rng(-16, 11);
    const r = (Math.abs(x - path(z)) < 1.2 ? 0.083 : 0.484) * rng(0.17, 1) ** 2.74;
    return {
      model: transform(
        [x, elevation(x, z) - 0.015, z],
        [0.15, rng(0, turn), -0.22],
        [r, r * 0.51, r * 0.74],
      ),
    };
  });
  const batches: Batch[] = [
    {
      mesh: ground,
      instances: [{ model: transform() }],
      pbr: dirt,
      surface: "custom",
      revision: 0,
    },
    { mesh: rock, instances: rocks, pbr: dirt, surface: "custom", revision: 0 },
  ];
  return {
    plants,
    batches,
    destroy() {
      dirt.destroy();
      rock.destroy();
      ground.destroy();
    },
  };
}
