import type { UI, UINode } from "@crystal/2d/ui";
import type { Progress } from "./play.ts";

export function padding(w: number, h: number) {
  const small = w < 664 || h < 486;
  const pad = small ? 13 : 30;
  return { small, pad };
}

export function layout(ui: UI, s: Progress, w: number, h: number) {
  const { small, pad } = padding(w, h);
  const nodes: UINode[] = [];
  const button = (id: string, x: number, y: number, width = 42, height = 42) =>
    nodes.push({ id, x, y, width, height, interactive: true });
  button("photo", w - pad - 42, pad);
  if (!s.photo) {
    button("light", w - pad - 93, pad);
    button("home", pad, pad);
    const bottom = h - (small ? 68 : 89);
    if (s.selected >= 0) {
      button("back", w / 2 - 145, bottom, 54, 49);
      button("hold", w / 2 - 83, bottom, 228, 49);
    } else if (s.won) button("reset", w / 2 - 83, bottom, 166, 49);
    else {
      const gap = small ? 7 : 14;
      const width = Math.min(small ? 111 : 164, (w - 2 * (pad + gap)) / 3);
      const start = (w - width * 3 - 2 * gap) / 2;
      for (let i = 0; i < 3; i++)
        button(`site${i}`, start + i * (gap + width), bottom, width, small ? 45 : 54);
    }
  }
  ui.layout(
    { id: "page", direction: "overlay", children: nodes },
    { x: 0, y: 0, width: w, height: h },
  );
  return { nodes, small, pad, bottom: h - (small ? 68 : 89) };
}
