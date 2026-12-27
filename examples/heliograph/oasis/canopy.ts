import { transform } from "@crystal/geometry";
import type { Batch, Instance, Renderer, Vec3 } from "@crystal/renderer";
import type { Memory, ResourceScope } from "@crystal/resources";
import { groves, type Palm } from "./grove.ts";
import { crown } from "./palm.ts";
import type { Wetland } from "./placement.ts";

const ramp = (x: number) => Math.max(0, Math.min(1, x));
type Row = Batch & { instances: Instance[] };

function anchor(tree: Palm, id: number) {
  const { x, y, z, yaw, size, span, bend, tint } = tree;
  const rest = transform([x, y, z], [0, yaw, 0], [span, size, span]);
  rest[4] = size * bend * Math.cos(yaw);
  rest[6] = -size * bend * Math.sin(yaw);
  const faded = 0.81 + 0.42 * tint;
  const color: Vec3 = [faded * (0.72 + 0.57 * tint), faded, 1.19 - 0.42 * tint];
  const motionId = `oasis/palm/${id}`;
  const draw: Instance = { motionId, model: rest.slice(), tint: color };
  const phase = x * 0.124 + z * 0.209 + 1.2 * tint;
  return { tree, draw, rest, phase };
}

type Anchor = ReturnType<typeof anchor>;
function bend({ tree, rest, draw, phase }: Anchor, time: number, wind: number, d: number) {
  const { size, tint } = tree,
    m = draw.model;
  const range = 3020 + 1720 * tint;
  if (d >= range) return -1;
  const scale = 1 - ramp((d - range * 0.684) / (0.316 * range)) ** 2;
  const level = d / (size * (0.929 + 0.21 * tint));
  const sway = wind * size * ramp((35 - level) / 24);
  const gust =
    sway > 0
      ? sway *
        (0.681 +
          0.54 * Math.sin(time * 1.724 - phase) +
          0.34 * Math.sin(time * 3.18 + phase * 0.419))
      : 0;
  m[0] = rest[0] * scale;
  m[2] = rest[2] * scale;
  m[1] = 0.038 * gust;
  m[9] = -0.021 * gust;
  m[4] = rest[4] * scale + 0.019 * gust;
  m[6] = rest[6] * scale + 0.006 * gust;
  m[5] = rest[5] * scale;
  m[8] = rest[8] * scale;
  m[10] = rest[10] * scale;
  return level < 5.72 ? 0 : level < 14.51 ? 1 : level < 37.3 ? 2 : 3;
}

export function canopy(
  renderer: Pick<Renderer, "createMesh" | "createMaterial">,
  scope: ResourceScope,
  wet: Wetland,
  memory?: Memory,
) {
  const trees = groves(wet);
  const ticket = memory?.reserve("Wetland palm transforms", { ram: trees.length * 32 * 4 });
  if (ticket) scope.defer(() => ticket.release());
  const holders = trees.map(anchor);
  const pbr = scope.own(renderer.createMaterial({ variant: 2503 }));
  const sets = [false, true].map((fan) => {
    const rows: Row[] = [];
    for (const level of [0, 1, 2, 3] as const) {
      rows.push({
        mesh: scope.own(renderer.createMesh(crown(fan, level))),
        pbr,
        instances: [],
        surface: "custom",
        castShadow: false,
      });
    }
    const palms = holders.filter((h) => h.tree.fan === fan);
    const shadows: Batch = {
      shadowOnly: true,
      mesh: rows[2].mesh,
      castShadow: true,
      revision: 0,
      instances: palms.map(({ rest }, i) => ({
        model: rest,
        motionId: `oasis/palm/static/${fan}/${i}`,
      })),
    };
    return { palms, rows, shadows };
  });
  return (batches: Batch[], eye: Vec3, time: number, wind: number) => {
    if (eye[1] > 4960) return;
    for (const { palms, rows, shadows } of sets) {
      for (const row of rows) row.instances.length = 0;
      let visible = false;
      for (const item of palms) {
        const { x, y, z, size } = item.tree;
        const d = Math.sqrt(
          (x - eye[0]) ** 2 + (y + size * 0.62 - eye[1]) ** 2 + (z - eye[2]) ** 2,
        );
        const lod = bend(item, time, wind, d);
        if (lod < 0) continue;
        rows[lod].instances.push(item.draw);
        visible = true;
      }
      if (!visible) continue;
      batches.push(shadows);
      for (const row of rows) if (row.instances.length) batches.push(row);
    }
  };
}
