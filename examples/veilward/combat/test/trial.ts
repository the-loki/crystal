import { abilitySystem } from "@crystal/abilities";
import { Game } from "@crystal/core";
import type { WardInput } from "../../controls/index.ts";
import type { CombatHit } from "../../fx/types.ts";
import { battle, startWard } from "../index.ts";
import { combatant, impact } from "../world.ts";

export async function trial() {
  const game = new Game<WardInput>({ hz: 60, seed: 47 });
  const s = startWard(game.world);
  const hits: CombatHit[] = [];
  game
    .use(abilitySystem<WardInput>(() => undefined))
    .use(battle)
    .use({
      name: "test",
      systems: [
        {
          phase: "late",
          run: ({ events }) => {
            for (const { value } of events.read(impact)) hits.push(value);
          },
        },
      ],
    });
  game.send({ type: "start" });
  await game.step();
  return {
    game,
    s,
    hits,
    hero: combatant(game.world, s.hero),
    foes: s.foes.map((id) => combatant(game.world, id)),
  };
}
