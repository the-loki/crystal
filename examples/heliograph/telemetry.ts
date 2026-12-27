import type { Optional, Step } from "@crystal/core";
import type { Memory } from "@crystal/resources";
import type { Scans } from "@crystal/scenery/scans";
import type { VirtualShadows } from "@crystal/shadows";
import type { SceneView } from "@crystal/view";
import { SurfaceInspector } from "@crystal/view/inspection";
import type { VirtualTexture } from "@crystal/virtual-texture";
import { type SurveyInput, survey } from "./survey/index.ts";
import { scopeCommand } from "./survey/scope.ts";

const surfaces = ["depth", "normal", "roughness", "fresnel", "indirect", "motion"] as const;
const meshes = ["shaded", "meshlets", "pages", "residency"] as const;
export type Channel = (typeof surfaces)[number] | (typeof meshes)[number];
const splits = [0.5, 0, 0.25, 0.75] as const;
const options = {
  resolution: ["native", "quality", "balanced", "performance"],
  ao: ["half", "full", "off"],
  fog: ["volume", "height", "distance", "off"],
  bloom: ["scene", "off"],
  exposure: ["manual", "auto"],
};
function rotate<T>(list: readonly T[], at: T, offset = 1) {
  return list[(list.indexOf(at) + offset + list.length) % list.length];
}
function geometry(parts: ReturnType<Scans["inspect"]>) {
  let resident = 0,
    pages = 0,
    triangles = 0;
  for (const part of parts) {
    resident += part.resident;
    pages += part.pages;
    triangles += part.camera.triangles;
  }
  return { resident, pages, triangles };
}
function cache({
  resident,
  capacity,
  evictions,
}: {
  resident: number;
  capacity: number;
  evictions: number;
}) {
  return { resident, capacity, evictions };
}

interface Instruments {
  memory: Memory;
  view: SceneView;
  scans: Scans;
  shadow: VirtualShadows;
  relief: VirtualTexture;
}

export function telemetry(
  device: GPUDevice,
  format: GPUTextureFormat,
  { memory, view, scans, shadow, relief }: Instruments,
) {
  const lens = new SurfaceInspector(device, format, view, { memory });
  lens.configure({ split: 0.5, range: 24000 });
  const channels: Channel[] = ["shaded", ...surfaces];
  if (scans.art.detail === "virtual") channels.push("meshlets", "pages", "residency");
  function settings() {
    const { mode, split, gain, range } = lens.inspect();
    const display = scans.inspect()[0]?.display ?? "shaded";
    return { display, inspection: { mode, split, gain, range } };
  }
  let saved: Optional<ReturnType<typeof settings>>;
  function choose(channel: Channel) {
    const display = meshes.find((m) => m === channel) ?? "shaded";
    const mode = surfaces.find((s) => s === channel) ?? "off";
    lens.configure({ mode });
    scans.display(display);
  }
  function preview() {
    const { display, inspection } = settings();
    return inspection.mode === "off" ? display : inspection.mode;
  }
  function restore() {
    if (!saved) return;
    lens.configure(saved.inspection);
    scans.display(saved.display);
    saved = undefined;
  }
  function tune({ world, events }: Step<SurveyInput>) {
    if (!world.singleton(survey).scope) {
      restore();
      return;
    }
    saved ??= settings();
    for (const { value } of events.read(scopeCommand)) {
      if (value === "next" || value === "previous")
        choose(rotate(channels, preview(), value === "next" ? 1 : -1));
      else if (value === "divide") {
        const s = lens.inspect();
        if (s.mode === "off") choose("depth");
        lens.configure({ split: s.mode === "off" ? 0.5 : rotate<number>(splits, s.split) });
      } else {
        const { graph } = view;
        graph.select({ [value]: rotate(options[value], graph.selection[value]) });
      }
    }
  }
  function read(width: number, height: number, instances: number) {
    const parts = scans.inspect();
    const { split, mode, range, gain } = lens.inspect();
    const channel = mode === "off" ? (parts[0]?.display ?? "shaded") : mode;
    const { ram, vram } = memory.usage();
    return {
      channel,
      index: channels.indexOf(channel),
      count: channels.length,
      ...(mode !== "off" && { split, range, gain }),
      size: view.size(width, height),
      selection: { ...view.graph.selection },
      revision: view.graph.revision,
      instances,
      ram: ram.used,
      vram: vram.used,
      geometry: geometry(parts),
      texture: cache(relief.stats()),
      shadow: cache(shadow.stats()),
    };
  }
  return { lens, tune, read, destroy: () => lens.destroy() };
}

export type Telemetry = ReturnType<ReturnType<typeof telemetry>["read"]>;
