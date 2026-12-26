import { loadout, type Skill } from "@crystal/abilities";

export const blades = ["attack1", "attack2", "attack3"] as const;

function windup(duration: number, when: number): Skill {
  const start = Math.round(duration * when);
  return { duration, windows: [{ tag: "impact", start, end: start + 1 }] };
}
export function swordbearer() {
  return loadout({
    state: "alive",
    resources: { health: 100, energy: 0, stamina: 100, flasks: 3 },
    limits: { health: 100, energy: 100, stamina: 100, flasks: 3 },
    skills: {
      attack1: windup(31, 0.55),
      attack2: windup(33, 0.55),
      attack3: windup(46, 0.55),
      parry: {
        duration: 34,
        cooldown: 37,
        grants: ["guarding"],
        interrupts: blades,
        windows: [{ tag: "perfect", start: 0, end: 14 }],
      },
      dodge: {
        duration: 35,
        cooldown: 42,
        interrupts: [...blades, "parry"],
        cost: { stamina: 25 },
        windows: [{ tag: "evading", start: 2, end: 25 }],
      },
      jump: { duration: 56, cooldown: 62, cost: { stamina: 10 } },
      heal: { ...windup(62, 0.58), cost: { flasks: 1 } },
      burst: {
        ...windup(72, 0.51),
        cost: { energy: 100 },
        interrupts: [...blades, "parry"],
        grants: ["evading"],
      },
    },
  });
}
const attacks = {
  strike: windup(60, 0.56),
  shoot: windup(83, 0.6),
  sweep: windup(76, 0.59),
  slam: windup(97, 0.62),
  storm: windup(102, 0.65),
  awaken: { duration: 118 },
};
export function adversary(slot: number) {
  const health = slot === 5 ? 1700 : slot >= 3 ? 94 : 126;
  const { strike, shoot, sweep, slam, storm, awaken } = attacks;
  const skills: Record<string, Skill> =
    slot === 5 ? { sweep, slam, storm, awaken } : slot >= 3 ? { shoot } : { strike };
  return loadout({ state: "alive", resources: { health }, limits: { health }, skills });
}
