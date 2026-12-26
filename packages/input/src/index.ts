import type { Optional } from "@crystal/core";
import { type Pads, scan } from "./pad.ts";

export { type BrowserOptions, bindInput } from "./browser.ts";
export type { PadSample, Pads } from "./pad.ts";
export type Control =
  | `key:${string}`
  | `mouse:${number}`
  | `zone:${string}`
  | `button:${number}`
  | `axis:${number}${"+" | "-"}`;

export interface Action<A extends string> {
  action: A;
  down: boolean;
  value: number;
}

export interface Binding<A extends string> {
  control: Control;
  action: A;
  threshold?: number;
  holdTicks?: number;
}

export interface Context<A extends string> {
  name: string;
  priority?: number;
  enabled?: boolean;
  exclusive?: boolean;
  bindings: readonly Binding<A>[];
}

interface Layer<A extends string> {
  name: string;
  priority: number;
  enabled: boolean;
  exclusive: boolean;
  bindings: Map<Control, Binding<A>>;
}

interface Held<A extends string> {
  control: Control;
  binding: Optional<Binding<A>>;
  pad: Optional<number>;
  since: number;
  value: number;
}

function compile<A extends string>(items: readonly Binding<A>[]) {
  const bindings = new Map<Control, Binding<A>>();
  for (const item of items) {
    if (bindings.has(item.control)) throw Error("Duplicate input binding");
    const { holdTicks = 0, threshold = 1 } = item;
    if (!Number.isSafeInteger(holdTicks) || holdTicks < 0 || !(threshold > 0 && threshold <= 1))
      throw RangeError("Invalid hold or threshold");
    bindings.set(item.control, { ...item });
  }
  return bindings;
}

export class InputMap<A extends string> {
  readonly #emit: (event: Action<A>) => void;
  readonly #deadZone: number;
  readonly #layers: Layer<A>[] = [];
  readonly #held = new Map<string, Held<A>>();
  #values = new Map<A, number>();
  #tick = 0;

  constructor(emit: (event: Action<A>) => void, { deadZone = 0.2 } = {}) {
    if (!Number.isFinite(deadZone) || deadZone < 0 || deadZone >= 1)
      throw RangeError("Invalid gamepad dead zone");
    this.#emit = emit;
    this.#deadZone = deadZone;
  }

  add({ name, priority = 0, enabled = true, exclusive = false, bindings }: Context<A>) {
    if (!name.trim() || this.#layers.some((c) => c.name === name))
      throw Error("Invalid or duplicate input context");
    if (!Number.isFinite(priority)) throw RangeError("Invalid input priority");
    this.#layers.unshift({ name, priority, enabled, exclusive, bindings: compile(bindings) });
    this.#layers.sort((a, b) => b.priority - a.priority);
    this.#refresh();
    return this;
  }

  #layer(name: string) {
    const layer = this.#layers.find((item) => item.name === name);
    if (!layer) throw Error("Unknown input context");
    return layer;
  }

  remove(name: string) {
    const layer = this.#layer(name);
    this.#layers.splice(this.#layers.indexOf(layer), 1);
    this.#refresh();
  }

  enable(name: string, on: boolean) {
    const layer = this.#layer(name);
    if (layer.enabled === on) return;
    layer.enabled = on;
    this.#refresh();
  }

  rebind(name: string, from: Control, to: Control) {
    const bindings = this.#layer(name).bindings;
    const item = bindings.get(from);
    if (!item) throw Error("Unknown input binding");
    if (from === to) return;
    if (bindings.has(to)) throw Error("Control already bound");
    bindings.delete(from);
    bindings.set(to, { ...item, control: to });
    this.#refresh();
  }

  #resolve(control: Control) {
    for (const layer of this.#layers) {
      if (!layer.enabled) continue;
      const binding = layer.bindings.get(control);
      if (binding || layer.exclusive) return binding;
    }
  }

  accepts(control: Control) {
    return !!this.#resolve(control);
  }

  #refresh() {
    for (const held of this.#held.values()) {
      if (held.binding !== this.#resolve(held.control)) held.binding = undefined;
    }
    this.#flush();
  }

  #write(source: string, control: Control, value: number, pad?: number) {
    const previous = this.#held.get(source);
    const held =
      previous?.control === control
        ? previous
        : { control, binding: this.#resolve(control), pad, since: this.#tick, value };
    const threshold = held.binding?.threshold;
    if (threshold !== undefined && value < threshold) {
      this.#held.delete(source);
      return;
    }
    held.value = threshold === undefined ? value : 1;
    this.#held.set(source, held);
  }

  press(control: Control, source: string = control) {
    if (!this.accepts(control)) return false;
    this.#write(source, control, 1);
    this.#flush();
    return true;
  }

  release(source: string) {
    if (this.#held.delete(source)) this.#flush();
  }

  sample(tick: number, pads?: Pads) {
    if (!Number.isSafeInteger(tick) || tick < this.#tick)
      throw RangeError("Input tick must be monotonic");
    this.#tick = tick;
    if (pads) this.#scan(pads);
    this.#flush();
  }

  #scan(pads: Pads) {
    if (!this.#held.size && !pads.length) return;
    const seen = new Set<string>();
    scan(pads, this.#deadZone, (slot, control, value) => {
      const key = `pad:${slot}:${control}`;
      seen.add(key);
      this.#write(key, control, value, slot);
    });
    for (const [source, item] of this.#held)
      if (item.pad !== undefined && !seen.has(source)) this.#held.delete(source);
  }

  disconnect(index: number) {
    for (const [source, item] of this.#held) if (item.pad === index) this.#held.delete(source);
    this.#flush();
  }

  cancel() {
    for (const [source, item] of this.#held) {
      if (item.pad === undefined) this.#held.delete(source);
      else item.binding = undefined;
    }
    this.#flush();
  }

  reset(notify = true) {
    this.#held.clear();
    if (notify) this.#flush();
    else this.#values.clear();
  }

  #flush() {
    if (!this.#held.size && !this.#values.size) return;
    const next = new Map<A, number>();
    for (const { binding, since, value } of this.#held.values()) {
      if (!binding || this.#tick - since < (binding.holdTicks ?? 0)) continue;
      next.set(binding.action, Math.max(value, next.get(binding.action) ?? 0));
    }
    const previous = this.#values;
    this.#values = next;
    for (const action of previous.keys())
      if (!next.has(action)) this.#emit({ action, value: 0, down: false });
    for (const [action, value] of next)
      if (previous.get(action) !== value) this.#emit({ action, value, down: true });
  }
}
