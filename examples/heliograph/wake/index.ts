import { ParticlePool } from "@crystal/effects";
import { transform, type Vec3 } from "@crystal/geometry";
import type { Batch, Renderer } from "@crystal/renderer";
import { type Memory, ResourceScope } from "@crystal/resources";
import { jets, pulse } from "./plumes.ts";
import { counters, delta, type HeightAt, maxQuads, ramp, Sheet } from "./sheet.ts";
import { history, type WakeVehicle } from "./track.ts";
import { downwash, maxParticles } from "./wash.ts";

export { wakeSurfaceWGSL } from "./finish.ts";
export type { WakeVehicle } from "./track.ts";

type Port = Pick<Renderer, "createDynamicMesh" | "createMaterial">;
function signature(eye: Vec3, time: number, v: WakeVehicle) {
  const values = [
    time,
    ...eye,
    ...v.position,
    ...v.velocity,
    v.throttle,
    v.boost,
    v.hover,
    v.bank,
    v.pitch ?? v.model[9],
    v.scan,
    ...v.model,
  ];
  if (
    !values.every(Number.isFinite) ||
    v.model.length !== 16 ||
    v.position.length !== 3 ||
    v.velocity.length !== 3
  )
    throw RangeError("Invalid wake telemetry");
  return values;
}

export function createWake(renderer: Port, heightAt: HeightAt, memory?: Memory) {
  return ResourceScope.build((scope) => {
    const scratch = memory?.reserve("Wake vertices", { ram: maxQuads * 48 * 4 });
    if (scratch) scope.defer(() => scratch.release());
    const sheet = new Sheet();
    const pool = scope.own(new ParticlePool(maxParticles, 137, memory));
    const path = history(pool, heightAt);
    const mesh = scope.own(renderer.createDynamicMesh(sheet.layout()));
    const pbr = scope.own(renderer.createMaterial({ variant: 2050 }));
    const model = transform();
    const batches: Batch[] = [
      {
        surface: "custom",
        mesh,
        pbr,
        transparent: true,
        castShadow: false,
        instances: [{ model }],
      },
    ];
    let state = counters(),
      closed = false;
    let last: number[] = [];
    const empty: readonly Batch[] = [];
    function clear() {
      path.clear();
      state = counters();
      last = [];
    }
    scope.defer(() => {
      clear();
      closed = true;
      sheet.vertices = new Float32Array(0);
    });
    function update(
      eye: Vec3,
      time: number,
      vehicle?: WakeVehicle,
      reset = false,
    ): readonly Batch[] {
      if (closed) throw Error("Wake closed");
      if (
        eye.length !== 3 ||
        !eye.every(Number.isFinite) ||
        !Number.isSafeInteger(Math.floor(time * 60))
      )
        throw RangeError("Invalid wake time or camera");
      if (!vehicle) {
        if (last.length) clear();
        return empty;
      }
      const key = signature(eye, time, vehicle);
      if (!reset && key.every((n, i) => n === last[i])) return state.quads ? batches : empty;
      const range = Math.hypot(...delta(eye, vehicle.position));
      if (range >= 480) {
        if (last.length) clear();
        return empty;
      }
      const { now, partial } = path.advance(vehicle, time, reset);
      state = counters();
      sheet.begin(vehicle.position, 1 - ramp(245, 480, range));
      downwash(sheet, pool, eye, partial, state, now, heightAt, path.frames.fan);
      pulse(sheet, path.frames.scanner[0], vehicle.scan, heightAt, state);
      path.draw(sheet, eye, now, state);
      jets(sheet, eye, vehicle, path.frames.nozzle, heightAt, state);
      state.quads = sheet.count;
      state.dropped = pool.inspect().dropped;
      if (sheet.count) {
        model.set(vehicle.position, 12);
        mesh.write(sheet.vertices);
      }
      last = key;
      return state.quads ? batches : empty;
    }
    return { update, inspect: () => ({ ...state }) };
  });
}
