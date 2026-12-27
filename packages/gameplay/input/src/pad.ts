import type { Nullable } from "@crystal/core";
import type { Control } from "./index.ts";

export interface PadSample {
  readonly index: number;
  readonly connected?: boolean;
  readonly buttons: readonly { readonly pressed: boolean }[];
  readonly axes: readonly number[];
}

export type Pads = readonly Nullable<PadSample>[];

export function scan(
  pads: Pads,
  deadZone: number,
  write: (index: number, control: Control, value: number) => void,
) {
  for (const pad of pads) {
    if (!pad || pad.connected === false) continue;
    for (const [i, button] of pad.buttons.entries())
      if (button.pressed) write(pad.index, `button:${i}`, 1);
    for (const [i, axis] of pad.axes.entries()) {
      if (!Number.isFinite(axis)) continue;
      const magnitude = Math.min(1, Math.abs(axis));
      if (magnitude <= deadZone) continue;
      write(pad.index, `axis:${i}${axis < 0 ? "-" : "+"}`, (magnitude - deadZone) / (1 - deadZone));
    }
  }
}
