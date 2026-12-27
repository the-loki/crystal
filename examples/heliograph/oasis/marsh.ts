import type { Batch, Instance, Renderer, Vec3 } from "@crystal/renderer";
import type { Memory, ResourceScope } from "@crystal/resources";
import type { ShadowBatch } from "../casters.ts";
import { kinds, type Tile } from "./fringe.ts";
import type { Wetland } from "./placement.ts";
import { clump } from "./rushes.ts";
import { type Seedling, windowed } from "./window.ts";

const visibility = { reed: 207, sedge: 151, glasswort: 113, meadow: 102, scrub: 205 };
const gust = { reed: 0.138, sedge: 0.192, glasswort: 0.069, meadow: 0.216, scrub: 0.057 };
const clamp = (x: number) => Math.max(0, Math.min(1, x));

function animate(
  { root, live, rest, phase }: Seedling,
  d: number,
  time: number,
  wind: number,
  craft?: Vec3,
) {
  const { x, y, z, size, kind, tint } = root;
  const radius = visibility[kind] * (0.699 + 0.299 * tint);
  const fade = clamp((d - 0.661 * radius) / (0.339 * radius));
  const scale = 1 - fade * fade * (3 - 2 * fade);
  const a = size * wind * gust[kind] * clamp((116 - d) / 57);
  const sway =
    a > 0
      ? a *
        (0.51 + 0.388 * Math.sin(time * 2.93 - phase) + 0.378 * Math.cos(time * 4.3 + 0.47 * phase))
      : 0;
  let downwash = 0,
    dx = 0,
    dz = 0;
  if (craft && d < 78) {
    const r = (x - craft[0]) ** 2 + (y - craft[1]) ** 2 + (z - craft[2]) ** 2;
    if (r < 34 ** 2) {
      downwash = (1 - r / 34 ** 2) ** 3;
      const boost = (downwash * size * 0.991) / Math.sqrt(5 + r);
      dx = boost * (x - craft[0]);
      dz = boost * (z - craft[2]);
    }
  }
  const m = live.model,
    b = rest.model;
  const width = 0.483 + 0.517 * scale;
  m[0] = b[0] * width;
  m[1] = b[1] * width;
  m[2] = b[2] * width;
  m[8] = b[8] * width;
  m[9] = b[9] * width;
  m[10] = b[10] * width;
  m[4] = scale * (sway + dx);
  m[5] = scale * size * (1 - 0.47 * downwash);
  m[6] = scale * (0.31 * sway + dz);
  m[13] = y - (1 - scale) * 0.276;
}

type Row = Batch & { instances: Instance[] };
export function marsh(
  renderer: Pick<Renderer, "createMesh" | "createMaterial">,
  scope: ResourceScope,
  tiles: Tile[],
  wet: Wetland,
  memory?: Memory,
) {
  const pbr = scope.own(renderer.createMaterial({ variant: 2504 }));
  const shadows: ShadowBatch[] = [];
  const groups = new Map<string, Row[]>();
  const rows: Row[] = [];
  for (const kind of kinds) {
    const group: Row[] = [];
    for (const level of [0, 1, 2] as const) {
      const mesh = scope.own(renderer.createMesh(clump(kind, level)));
      const row: Row = { mesh, pbr, castShadow: false, instances: [], surface: "custom" };
      rows.push(row);
      group.push(row);
    }
    groups.set(kind, group);
    shadows.push({
      mesh: group[2].mesh,
      castShadow: true,
      shadowOnly: true,
      instances: [],
      revision: 0,
    });
  }
  const view = windowed(tiles, wet, shadows, scope, memory);
  scope.defer(() => {
    for (const b of rows) b.instances.length = 0;
  });
  return (batches: Batch[], eye: Vec3, time: number, wind: number, craft?: Vec3) => {
    for (const b of rows) b.instances.length = 0;
    for (const item of view(eye)) {
      const { x, y, z, kind, tint, size } = item.root;
      const r = (x - eye[0]) ** 2 + (y - eye[1]) ** 2 + (z - eye[2]) ** 2;
      if (r >= (visibility[kind] * (0.699 + 0.299 * tint)) ** 2) continue;
      const d = Math.sqrt(r);
      animate(item, d, time, wind, craft);
      const detail = 0.779 + 0.213 * tint + 0.141 * size;
      const lod = d < 16 * detail ? 0 : d < 49 * detail ? 1 : 2;
      groups.get(kind)?.[lod].instances.push(item.live);
    }
    for (const row of shadows) if (row.instances.length) batches.push(row);
    for (const row of rows) if (row.instances.length) batches.push(row);
  };
}
