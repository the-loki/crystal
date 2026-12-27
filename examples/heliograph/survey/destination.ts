import type { Vec3 } from "@crystal/geometry";
import type { HeightAt } from "../flight/terrain.ts";
import { aim } from "./route.ts";
import type { Mission } from "./state.ts";
import { selectedTrial } from "./trials.ts";

export function destination(s: Mission, heightAt: HeightAt) {
  const task = selectedTrial(s.journal);
  if (task) {
    if (s.journal.stage !== "hold") return task.approach;
    if (task.id === "convoy" && s.journal.subject) return s.journal.subject;
    if (task.id === "eastport") return [8224, 104, -2016] as const;
    return task.position;
  }
  if (s.phase !== "roam") return aim(s.leg, s.node);
  if (s.marker) {
    const { x, z } = s.marker;
    return [x, Math.max(0, heightAt(x, z)) + 32, z] satisfies Vec3;
  }
}
