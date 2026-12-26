import type { Rect, Sprite } from "@crystal/2d";
import type { Optional } from "@crystal/core";
import { contains, type Placed, place, type UINode } from "./layout.ts";
import type { TextAtlas } from "./text.ts";

export type { UINode, UIStyle } from "./layout.ts";
export { TextAtlas, type TextStyle } from "./text.ts";

export class UI {
  #nodes = new Map<string, Placed>();
  #controls: Placed[] = [];
  #focusOrder: string[] = [];
  #focused: Optional<string>;
  #hovered: Optional<string>;
  #pressed: Optional<string>;

  get focused() {
    return this.#focused;
  }
  get hovered() {
    return this.#hovered;
  }
  get pressed() {
    return this.#pressed;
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
    this.#pressed = keep(this.#pressed);
    this.#hovered = keep(this.#hovered);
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

  focus(id?: string) {
    this.#focused = id && this.#focusOrder.includes(id) ? id : undefined;
  }

  key(key: string, shift = false): Optional<string> {
    if (key === "Enter" || key === " ") return this.#focused;
    if (key === "Escape") this.focus();
    const total = this.#focusOrder.length;
    if (key === "Tab" && total) {
      const index = this.#focused ? this.#focusOrder.indexOf(this.#focused) : shift ? 0 : -1;
      this.#focused = this.#focusOrder[(index + (shift ? -1 : 1) + total) % total];
    }
  }

  pointer(type: "down" | "move" | "up" | "cancel", x: number, y: number): Optional<string> {
    this.#hovered = type === "cancel" ? undefined : this.hit(x, y);
    if (type === "down") {
      this.#focused = this.#hovered;
      this.#pressed = this.#hovered;
    }
    if (type === "up" || type === "cancel") {
      const action = this.#pressed === this.#hovered ? this.#pressed : undefined;
      this.#pressed = undefined;
      return action;
    }
  }

  sprites(atlas?: TextAtlas, layer = 0): Sprite[] {
    const output: Sprite[] = [];
    for (const { node, rect, visible, disabled } of this.#nodes.values()) {
      if (!visible) continue;
      const hover = node.id === this.#hovered;
      const style = {
        ...node,
        ...(hover ? node.hover : undefined),
        ...(node.id === this.#focused ? node.focus : undefined),
        ...(hover && node.id === this.#pressed ? node.pressed : undefined),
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
