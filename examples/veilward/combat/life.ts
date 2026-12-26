import { adjust, changeState } from "@crystal/abilities";
import type { World } from "@crystal/core";
import { interrupt } from "./damage.ts";
import {
  announce,
  type Combatant,
  combatant,
  type Encounter,
  encounter,
  fighter,
  impact,
  position,
  resetActors,
  sound,
  type Turn,
} from "./world.ts";

export function reset(step: Turn, s: Encounter, retry: boolean) {
  const { hero, foes, hud, revision, elapsed, best, parries, rolls, bursts } = s;
  const deaths = s.deaths + Number(retry && s.phase === "play");
  const from = retry ? (s.spanClear >= 0 ? 5 : s.courtClear >= 0 ? 4 : 0) : 0;
  Object.assign(s, encounter(hero, foes), {
    hud,
    revision: revision + 1,
    phase: "play",
    tick: step.tick,
    entered: step.tick,
    ...(retry && { elapsed, best, deaths, parries, rolls, bursts }),
  });
  resetActors(step.world, s);
  if (from) resume(step.world, s, from);
  announce(s, from ? "SHRINE RESTORED" : "REACH THE COURT OF ECHOES", 154);
  sound(step, "start");
}

function resume(world: World, s: Encounter, from: number) {
  const at = from === 5 ? 33.92 : 17.38;
  const p = world.require(s.hero, fighter);
  p.z = p.previous.z = at;
  s.kills = from;
  s.stage = from === 5 ? "heart" : "bridge";
  s.courtClear = 0;
  if (from === 5) s.spanClear = 0;
  for (const id of s.foes.slice(0, from)) {
    const target = combatant(world, id);
    target.body.dead = 0;
    target.kit.state = "fallen";
    target.kit.resources.health = 0;
  }
}

export function checkGate(step: Turn, s: Encounter, p: Combatant) {
  const { body } = p;
  if (s.stage === "approach" && body.z >= -14) {
    s.stage = "court";
    s.entered = s.tick;
    announce(s, "BREAK THE FOUR SENTINELS", 108);
    sound(step, "charge");
  }
  if (s.stage === "court") body.z = Math.min(body.z, 15.38);
  if (s.stage === "bridge") body.z = Math.min(body.z, 32.08);
  if (s.stage === "heart" && body.z >= 36.12) {
    s.stage = "warden";
    s.entered = s.tick;
    announce(s, "THE LAST TIMEKEEPER", 112);
    sound(step, "awaken");
  }
}

function checkpoint(step: Turn, s: Encounter, p: Combatant) {
  const dead = (id: number) => step.world.require(id, fighter).dead >= 0;
  const court = s.stage === "court" && s.foes.slice(0, 4).every(dead);
  const bridge = s.stage === "bridge" && dead(s.foes[4]);
  if (!court && !bridge) return;
  if (bridge) {
    s.spanClear = step.tick;
    s.stage = "heart";
    announce(s, "INNER SHRINE  /  THE WARDEN WAITS", 157);
  } else {
    s.courtClear = step.tick;
    s.stage = "bridge";
    announce(s, "SEAL BROKEN  /  CROSS THE BRIDGE", 150);
  }
  s.entered = s.tick;
  adjust(p.kit, "health", bridge ? 32 : 22);
  adjust(p.kit, "stamina", 60);
  sound(step, "checkpoint");
}

export function settle(step: Turn, s: Encounter, hero: Combatant) {
  checkpoint(step, s, hero);
  const boss = step.world.require(s.foes[5], fighter);
  if (boss.dead >= 0) {
    s.phase = "victory";
    s.ended = s.tick;
    s.target = undefined;
    step.events.emit(impact, { kind: "victory", position: position(boss, 1.6) });
    sound(step, "victory");
  } else if (hero.kit.resources.health <= 0) {
    s.phase = "down";
    s.ended = s.tick;
    s.deaths++;
    hero.body.dead = step.tick;
    interrupt(step, hero, 0);
    changeState(step, hero.id, "fallen");
    sound(step, "down");
  }
}
