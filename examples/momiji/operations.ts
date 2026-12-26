import { type Engine, operation, schema as s } from "@crystal/engine";
import { sites } from "./landmarks.ts";
import type { Input, pilgrimage } from "./play.ts";
import type { scenery } from "./scene.ts";

export function operations(
  engine: Engine<Input>,
  round: ReturnType<typeof pilgrimage>,
  scene: ReturnType<typeof scenery>,
) {
  const empty = s.object({});
  function submit(type: "overview" | "reset" | "toggle" | "photo", id: string, summary: string) {
    return operation({
      id,
      summary,
      permission: "write",
      input: empty,
      run: () => engine.send({ type }),
    });
  }
  const axis = s.number({ minimum: -1, maximum: 1 });
  return [
    operation({
      id: "garden.stats",
      summary: "Inspect passes, GPU visibility, lamp lists, effects and HDR grading",
      permission: "debug",
      input: empty,
      run: scene.stats,
    }),
    operation({
      id: "garden.occlusion",
      summary: "Enable or disable current-frame hierarchical occlusion on the next simulation step",
      permission: "write",
      input: s.object({ enabled: s.boolean() }),
      run: ({ enabled }) => engine.send({ type: "occlusion", enabled }),
    }),
    operation({
      id: "garden.pages",
      summary: "Inspect shadow, virtual texture and streamed geometry residency",
      permission: "debug",
      input: empty,
      run: scene.pages,
    }),
    operation({
      id: "garden.refresh",
      summary: "Invalidate detailed shadow and water pages, retry failed terrain pages",
      permission: "write",
      input: empty,
      run: scene.refresh,
    }),
    operation({
      id: "garden.state",
      summary:
        "Inspect the camera and lantern progress. Hold until power is within margin of target, then release.",
      permission: "read",
      input: empty,
      run: () => ({ ...round.status(), sites: sites.map((site) => site.name) }),
    }),
    operation({
      id: "garden.focus",
      summary: "Fly to a lantern, numbered from 0 to 2",
      permission: "write",
      input: s.object({ site: s.integer({ minimum: 0, maximum: 2 }) }),
      run: ({ site }) => engine.send({ type: "focus", site }),
    }),
    operation({
      id: "garden.hold",
      summary: "Start or release lantern charge. Power rises from 0 to 1 in one second.",
      permission: "write",
      input: s.object({ active: s.boolean() }),
      run: ({ active }) => engine.send({ type: "hold", active }),
    }),
    operation({
      id: "garden.orbit",
      summary: "Rotate, tilt or zoom the camera by a relative amount",
      permission: "write",
      input: s.object({ yaw: axis, pitch: axis, zoom: axis }),
      run: (args) => engine.send({ type: "orbit", ...args }),
    }),
    operation({
      id: "garden.lanterns",
      summary: "Adjust the intensity of dynamic lights from 0 to 3",
      permission: "write",
      input: s.object({ strength: s.number({ minimum: 0, maximum: 3 }) }),
      run: (args) => engine.send({ type: "lanterns", ...args }),
    }),
    submit("overview", "garden.overview", "Restore the overview"),
    submit("toggle", "garden.time", "Switch between dusk and moonlight"),
    submit("reset", "garden.reset", "Restart the lantern walk"),
    submit("photo", "garden.photo", "Show or hide the interface"),
  ];
}
