import { check } from "../check.ts";
import { type Document, index, type Storage } from "./document.ts";
import { type Pose, type Tree, update } from "./nodes.ts";
import { type Rig, updatePalette } from "./skin.ts";
import { clipsOf, crossfade, sample } from "./tracks.ts";

export function playback(doc: Document, graph: Tree, live: Storage, skins: Rig[]) {
  const clips = clipsOf(doc, graph, live);
  const animations = clips.map(({ name, duration }) => ({ name, duration }));
  let closed = false;
  function pose(clip: number, seconds: number) {
    check(!closed, "model destroyed");
    return sample(graph, clips[index(clip, clips, "clip")].tracks, seconds);
  }
  function apply(overrides?: Map<number, Pose>) {
    update(graph, overrides);
    for (const rig of skins) updatePalette(rig, graph.matrices);
  }
  const nodeNames = graph.nodes.map((node) => node.name);
  apply();
  return {
    nodeNames,
    skins,
    matrices: graph.matrices,
    animations,
    sample(clip: number, seconds: number) {
      apply(pose(clip, seconds));
    },
    blend(from: number, fromSeconds: number, to: number, toSeconds: number, weight: number) {
      apply(crossfade(graph, pose(from, fromSeconds), pose(to, toSeconds), weight));
    },
    reset() {
      check(!closed, "model destroyed");
      apply();
    },
    destroy() {
      closed = true;
      graph.nodes.length = graph.order.length = graph.matrices.length = clips.length = 0;
      graph.instances.clear();
      graph.selected.clear();
      nodeNames.length = skins.length = 0;
      live.release();
    },
  };
}
