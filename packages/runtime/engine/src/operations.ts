import { type Catalog, operation, schema as s } from "@crystal/agent";
import type { Engine } from "./index.ts";

const empty = s.object({});
const coord = s.integer({ minimum: 0 });
const bound = s.optional(s.integer({ minimum: 1, maximum: 1024 }));

export function controls<I>(engine: Engine<I>, history: Catalog["history"]) {
  return [
    operation({
      id: "game.step",
      summary: "Pause, advance fixed ticks, then present one frame",
      permission: "write",
      input: s.object({ count: s.optional(s.integer({ minimum: 1, maximum: 600 })) }),
      run: ({ count }) => engine.step(count),
    }),
    operation({
      id: "game.stepPreview",
      permission: "write",
      requires: ["debug"],
      summary:
        "Advance fixed ticks, pause and return a bounded PNG from that presentation without repainting.",
      input: s.object({
        count: s.optional(s.integer({ minimum: 1, maximum: 600 })),
        maxWidth: bound,
        maxHeight: bound,
      }),
      run: ({ count, maxWidth, maxHeight }) => engine.stepPreview(count, maxWidth, maxHeight),
    }),
    operation({
      id: "game.status",
      summary: "Read tick, pause, pending inputs, plugins, event counts and loaded replay progress",
      permission: "read",
      input: empty,
      run: () => engine.inspect(),
    }),
    operation({
      id: "game.pause",
      summary: "Stop the frame clock after in-flight work finishes",
      permission: "write",
      input: empty,
      run: () => engine.pause(),
    }),
    operation({
      id: "game.resume",
      summary: "Start the frame clock",
      permission: "write",
      input: empty,
      run: () => {
        engine.start();
        return engine.inspect();
      },
    }),
    operation({
      id: "world.entities",
      summary: "List entities and component names in creation order",
      permission: "read",
      input: s.object({
        after: s.optional(coord),
        limit: s.optional(s.integer({ minimum: 1, maximum: 256 })),
      }),
      run: (args) => engine.world.inspect(args),
    }),
    operation({
      id: "gpu.inspect",
      summary: "Inspect frame size, adapter, device loss and recent validation errors",
      permission: "debug",
      input: empty,
      run: () => engine.surface.inspect(),
    }),
    operation({
      id: "gpu.sample",
      summary: "Repaint without ticking and sample one RGBA8 pixel from the top left",
      permission: "debug",
      input: s.object({ x: coord, y: coord }),
      run: ({ x, y }) => engine.sample(x, y),
    }),
    operation({
      id: "gpu.preview",
      summary:
        "Capture a PNG without ticking. Fit within maxWidth × maxHeight (default 640 each) without upscaling.",
      permission: "debug",
      input: s.object({ maxWidth: bound, maxHeight: bound }),
      run: ({ maxWidth, maxHeight }) => engine.preview(maxWidth, maxHeight),
    }),
    operation({
      id: "resources.status",
      summary:
        "Read RAM and estimated VRAM limits, usage, high-water marks and eviction counts in bytes",
      permission: "read",
      input: empty,
      run: () => engine.resources.status(),
    }),
    operation({
      id: "resources.list",
      summary: "Page through live resources and pending GPU retirements by allocation ID",
      permission: "debug",
      input: s.object({
        after: s.optional(coord),
        limit: s.optional(s.integer({ minimum: 1, maximum: 128 })),
      }),
      run: (args) => engine.resources.list(args),
    }),
    operation({
      id: "resources.trim",
      summary: "Evict idle assets down to byte targets. Omit both to release all idle assets",
      permission: "write",
      input: s.object({ ram: s.optional(coord), vram: s.optional(coord) }),
      run: (args) => engine.resources.trim(Object.keys(args).length ? args : undefined),
    }),
    operation({
      id: "debug.history",
      summary: "Read recent operation identifiers and outcomes without arguments",
      permission: "debug",
      input: empty,
      run: () => history(),
    }),
  ];
}
