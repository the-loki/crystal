import type { Mission, SurveyInput } from "../survey/state.ts";
import { ids, type Spot, viewOf } from "./views.ts";

export const tourActions = ["tour", "lastView", "nextView"] as const;
export type TourInput =
  | { type: (typeof tourActions)[number] }
  | { type: "view"; id: Spot; progress?: number; playing?: boolean };

export interface Tour {
  id: Spot;
  frame: number;
  playing: boolean;
  lighting: boolean;
}

function open(s: Mission, id: Spot, progress = 0, playing = true) {
  const { frames } = viewOf(id);
  if (!s.tour) s.hud = true;
  s.tour = {
    id,
    frame: Math.round(frames * progress),
    playing,
    lighting: s.tour?.lighting ?? true,
  };
  s.map = false;
  s.cut++;
}

function close(s: Mission) {
  if (!s.tour) return;
  s.tour = undefined;
  s.hud = true;
  s.cut++;
}

function move(s: Mission, t: Tour, offset: number) {
  const i = (ids.indexOf(t.id) + offset + ids.length) % ids.length;
  open(s, ids[i], 0, t.playing);
}

export function rollFilm(s: Mission) {
  const tour = s.tour;
  if (!tour?.playing) return;
  if (++tour.frame >= viewOf(tour.id).frames) move(s, tour, 1);
}

export function direct(s: Mission, input: SurveyInput) {
  if (s.phase !== "dock" && s.phase !== "report") return false;
  const tour = s.tour;
  switch (input.type) {
    case "view":
      open(s, input.id, input.progress, input.playing);
      return true;
    case "tour":
      if (tour) close(s);
      else open(s, ids[0]);
      return true;
    case "nextView":
    case "lastView":
      if (tour) move(s, tour, input.type === "nextView" ? 1 : -1);
      return true;
  }
  if (!tour) return false;
  switch (input.type) {
    case "scan":
      if (input.down) tour.playing = !tour.playing;
      return true;
    case "sun":
      tour.lighting = false;
      break;
    case "map":
    case "launch":
    case "roam":
    case "track":
    case "guide":
    case "jump":
      close(s);
      break;
    case "axes":
      if (input.thrust > 0.1 || input.boost || input.lift > 0.1) close(s);
      break;
  }
  return false;
}
