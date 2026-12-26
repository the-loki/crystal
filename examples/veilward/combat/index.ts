import type { Plugin } from "@crystal/core";
import type { WardInput } from "../controls/index.ts";
import { bladeContacts } from "./damage.ts";
import { advanceFoes, prepareFoes } from "./foes.ts";
import { accept, advanceKnight, knightEvents, prepareKnight } from "./knight.ts";
import { checkGate, reset, settle } from "./life.ts";
import { clearShots, fly } from "./projectiles.ts";
import { strikes } from "./threats.ts";

import { combatant, fighter, type Turn, ward } from "./world.ts";

export { fighter, startWard, ward } from "./world.ts";

function prepare(step: Turn) {
  const s = step.world.singleton(ward);
  s.tick = step.tick;
  s.previousYaw = s.yaw;
  s.previousPitch = s.pitch;
  step.world.query(fighter).each((_, p) => {
    const { x, y, z, yaw, speed, distance } = p;
    Object.assign(p.previous, { x, y, z, yaw, speed, distance });
  });
  for (const input of step.inputs) {
    if (input.type === "hud") s.hud = !s.hud;
    if (
      input.type === "restart" ||
      input.type === "retry" ||
      (input.type === "start" && s.phase !== "play")
    ) {
      clearShots(step.world);
      reset(step, s, input.type === "retry" && (s.phase === "down" || s.phase === "play"));
    }
    if (s.phase === "play") accept(step, s, input);
  }
  if (s.phase !== "play") return;
  s.elapsed += step.dt;
  if (step.tick >= s.expires) s.message = "";
  const hero = combatant(step.world, s.hero);
  checkGate(step, s, hero);
  prepareKnight(step, s, hero);
  prepareFoes(step, s, hero);
}
function simulate(step: Turn) {
  const s = step.world.singleton(ward);
  if (s.phase !== "play") return;
  const hero = combatant(step.world, s.hero);
  knightEvents(step, s, hero);
  advanceKnight(step, s, hero);
  advanceFoes(step, s, hero);
  checkGate(step, s, hero);
  bladeContacts(step, s, hero);
  fly(step, s, hero);
  strikes(step, s, hero);
  settle(step, s, hero);
  if (s.phase !== "play") clearShots(step.world);
}
export const battle: Plugin<WardInput> = {
  name: "veilward.battle",
  requires: ["abilities"],
  systems: [
    { phase: "input", run: prepare },
    { phase: "update", run: simulate },
  ],
};
