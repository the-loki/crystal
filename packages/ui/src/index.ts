import type { Rect, Sprite } from "@crystal/2d";
import type { Optional } from "@crystal/core";
import { contains, type Placed, place, type UINode } from "./layout.ts";
import type { TextAtlas } from "./text.ts";

export type { UINode, UIStyle } from "./layout.ts";
export { digits, TextAtlas, type TextStyle } from "./text.ts";

export function damp(current: number, target: number, dt: number, halfLife: number) {
  if (!(halfLife > 0 && dt >= 0 && Number.isFinite(current + target + dt + halfLife)))
    throw RangeError("Invalid transition");
  return current + (target - current) * (1 - 2 ** (-dt / halfLife));
}

export class UI {
  #nodes = new Map<string, Placed>();
  #controls: Placed[] = [];
  #focusOrder: string[] = [];
  #focused: Optional<string>;
  #pointers = new Map<number, { down: Optional<string>; over: Optional<string> }>();

  get focused() {
    return this.#focused;
  }
  get hovered() {
    for (const p of this.#pointers.values()) if (p.over) return p.over;
    return undefined;
  }
  get pressed() {
    for (const p of this.#pointers.values()) if (p.down) return p.down;
    return undefined;
  }
  layout(root: UINode, viewport: Rect) {
    this.#nodes = place(root, viewport);
    this.#controls = [...this.#nodes.values()].filter(
      (entry) => entry.node.interactive && entry.visible,
    );
    this.#focusOrder = this.#controls
      .filter((entry) => !entry.disabled)
      .map((entry) => entry.node.id);
    const keep = (id: Optional<string>) => (id && this.#focusOrder.includes(id) ? id : undefined);
    this.#focused = keep(this.#focused);
    for (const [id, p] of this.#pointers) {
      p.down = keep(p.down);
      p.over = keep(p.over);
      if (!p.down && !p.over) this.#pointers.delete(id);
    }
  }
  hit(x: number, y: number): Optional<string> {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    const control = this.#controls.findLast((entry) => contains(entry, x, y));
    return control?.disabled ? undefined : control?.node.id;
  }
  bounds(id: string): Optional<Rect> {
    const box = this.#nodes.get(id);
    if (box) return { ...box.rect };
  }
  canActivate(id: string) {
    const item = this.#nodes.get(id);
    return !!(item?.visible && item.node.interactive && !item.disabled);
  }

  *entries() {
    for (const { node, parent, visible, disabled } of this.#nodes.values()) {
      if (!visible) continue;
      yield {
        id: node.id,
        parent,
        label: node.label,
        bounds: { ...visible },
        interactive: !!node.interactive,
        disabled,
        focused: node.id === this.#focused,
      };
    }
  }

  focus(id?: string) {
    this.#focused = id && this.#focusOrder.includes(id) ? id : undefined;
  }

  #move(horizontal: boolean, sign: number) {
    const current = this.#focused ? this.#nodes.get(this.#focused)?.visible : undefined;
    if (!current) {
      this.#focused = this.#focusOrder[0];
      return;
    }
    const x = current.x + current.width / 2,
      y = current.y + current.height / 2;
    let best = Infinity;
    for (const { visible: rect, node, disabled } of this.#controls) {
      if (!rect || disabled) continue;
      const dx = rect.x + rect.width / 2 - x,
        dy = rect.y + rect.height / 2 - y;
      const distance = sign * (horizontal ? dx : dy);
      if (distance <= 0) continue;
      const side = horizontal ? dy : dx;
      const score = distance * distance + 4 * side * side;
      if (score < best) {
        best = score;
        this.#focused = node.id;
      }
    }
  }

  key(key: string, shift = false): Optional<string> {
    if (key === "ArrowLeft" || key === "ArrowRight") this.#move(true, key === "ArrowLeft" ? -1 : 1);
    if (key === "ArrowUp" || key === "ArrowDown") this.#move(false, key === "ArrowUp" ? -1 : 1);
    if (key === "Enter" || key === " ") return this.#focused;
    if (key === "Escape") this.focus();
    const total = this.#focusOrder.length;
    if (key === "Tab" && total) {
      const index = this.#focused ? this.#focusOrder.indexOf(this.#focused) : shift ? 0 : -1;
      this.#focused = this.#focusOrder[(index + (shift ? -1 : 1) + total) % total];
    }
  }

  pointer(type: "down" | "move" | "up" | "cancel", x: number, y: number, id = 0): Optional<string> {
    const p = this.#pointers.get(id) ?? { down: undefined, over: undefined };
    p.over = type === "cancel" ? undefined : this.hit(x, y);
    if (type === "down") this.#focused = p.down = p.over;
    const action = type === "up" && p.down === p.over ? p.over : undefined;
    if (type === "up" || type === "cancel") p.down = undefined;
    if (p.down || (id === 0 && p.over)) this.#pointers.set(id, p);
    else this.#pointers.delete(id);
    return action;
  }

  sprites(atlas?: TextAtlas, layer = 0): Sprite[] {
    const output: Sprite[] = [];
    for (const { node, rect, visible, disabled } of this.#nodes.values()) {
      if (!visible) continue;
      let hover = false,
        pressed = false;
      for (const p of this.#pointers.values()) {
        if (node.id !== p.over) continue;
        hover = true;
        if (node.id === p.down) pressed = true;
      }
      const style = {
        ...node,
        ...(hover ? node.hover : undefined),
        ...(node.id === this.#focused ? node.focus : undefined),
        ...(pressed ? node.pressed : undefined),
        ...(disabled ? node.inactive : undefined),
      };
      if (style.fill || style.stroke) {
        output.push({
          ...rect,
          clip: { ...visible },
          layer,
          color: style.fill ?? [0, 0, 0, 0],
          radius: node.radius ?? 0,
          opacity: style.opacity ?? 1,
          ...(style.stroke ? { stroke: style.stroke, strokeWidth: style.strokeWidth ?? 1 } : {}),
        });
      }
      if (node.label) {
        if (!atlas) throw new Error("Labels require a text atlas.");
        const align = node.text?.align ?? "center";
        const offset = align === "left" ? 0 : align === "right" ? rect.width : rect.width / 2;
        const label = atlas.label(node.label, rect.x + offset, rect.y, { ...node.text, align });
        label.y += (rect.height - label.height) / 2;
        label.layer = layer;
        label.clip = { ...visible };
        label.opacity = style.opacity ?? 1;
        output.push(label);
      }
    }
    return output;
  }
}
