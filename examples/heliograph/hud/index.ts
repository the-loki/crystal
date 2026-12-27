import { SpriteBatch, SpriteTextures } from "@crystal/2d";
import { TextAtlas } from "@crystal/2d/ui";
import type { Optional } from "@crystal/core";
import { type Frame, type Memory, operation, ResourceScope, schema } from "@crystal/engine";
import type { HeightAt } from "../flight/terrain.ts";
import { type Chart, unproject } from "./chart.ts";
import { contact } from "./contact.ts";
import type { Fix } from "./guidance.ts";
import { Pen } from "./ink.ts";
import { flightHeader, instruments } from "./instruments.ts";
import { type Button, buttons, hit, type Screen, type View, viewport } from "./layout.ts";
import { atlas } from "./map.ts";
import { pause, report, title } from "./menus.ts";
import { createRelief, type Relief } from "./relief.ts";
import { scopeScreen } from "./scope.ts";
import { tourScreen } from "./tour.ts";

function compose(
  p: Pen,
  v: View,
  state: Screen,
  targets: Button[],
  relief: Relief,
): { chart?: Chart; fix?: Fix } {
  const s = state.session;
  if (state.paused) pause(p, v, state, targets);
  else if (s.map) return { chart: atlas(p, v, state, targets, relief) };
  else if (!s.hud) flightHeader(p, v, state, targets);
  else if (state.scope) scopeScreen(p, v, state.scope, targets);
  else if (s.tour) tourScreen(p, v, state, s.tour, targets);
  else if (s.phase === "dock") title(p, v, state, targets);
  else if (s.phase === "report") report(p, v, state, targets);
  else if (s.phase === "link" || s.phase === "totality") contact(p, v, state, targets);
  else return { fix: instruments(p, v, state, targets, relief) };
  return {};
}

export function createHud(
  device: GPUDevice,
  format: GPUTextureFormat,
  memory: Memory,
  at: HeightAt,
  reliefAt: HeightAt,
) {
  return ResourceScope.build((scope) => {
    const batch = scope.own(new SpriteBatch(device, format, "linear", memory));
    const relief = scope.own(createRelief(device, memory, batch, at, reliefAt));
    let chart: Optional<Chart>, fix: Fix;
    const images = scope.own(new SpriteTextures(device, memory));
    const text = scope.own(new TextAtlas(device, 1536, 2, memory));
    const p = new Pen(batch, images, text);
    let scopeData: Screen["scope"];
    let targets: Button[] = [],
      scale = 1,
      stats = { drawCalls: 0, sprites: 0 };
    function draw({ encoder, view, width, height }: Frame, state: Screen) {
      const v = viewport(width, height, state.touch);
      scale = v.scale;
      scopeData = state.scope;
      targets = buttons(v, state.session, state.paused);
      ({ chart, fix } = text.compose(() => {
        p.list.length = 0;
        return compose(p, v, state, targets, relief);
      }));
      stats = p.list.length
        ? batch.render(encoder, view, v.w, v.h, p.list)
        : { drawCalls: 0, sprites: 0 };
    }
    const inspect = () => ({
      ...stats,
      ...(scopeData && { scope: scopeData }),
      ...(fix && { fix: { ...fix, x: fix.x * scale, y: fix.y * scale } }),
      ...(chart && {
        chart: {
          x: chart.box.x * scale,
          y: chart.box.y * scale,
          width: chart.box.width * scale,
          height: chart.box.height * scale,
          startX: chart.startX,
          startZ: chart.startZ,
          range: chart.range,
        },
      }),
      entries: text.entries,
      scale,
      targets: targets.map((t) => ({
        action: t.action,
        x: t.x * scale,
        y: t.y * scale,
        width: t.width * scale,
        height: t.height * scale,
      })),
    });
    const operations = [
      operation({
        id: "survey.ui",
        summary:
          "Read on-canvas controls and their hit areas in drawing buffer pixels, glyph count and draw budget.",
        permission: "read",
        input: schema.object({}),
        run: inspect,
      }),
    ];
    const pick = (x: number, y: number) => chart && unproject(chart, x / scale, y / scale);
    return {
      draw,
      pick,
      chartOpen: () => !!chart,
      hit: (x: number, y: number) => hit(targets, x, y, scale),
      operations,
    };
  });
}
