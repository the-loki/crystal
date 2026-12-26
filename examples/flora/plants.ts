import { broad, cypress, shrub } from "./crowns.ts";
import { fern, palm } from "./fronds.ts";
import { grass, ivy, lavender, moss } from "./ground.ts";
import { type Level, Model, type Species } from "./mesh.ts";

const species: Record<Species, (m: Model) => void> = {
  pine: (m) => broad(m, false),
  banyan: (m) => broad(m, true),
  cypress,
  shrub,
  palm,
  fern,
  ivy,
  moss,
  lavender,
  grass,
};
export function grow(kind: Species, level: Level, seed: number, mapped: boolean) {
  const m = new Model(level, seed, mapped);
  species[kind](m);
  return m.finish(kind);
}
