import { shell } from "./body.ts";
import { cabin } from "./cabin.ts";
import { doors } from "./doors.ts";
import { nose } from "./front.ts";
import { Kit } from "./kit.ts";
import { tail } from "./rear.ts";
import { wheels } from "./wheels.ts";
import { spoiler } from "./wing.ts";
export function geometry(hero: boolean) {
  const kit = new Kit(hero);
  shell(kit);
  cabin(kit);
  tail(kit);
  spoiler(kit);
  nose(kit);
  doors(kit);
  wheels(kit);
  return kit.build();
}
