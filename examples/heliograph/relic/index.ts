import type { Optional } from "@crystal/core";
import type { Vec3 } from "@crystal/geometry";
import type { Material, Renderer } from "@crystal/renderer";
import { ResourceScope } from "@crystal/resources";
import type { HeightAt } from "../flight/terrain.ts";
import type { Row } from "../solar/frame.ts";
import { porches, supports } from "./bays.ts";
import { cargo } from "./cargo.ts";
import { carrier } from "./carrier.ts";
import { collapse } from "./collapse.ts";
import { headworks } from "./crown.ts";
import { draft } from "./draft.ts";
import { hall } from "./hall.ts";
import { fixture, localLights } from "./lamps.ts";
import { ledger } from "./ledger.ts";
import { braces, skyline } from "./lift.ts";
import { market } from "./market.ts";
import { promenade } from "./promenade.ts";
import { pressure } from "./pump.ts";
import { unloader } from "./quay.ts";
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
function layer(range: number, make: (yard: Yard) => void) {
  return { range, make, resident: undefined as Optional<ReturnType<typeof load>> };
}

export function createRelic(renderer: Factory, heightAt: HeightAt) {
  const levels = [
    layer(15400, skyline),
    layer(11400, quench),
    layer(7590, pressure),
    layer(5540, draft),
    layer(3780, transit),
    layer(3130, market),
    layer(4830, promenade),
    layer(5720, carrier),
    layer(6590, unloader),
    layer(8130, rupture),
    layer(5730, collapse),
    layer(3630, quayside),
    layer(5130, rigging),
    layer(3840, cargo),
    layer(6950, ledger),
    layer(4130, sluice),
    layer(3800, hall),
    layer(6180, braces),
    layer(7900, gear),
    layer(5610, headworks),
    layer(4030, terraces),
    layer(3300, supports),
    layer(1810, porches),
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
  ): readonly Row[] {
    if (closed) throw Error("Relic city released");
    if (
      !eye.every(Number.isFinite) ||
      !craft.every(Number.isFinite) ||
      !Number.isFinite(time) ||
      !(active >= 0 && active <= 1 && darkness >= 0 && darkness <= 1)
    )
      throw RangeError("Invalid relic view");
    const range = Math.hypot(eye[0] - center[0], eye[1] - center[1], eye[2] - center[2]);
    rows.length = 0;
    lamps.clear();
    try {
      for (const level of levels) {
        if (range < level.range) {
          level.resident ??= load(renderer, heightAt, level.make);
          for (const tick of level.resident.ticks) tick(time, active, craft, darkness);
          lamps.collect(level.resident.fixtures, eye);
          rows.push(...level.resident.rows);
        } else if (level.resident && range > level.range + 480) {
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
