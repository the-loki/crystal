import type { Vec3 } from "@crystal/geometry";
import type { HeightAt } from "../flight/terrain.ts";
import { aim, bearing, distance, itinerary, routeLength } from "./route.ts";
import type { Mission } from "./state.ts";
import { selectedTrial } from "./trials.ts";

export function navigation(s: Mission, at: Vec3, heightAt: HeightAt) {
  const node = destination(s, heightAt);
  if (!node) return;
  const task = selectedTrial(s.journal);
  const current = itinerary[s.leg];
  const free = s.phase === "roam";
  const end = free ? node : current.target;
  const range = distance(at, node);
  return {
    waypoint: { position: node, heading: bearing(at, node), range },
    target: {
      station: free ? (task?.id ?? "pin") : current.key,
      code: free ? (task?.code ?? "PIN") : current.code,
      position: end,
      range: free ? range : distance(at, end),
      remaining: range + (free ? 0 : routeLength(s.leg, s.node + 1)),
    },
  };
}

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
