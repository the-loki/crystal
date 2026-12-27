import { event, type StepEvents } from "@crystal/core";
import type { Mission } from "./state.ts";

export const selectors = ["resolution", "fog", "ao", "bloom", "exposure"] as const;
export const scopeActions = ["scope", "previous", "next", "divide", ...selectors] as const;
export type ScopeAction = (typeof scopeActions)[number];
export const scopeCommand = event<Exclude<ScopeAction, "scope">>("survey.optics");

export function optics(s: Mission, events: StepEvents, input: string) {
  if (input === "scope") {
    s.scope = !s.scope;
    s.map = false;
    s.hud = true;
    return true;
  }
  if (s.scope)
    for (const action of scopeActions) {
      if (action !== "scope" && input === action) {
        events.emit(scopeCommand, action);
        return true;
      }
    }
  return false;
}
