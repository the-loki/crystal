import type { Optional } from "@crystal/core";
import type { Vec3 } from "@crystal/geometry";
import type { Material, Renderer } from "@crystal/renderer";
import { ResourceScope } from "@crystal/resources";
import type { HeightAt } from "../flight/terrain.ts";
import type { Row } from "../solar/frame.ts";
import { porches } from "./bays.ts";
import { cargo } from "./cargo.ts";
import { carrier } from "./carrier.ts";
import { collapse } from "./collapse.ts";
import { headworks } from "./crown.ts";
import { draft } from "./draft.ts";
import { hall } from "./hall.ts";
import { fixture, localLights } from "./lamps.ts";
import { ledger } from "./ledger.ts";
import { braces, skyline } from "./lift.ts";
import { awnings, counters, market } from "./market.ts";
import { pavingDetails } from "./paving.ts";
import { promenade } from "./promenade.ts";
import { pressure } from "./pump.ts";
import { unloader } from "./quay.ts";
import { quays } from "./quays.ts";
import { quayside } from "./quayside.ts";
import { quench } from "./quench.ts";
import { rigging } from "./rigging.ts";
import { rupture } from "./siphon.ts";
import { sluice } from "./sluice.ts";
import { transit } from "./transfer.ts";
import { terraces } from "./ward.ts";
import { gear } from "./winch.ts";
import { model, type Tick, world, type Yard } from "./yard.ts";

export { relicSurfaceWGSL } from "./finish.ts";
export { relicColliders } from "./lift.ts";
export { relicSites } from "./yard.ts";

type Factory = Pick<Renderer, "createMesh" | "createMaterial">;

function load(renderer: Factory, heightAt: HeightAt, make: (yard: Yard) => void) {
  return ResourceScope.build((scope) => {
    const paints = new Map<number, Material>();
    const rows: Row[] = [];
    const ticks: Tick[] = [];
    const fixtures: ReturnType<typeof fixture>[] = [];
    make({
      lamp: (...args) => fixtures.push(fixture(...args)),
      animate: (tick) => ticks.push(tick),
      heightAt,
      add(data, models = [model()], variant = 2100) {
        let pbr = paints.get(variant);
        if (!pbr) {
          pbr = scope.own(renderer.createMaterial({ variant }));
          paints.set(variant, pbr);
        }
        const row: Row = {
          mesh: scope.own(renderer.createMesh(data)),
          pbr,
          instances: models.map((model) => ({ model })),
          surface: "custom",
          revision: 0,
        };
        rows.push(row);
        return row;
      },
    });
    return { rows, ticks, fixtures };
  });
}
const center = world(0, 420, 0);
const dock = world(1195, 85, 242);
const street = world(746, 268, -182);
const upper = world(816, 348, -414);
const windlass = world(65, 740, 0);
const wheelDetail = 1950;
const freightDetail = 1370;
const marketDetail = 1580;
const balconyDetail = 1150;
const walkDetail = 526;
function layer(range: number, make: (yard: Yard) => void, origin = center, near = 0) {
  return { range, make, origin, near, resident: undefined as Optional<ReturnType<typeof load>> };
}

export function createRelic(renderer: Factory, heightAt: HeightAt) {
  const levels = [
    layer(15400, skyline),
    layer(11400, quench),
    layer(7590, pressure),
    layer(5540, draft),
    layer(3050, transit, upper),
    layer(3130, awnings, street, marketDetail),
    layer(marketDetail, market, street),
    layer(marketDetail, (yard) => counters(yard, false), street, walkDetail),
    layer(walkDetail, counters, street),
    layer(walkDetail, pavingDetails, street),
    layer(3360, promenade, street),
    layer(4530, carrier, dock),
    layer(5390, unloader, dock),
    layer(8130, rupture),
    layer(5730, collapse),
    layer(2700, quayside, dock),
    layer(3840, rigging, dock),
    layer(3130, (yard) => cargo(yard, false), dock, freightDetail),
    layer(freightDetail, cargo, dock),
    layer(6950, ledger),
    layer(4130, sluice),
    layer(1040, quays, world(127, 56, 73)),
    layer(3800, hall),
    layer(6180, braces),
    layer(7900, (yard) => gear(yard, false), windlass, wheelDetail),
    layer(wheelDetail, gear, windlass),
    layer(5610, headworks),
    layer(4030, terraces),
    layer(2220, (yard) => porches(yard, false), upper, balconyDetail),
    layer(balconyDetail, porches, upper),
  ];
  const rows: Row[] = [];
  const lamps = localLights();
  let closed = false;
  function release() {
    for (const level of levels) {
      level.resident?.destroy();
      level.resident = undefined;
    }
    rows.length = 0;
    lamps.clear();
  }
  function update(
    eye: Vec3,
    time: number,
    active: number,
    craft: Vec3,
    darkness: number,
    wind = 0.34,
  ): readonly Row[] {
    if (closed) throw Error("Relic city released");
    if (
      !eye.every(Number.isFinite) ||
      !craft.every(Number.isFinite) ||
      !Number.isFinite(time) ||
      !(active >= 0 && active <= 1 && darkness >= 0 && darkness <= 1 && wind >= 0 && wind <= 1)
    )
      throw RangeError("Invalid relic view");
    rows.length = 0;
    lamps.clear();
    try {
      for (const level of levels) {
        const [x, y, z] = level.origin;
        const distance = (eye[0] - x) ** 2 + (eye[1] - y) ** 2 + (eye[2] - z) ** 2;
        if (distance < level.range ** 2 && distance >= level.near ** 2) {
          level.resident ??= load(renderer, heightAt, level.make);
          for (const tick of level.resident.ticks) tick(time, active, craft, darkness, wind);
          lamps.collect(level.resident.fixtures, eye);
          rows.push(...level.resident.rows);
        } else if (
          level.resident &&
          (distance > (level.range + 480) ** 2 || distance < Math.max(0, level.near - 480) ** 2)
        ) {
          level.resident.destroy();
          level.resident = undefined;
        }
      }
    } catch (error) {
      release();
      throw error;
    }
    lamps.expose(time, active, darkness);
    return rows;
  }
  return {
    update,
    lights: lamps.read,
    destroy() {
      release();
      closed = true;
    },
  };
}
