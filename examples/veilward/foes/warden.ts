import { breast, crown } from "./crown.ts";
import { frame } from "./frame.ts";
import { claw, shoulder, sunWheel, warAxe, wingBlade } from "./relics.ts";

export function wardenModel() {
  return {
    ...frame(true),
    head: crown(),
    chest: breast(),
    pads: shoulder(),
    halo: sunWheel(),
    wings: wingBlade(),
    off: claw(),
    blade: warAxe(),
  };
}
