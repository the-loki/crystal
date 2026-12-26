import { surface, transform, type Vec3 } from "@crystal/geometry";
import type { Renderer } from "@crystal/renderer";
import { type Memory, ResourceScope } from "@crystal/resources";
import { Textures } from "@crystal/textures";
import { mount, SetBuilder } from "./build.ts";
import { grandstand, point, stands } from "./festival/stands.ts";
import { logo, paths } from "./hud/marks.ts";
import { courseLength, road, trackPosition } from "./road.ts";

const areas = {
  start: [0, 0, 2048, 256],
  finish: [0, 256, 2048, 256],
  left: [0, 512, 512, 512],
  right: [512, 512, 512, 512],
  flag: [1024, 512, 260, 512],
  banner: [1284, 512, 764, 512],
  apron: [1298, 698, 727, 126],
  venue: [1298, 536, 727, 137],
  wind: [1298, 879, 727, 123],
};
type Label = keyof typeof areas;
export const gantries = [
  { d: 36, tag: "start" },
  { d: courseLength, tag: "finish" },
] as const;
const ink: Vec3 = [0.008, 0.017, 0.038],
  steel: Vec3 = [0.23, 0.261, 0.28],
  lime: Vec3 = [0.637, 0.976, 0.013];
const bright = "#d8ff26",
  navy = "#07152a",
  paper = "#fffbed";
const width = 2048,
  height = 1024;
type Pens = OffscreenCanvasRenderingContext2D;

function decal(g: Pens, x: number, y: number, scale: number, color: string) {
  g.save();
  g.fillStyle = color;
  g.transform(scale, 0, -0.206 * scale, scale, x + scale * 19, y);
  for (const [path, advance] of logo) {
    g.fill(new Path2D(path), "evenodd");
    g.translate(advance, 0);
  }
  g.restore();
}

function gantryPaint(g: Pens) {
  for (const sign of [0, 1]) {
    g.save();
    g.translate(0, sign * 256);
    g.fillStyle = navy;
    g.fillRect(0, 0, width, 256);
    const sheen = g.createLinearGradient(0, 0, 0, 256);
    sheen.addColorStop(0, "#24344d");
    sheen.addColorStop(1, navy);
    g.fillStyle = sheen;
    g.fillRect(0, 0, width, 256);
    for (const mirror of [-1, 1]) {
      g.save();
      if (mirror === -1) {
        g.translate(width, 0);
        g.scale(-1, 1);
      }
      g.fillStyle = bright;
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(344, 0);
      g.lineTo(422, 256);
      g.lineTo(0, 256);
      g.closePath();
      g.fill();
      g.transform(1, 0, 0.31, 1, 0, 0);
      g.fillRect(387, 0, 27, 256);
      g.fillStyle = navy;
      for (let i = 0; i < 9; i++)
        for (let j = 0; j < 6; j++)
          if ((i + j) % 2 === sign) g.fillRect(243 - i * 48, j * 45, 48, 45);
      g.restore();
    }
    if (sign) {
      g.fillStyle = paper;
      g.font = "italic 1000 199px sans-serif";
      g.textBaseline = "middle";
      g.textAlign = "center";
      g.fillText("FINISH", 1024, 139, 995);
    } else decal(g, 525, 57, 1.42, paper);
    g.restore();
  }
}
function artwork() {
  const canvas = new OffscreenCanvas(width, height);
  const g = canvas.getContext("2d", { willReadFrequently: true });
  if (!g) throw Error("Cannot paint race signage");
  g.fillStyle = navy;
  g.fillRect(0, 0, width, height);
  gantryPaint(g);
  for (const id of ["left", "right"] as const) {
    g.save();
    g.translate(areas[id][0], 512);
    g.fillStyle = bright;
    g.fillRect(0, 0, 512, 512);
    g.translate(14, 16);
    g.scale(20, 20);
    g.fillStyle = navy;
    g.fill(new Path2D(paths[id]));
    g.restore();
  }
  g.fillStyle = bright;
  g.fillRect(1024, 512, 260, 512);
  g.save();
  g.translate(1108, 968);
  g.rotate(-Math.PI / 2);
  decal(g, 2, 11, 0.568, navy);
  g.restore();
  g.save();
  g.translate(1321, 552);
  g.fillStyle = "#ff7735";
  g.beginPath();
  g.arc(47, 46, 42, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = navy;
  g.fillRect(0, 49, 99, 9);
  g.fillRect(0, 68, 99, 5);
  g.fillStyle = paper;
  g.font = "italic 900 91px sans-serif";
  g.fillText("WINDWARD", 124, 81, 535);
  g.restore();
  decal(g, 1345, 720, 0.893, paper);
  g.fillStyle = bright;
  g.fillRect(1290, 889, 758, 99);
  g.fillStyle = navy;
  g.font = "italic 900 83px sans-serif";
  g.fillText("COASTAL  /  GP", 1334, 969, 623);
  return { width, height, data: new Uint8Array(g.getImageData(0, 0, width, height).data.buffer) };
}
export function signFace(id: Label) {
  const [x, y, w, h] = areas[id];
  const pennant = id === "flag";
  const mesh = surface(3, pennant ? 12 : 1, (u, v) => {
    if (pennant) {
      const curve = 0.37 * v ** 3;
      return [0.35 - u * (0.78 - 0.12 * v ** 3) + curve, v - 0.5, 0.054 * Math.sin(v * 15 + u * 4)];
    }
    return [0.5 - u, v - 0.5, 0];
  });
  const a = mesh.vertices;
  for (let i = 0; i < a.length; i += 12) {
    a[i + 6] = (x + 4 + a[i + 6] * (w - 8)) / width;
    a[i + 7] = (y + 4 + (1 - a[i + 7]) * (h - 8)) / height;
  }
  return mesh;
}
export function chevrons() {
  const signs = [];
  for (const [from, to, spacing] of [
    [74, 146, 14],
    [247, 382, 14],
    [935, 1064, 16],
    [1302, 1336, 11],
    [1437, 1528, 14],
    [1642, 1768, 14],
  ]) {
    for (let d = from; d <= to; d += spacing) {
      if (d > 1180 && d < 1348) continue;
      const way = Math.sign(road(d + 9).bend);
      signs.push({ lane: -way * 9.08, d, way });
    }
  }
  return signs;
}

function truss(kit: SetBuilder, d: number) {
  const { solid, pipe } = kit.solids();
  const at = (x: number, y: number, z: number) => trackPosition(d + z, x, y);
  for (const side of [-1, 1]) {
    const center = side * 9.49;
    solid(mount(d, center, 0.46, [1.61, 1.11, 1.67]), ink);
    solid(mount(d, center, 0.92, [1.64, 0.184, 1.73]), lime, 0.48, 0.08, 0.34);
    for (const along of [-0.62, 0.62])
      for (const across of [-0.57, 0.57]) {
        const x = center + across;
        pipe(at(x, 0, along), at(x, 8.62, along), 0.143, steel);
        for (let j = 1; j < 8; j++) {
          pipe(at(x, j, along), at(center - across, j + 1, along), 0.058, steel);
          if (along === 0.62) pipe(at(x, j, along), at(x, j + 1, -along), 0.064, steel);
        }
      }
    solid(mount(d, center, 3.29, [1.28, 4.12, 1.3]), ink);
    for (const h of [1.23, 4.93, 5.126])
      solid(mount(d, center, h, [1.36, 0.132, 1.38]), lime, 0.47, 0.2, 0.44);
  }
  for (const z of [-0.571, 0.571]) {
    for (const h of [5.63, 8.12, 8.64]) pipe(at(-10.27, h, z), at(10.27, h, z), 0.151, steel);
    for (let i = -10; i < 10; i++) {
      pipe(at(i, 8.12, z), at(i + 0.5, 8.64, z), 0.083, steel);
      pipe(at(i + 0.5, 8.64, z), at(i + 1, 8.12, z), 0.083, steel);
    }
  }
  solid(mount(d, 0, 6.876, [20.54, 2.512, 1.26]), ink);
  for (const y of [5.686, 8.056])
    solid(mount(d, 0, y, [20.46, 0.057, 1.314]), lime, 0.4, 0.14, 0.49);
  for (let i = -5; i <= 5; i++) {
    solid(mount(d, i * 1.77, 5.57, [0.99, 0.172, 0.45]), ink);
    solid(mount(d, i * 1.77, 5.56, [0.84, 0.081, 0.52]), [0.82, 1, 0.35], 0.18, 0.12, 1.72);
  }
}

function furnish(kit: SetBuilder, albedoMap: GPUTextureView, sampler: GPUSampler) {
  const { solid, pipe } = kit.solids();
  const pbr = kit.material({ sampler });
  const row = (id: Label) => kit.group(signFace(id), { pbr, albedoMap });
  const flags = row("flag"),
    left = row("left"),
    right = row("right"),
    billboards = row("banner");
  const structure = {
    surface: "custom",
    pbr: kit.material({ variant: 320 }),
    occluder: true,
  } as const;
  const bleachers = kit.group(grandstand(), structure);
  const terrace = kit.group(grandstand(true), structure);
  const raceName = row("apron"),
    venue = row("venue"),
    wind = row("wind");
  for (const site of stands) {
    (site.open ? terrace : bleachers).push({ model: site.model });
    for (const z of [-6.414, 0, 6.414]) {
      const labels = z < 0 ? venue : z > 0 ? wind : raceName;
      labels.push({
        model: transform(
          point(site, 5.264, 1.716, z),
          [0, road(site.d).yaw - Math.PI * 0.5, 0],
          [5.39, 0.93, 1],
        ),
        emissive: 0.16,
      });
    }
  }
  for (const { d, lane, way } of chevrons()) {
    const angle = -way * 0.32;
    solid(mount(d, lane, 0.791, [0.102, 1.643, 0.11]), steel);
    solid(mount(d, lane, 1.628, [1.087, 1.054, 0.105], angle), ink);
    const face = mount(d, lane, 1.628, [1.005, 0.965, 0.178], angle);
    for (let i = 0; i < 3; i++) face[12 + i] -= face[8 + i] * 0.41;
    const list = way > 0 ? left : right;
    list.push({ model: face, roughness: 0.48, emissive: 0.36 });
  }
  for (const { d, tag } of gantries) {
    truss(kit, d);
    row(tag).push({
      model: mount(d - 0.679, 0, 6.876, [20.42, 2.264, 1]),
      emissive: 0.34,
      roughness: 0.55,
    });
    for (const side of [-1, 1]) {
      for (let i = 1; i <= 7; i++) {
        const pos = d + i * (tag === "start" ? 5.92 : -7.1);
        const lane = side * 9.03;
        pipe(trackPosition(pos, lane, 0), trackPosition(pos, lane, 5.54), 0.063, steel);
        flags.push({
          model: mount(pos, lane, 3.722, [1.55, 3.57, 1], -side * 0.48),
          roughness: 0.81,
          emissive: 0.21,
        });
      }
      for (const h of [2.44, 4.14])
        billboards.push({
          model: mount(d - 0.735, side * 9.49, h, [1.32, 1.27, 1]),
          emissive: 0.34,
        });
    }
  }
}
export function createFestival(renderer: Renderer, device: GPUDevice, memory: Memory) {
  return ResourceScope.build((scope) => {
    const catalog = scope.own(new Textures(device, { memory }));
    const kit = scope.own(new SetBuilder(renderer));
    const scratch = memory.reserve("Sprint atlas staging", { ram: width * height * 8 });
    try {
      const atlas = catalog.upload(artwork(), { label: "Coastal sprint signage" });
      const sampler = device.createSampler({
        magFilter: "linear",
        minFilter: "linear",
        mipmapFilter: "linear",
        maxAnisotropy: 4,
      });
      furnish(kit, atlas.view, sampler);
    } finally {
      scratch.release();
    }
    return { batches: kit.batches, stats: kit.stats };
  });
}
