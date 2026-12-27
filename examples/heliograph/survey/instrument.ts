import type { Vec3 } from "@crystal/geometry";
import { liftTravel, stoppingDistance } from "../flight/guidance.ts";
import { type Flight, wrap } from "../flight/state.ts";
import { convoy, corridor, gauge, lock, prism, sounder, spillway, transect } from "./fieldwork.ts";
import { bearing } from "./route.ts";
import { type Journal, selectedTrial } from "./trials.ts";

export function instrument(j: Journal, f: Flight, at: Vec3, locked: boolean) {
  if (j.stage !== "hold" || j.seals[j.selected] || f.crashed) return;
  const task = selectedTrial(j);
  switch (task?.id) {
    case "transect": {
      const { along, across } = corridor(transect, at);
      const cue = along >= sounder.start && !j.entry ? "retry" : "boost";
      return { id: task.id, along, across, remaining: sounder.end - along, cue } as const;
    }
    case "spillway": {
      const { along, across } = corridor(spillway, at);
      const stop = along + stoppingDistance(f.speed) * Math.cos(f.heading - task.heading);
      const missed = along >= lock.gate && !j.entry;
      const cue =
        missed || stop > lock.end
          ? "retry"
          : stop < lock.start
            ? "thrust"
            : f.speed < 2
              ? "hover"
              : "brake";
      return { id: task.id, along, across, stop, brakeIn: lock.start - stop, cue } as const;
    }
    case "convoy": {
      const subject = j.subject;
      if (!subject) return;
      const turn = wrap(bearing(at, subject) - f.heading);
      const off = drift(at, convoy.approach) > 90 || Math.abs(at[1] - convoy.approach[1]) >= 48;
      const cue = locked
        ? "scan"
        : off
          ? "retry"
          : Math.abs(turn) < 0.084
            ? "hover"
            : turn < 0
              ? "left"
              : "right";
      return { id: task.id, subject, turn, cue } as const;
    }
    case "prism": {
      const level = gauge[j.exposures];
      if (level === undefined) return;
      const rest = at[1] + liftTravel(f.climb);
      const turn = wrap(bearing(at, prism.position) - f.heading);
      const cue = locked
        ? "scan"
        : drift(at, prism.approach) > 25
          ? "retry"
          : Math.abs(turn) >= 0.245
            ? turn < 0
              ? "left"
              : "right"
            : rest > level + 5
              ? "descend"
              : rest < level - 5
                ? "climb"
                : "level";
      return { id: task.id, turn, level, rest, samples: j.exposures, cue } as const;
    }
  }
}
function drift(a: Vec3, b: Vec3) {
  return Math.hypot(a[0] - b[0], a[2] - b[2]);
}

export type Instrument = NonNullable<ReturnType<typeof instrument>>;
