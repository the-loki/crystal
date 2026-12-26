import type { Plugin } from "@crystal/core";
import type { WardInput } from "../controls/index.ts";
import { accept, advanceKnight, knightEvents, prepareKnight } from "./knight.ts";
import {
  agent,
  announce,
  type Encounter,
  encounter,
  fighter,
  resetActors,
  sound,
  type Turn,
  ward,
} from "./world.ts";

export { fighter, startWard, ward } from "./world.ts";

function reset(step: Turn, s: Encounter) {
  const { hero, foes, hud, revision } = s;
  Object.assign(s, encounter(hero, foes), {
    hud,
    revision: revision + 1,
    phase: "play",
    tick: step.tick,
  });
  resetActors(step.world, s);
  announce(s, "REACH THE COURT OF ECHOES", 154);
  sound(step, "start");
}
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
    )
      reset(step, s);
    if (s.phase === "play") accept(step, s, input);
  }
  if (s.phase !== "play") return;
  s.elapsed += step.dt;
  if (step.tick >= s.expires) s.message = "";
  prepareKnight(step, s, agent(step.world, s.hero));
}
function simulate(step: Turn) {
  const s = step.world.singleton(ward);
  if (s.phase !== "play") return;
  const hero = agent(step.world, s.hero);
  knightEvents(step, s, hero);
  advanceKnight(step, s, hero);
}
export const battle: Plugin<WardInput> = {
  name: "veilward.battle",
  requires: ["abilities"],
  systems: [
    { phase: "input", run: prepare },
    { phase: "update", run: simulate },
  ],
};
