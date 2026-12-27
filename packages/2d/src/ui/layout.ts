import type { Optional } from "@crystal/core";
import { type Color, intersect, type Rect } from "../index.ts";
import type { TextStyle } from "./text.ts";

export interface UIStyle {
  fill?: Color;
  stroke?: Color;
  strokeWidth?: number;
  opacity?: number;
}

export interface UINode extends UIStyle {
  label?: string;
  text?: TextStyle;
  hover?: UIStyle;
  focus?: UIStyle;
  pressed?: UIStyle;
  inactive?: UIStyle;
  id: string;
  interactive?: boolean;
  disabled?: boolean;
  clip?: boolean;
  radius?: number;
  children?: readonly UINode[];
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  grow?: number;
  gap?: number;
  padding?: number;
  direction?: "row" | "column" | "overlay";
  justify?: "start" | "center" | "end" | "between";
  align?: "start" | "center" | "end" | "stretch";
}

export interface Placed {
  node: UINode;
  parent: Optional<string>;
  rect: Rect;
  visible: Optional<Rect>;
  disabled: boolean;
}

function offset(space: number, align = "start") {
  return align === "end" ? space : align === "center" ? space / 2 : 0;
}

function childrenOf(parent: UINode, box: Rect): Rect[] {
  const children = parent.children ?? [];
  const padding = parent.padding ?? 0;
  const x = box.x + padding,
    y = box.y + padding;
  const width = Math.max(0, box.width - 2 * padding),
    height = Math.max(0, box.height - 2 * padding);
  if (parent.direction === "overlay") {
    return children.map((child) => ({
      x: x + (child.x ?? 0) + offset(width - (child.width ?? width), parent.justify),
      y: y + (child.y ?? 0) + offset(height - (child.height ?? height), parent.align),
      width: child.width ?? width,
      height: child.height ?? height,
    }));
  }
  const row = parent.direction === "row";
  const main = row ? "width" : "height",
    cross = row ? "height" : "width";
  const weight = (child: UINode) => child.grow ?? (child[main] === undefined ? 1 : 0);
  const basis = children.reduce((sum, c) => sum + (c[main] ?? 0), 0);
  const total = children.reduce((sum, c) => sum + weight(c), 0);
  const gap = parent.gap ?? 0;
  const free = Math.max(0, (row ? width : height) - basis - gap * (children.length - 1));
  const step =
    gap +
    (!total && parent.justify === "between" && children.length > 1
      ? free / (children.length - 1)
      : 0);
  let cursor = total ? 0 : offset(free, parent.justify);
  return children.map((child) => {
    const length = (child[main] ?? 0) + (total ? (free * weight(child)) / total : 0);
    const size = child[cross] ?? (row ? height : width);
    const shift = offset((row ? height : width) - size, parent.align);
    const left = x + (child.x ?? 0) + (row ? cursor : shift);
    const top = y + (child.y ?? 0) + (row ? shift : cursor);
    cursor += length + step;
    return { x: left, y: top, width: row ? length : size, height: row ? size : length };
  });
}

export function place(root: UINode, viewport: Rect) {
  const nodes = new Map<string, Placed>();
  function visit(
    node: UINode,
    rect: Rect,
    clip: Optional<Rect>,
    parentDisabled = false,
    parent?: string,
  ) {
    if (!node.id || nodes.has(node.id)) throw new Error("Every UI node needs a unique id.");
    const sizes = [rect.width, rect.height, node.padding, node.gap, node.grow, node.radius];
    if (
      !Number.isFinite(rect.x) ||
      !Number.isFinite(rect.y) ||
      sizes.some((n) => n !== undefined && (!Number.isFinite(n) || n < 0))
    )
      throw new RangeError(`Invalid dimensions for ${node.id}.`);
    const visible = clip && intersect(rect, clip);
    const disabled = parentDisabled || node.disabled === true;
    nodes.set(node.id, { node, parent, rect, visible, disabled });
    if (!node.children?.length) return;
    const boxes = childrenOf(node, rect);
    node.children.forEach((child, index) => {
      visit(child, boxes[index], node.clip ? visible : clip, disabled, node.id);
    });
  }
  visit(root, { ...viewport }, viewport);
  return nodes;
}

export function contains({ visible, rect, node }: Placed, x: number, y: number) {
  if (
    !visible ||
    x < visible.x ||
    y < visible.y ||
    x >= visible.x + visible.width ||
    y >= visible.y + visible.height
  )
    return false;
  const r = Math.min(node.radius ?? 0, rect.width / 2, rect.height / 2);
  if (r <= 0) return true;
  const dx = Math.max(rect.x + r - x, 0, x - rect.x - rect.width + r);
  const dy = Math.max(rect.y + r - y, 0, y - rect.y - rect.height + r);
  return dx * dx + dy * dy <= r * r;
}
