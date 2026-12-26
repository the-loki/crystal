import type { Optional } from "@crystal/core";
import type { Vec3 } from "@crystal/geometry";
import type { Light } from "@crystal/lights";
import type { Memory } from "@crystal/resources";
import { foeSpecs } from "../foes/pose.ts";
import { heroSockets } from "../hero/pose.ts";
import { enemyCaster } from "./charge.ts";
import { Dash } from "./dash.ts";
import { eventSample, type Impact, impact } from "./impact.ts";
import { clamp, jade } from "./light.ts";
import { type Factory, GlowMesh } from "./mesh.ts";
import { comet } from "./projectiles.ts";
import { restoreDial } from "./relic.ts";
import { Ribbon } from "./ribbon.ts";
import { prime } from "./sigil.ts";
import type { CombatProjectile, CombatStep, CombatWarning } from "./types.ts";
import { warning } from "./warning.ts";

export { combatSurfaceWGSL } from "./surface.ts";
export type { CombatHit, CombatProjectile, CombatStep, CombatWarning } from "./types.ts";

export function createCombatFX(
  renderer: Factory,
  { memory, groundY = 0 }: { device?: GPUDevice; memory?: Memory; groundY?: number } = {},
) {
  const mesh = new GlowMesh(renderer, memory);
  let closed = false;
  const shots: CombatProjectile[] = [];
  const warnings: CombatWarning[] = [];
  let hits: Impact[] = [];
  let last = -Infinity;
  const { stats } = mesh;
  const sword = new Ribbon();
  let charging: Optional<{ position: Vec3; phase: number }>;
  const dash = new Dash();
  const enemies = foeSpecs.map((_, i) => enemyCaster(i));
  function step(input: CombatStep) {
    if (closed) throw Error("Combat effects have been disposed");
    if (input.time < last) reset();
    last = input.time;
    dash.sample(input.hero, last);
    for (const [i, e] of enemies.entries()) {
      if (input.foes[i]) e.step(last, input.foes[i]);
      else e.reset();
    }
    const { action, phase = 0, weight = 1 } = input.hero;
    charging =
      String(action) === "burst" && phase > 0 && phase < 0.51
        ? { position: [...input.hero.position], phase }
        : undefined;
    if (action?.startsWith("attack")) {
      const { grip, tip } = heroSockets(input.hero);
      const gain = clamp((phase - 0.168) * 6) * clamp((0.932 - phase) * 5) * weight;
      sword.sample(last, action, grip, tip, jade, gain);
    }
    if (hits.length) hits = hits.filter((h) => last - h.started < h.life);
    if (input.hits) {
      stats.rejected += Math.max(0, hits.length + input.hits.length - 40);
      for (let i = Math.max(0, input.hits.length - 40); i < input.hits.length; i++)
        hits.push(eventSample(input.hits[i], last, i));
      if (hits.length > 40) hits.splice(0, hits.length - 40);
      if (input.hits.some((h) => h.kind === "victory")) {
        for (const h of hits)
          if (h.kind === "slam" || h.kind === "lightning")
            h.life = Math.min(h.life, last - h.started + 1.19);
      }
    }
    stats.impacts = hits.length;
    shots.length = warnings.length = 0;
    if (input.projectiles) {
      stats.rejected += Math.max(0, input.projectiles.length - 64);
      for (const p of input.projectiles) {
        if (shots.length === 64) break;
        shots.push({ ...p, position: [...p.position], velocity: [...p.velocity] });
      }
    }
    if (input.warnings) {
      stats.rejected += Math.max(0, input.warnings.length - 12);
      for (const w of input.warnings) {
        if (warnings.length === 12) break;
        warnings.push({ ...w, position: [...w.position] });
      }
    }
  }
  function update(cameraPosition: Vec3, time: number) {
    if (closed) throw Error("Combat effects have been disposed");
    const lights: Light[] = [];
    mesh.begin(cameraPosition);
    for (const w of warnings) warning(mesh, w);
    for (const shot of shots) comet(mesh, shot, time);
    dash.draw(mesh, time);
    sword.render(mesh, time);
    if (charging) prime(mesh, charging.position, charging.phase);
    for (const e of enemies) e.draw(mesh, time);
    for (let i = hits.length - 1; i >= 0; i--) {
      if (stats.quads === stats.capacity) {
        stats.omitted = i + 1;
        break;
      }
      const hit = hits[i];
      impact(mesh, hit, time, groundY);
      const age = time - hit.started;
      if (hit.kind === "victory") restoreDial(mesh, hit, age, lights);
      if (hit.kind === "lightning" && age < 0.44) {
        const [x, , z] = hit.position;
        lights.push({
          type: "point",
          position: [x, groundY + 0.67, z],
          color: hit.stage === 2 ? [0.51, 0.31, 1] : [1, 0.51, 0.16],
          radius: 5.36,
          intensity: 32.2 * hit.power * clamp(1 - age / 0.44) ** 1.48,
        });
      }
    }
    mesh.finish();
    return lights;
  }
  function reset() {
    shots.length = 0;
    warnings.length = 0;
    hits.length = 0;
    stats.impacts = stats.rejected = 0;
    sword.reset();
    charging = undefined;
    dash.reset();
    for (const e of enemies) e.reset();
    last = -Infinity;
    mesh.begin([0, 0, 0]);
    mesh.finish();
  }
  function destroy() {
    if (closed) return;
    closed = true;
    reset();
    mesh.destroy();
  }
  return { batches: mesh.batches, stats, step, update, reset, destroy };
}
