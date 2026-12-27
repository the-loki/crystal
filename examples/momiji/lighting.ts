import type { Memory, Reservation } from "@crystal/engine";
import { plane, transform, type Vec3 } from "@crystal/geometry";
import { ForwardPlus, type Light } from "@crystal/lights";
import { bakeLightmap, uploadLightmap } from "@crystal/lights/baked";
import type { Batch, Renderer } from "@crystal/renderer";
import { riverLights } from "./drift.ts";
import { sites } from "./landmarks.ts";
import type { Progress } from "./play.ts";

export function lighting() {
  const lights = new ForwardPlus({ maxLights: 512, tileSize: 16, maxPerTile: 48 });
  let revision = "";
  function update(state: Progress, batches: readonly Batch[]) {
    const key = JSON.stringify([state.lit, state.night, state.strength]);
    if (key === revision) return;
    const power = (state.night ? 1.4 : 0.55) * state.strength;
    const sources: Light[] = [];
    const add = (
      position: Vec3,
      intensity: number,
      radius: number,
      color: Vec3 = [1, 0.336, 0.068],
    ) => {
      sources.push({ type: "point", position, radius, intensity: intensity * power, color });
    };
    for (let i = 0; i < 3; i++) if (state.lit[i]) add(sites[i].at, 5.6, 6.7);
    for (const batch of batches) {
      if (batch.surface !== "solid") continue;
      for (const item of batch.instances) {
        if ((item.emissive ?? 0) < 1) continue;
        const [x, y, z] = item.model.subarray(12, 15);
        const high = y > 3.11;
        add([x, y, z + 0.167], high ? 0.687 : 1.684, high ? 1.61 : 2.805);
      }
    }
    for (let i = 0; i < 4; i++) add([-5.516, 2.93 + i * 1.873, -0.526], 1.732, 3.4);
    for (const sign of [-1, 1]) add([3.28 + sign * 2.812, 2.246, 3.645], 1.36, 2.67);
    if (state.night) for (const lamp of riverLights()) add([lamp.x, 0.233, lamp.z], 0.134, 0.94);
    if (state.strength) lights.setLights(sources);
    else lights.setLights([]);
    revision = key;
  }
  return { lights, update };
}

export function landing(renderer: Renderer, device: GPUDevice, memory: Memory) {
  const w = 64;
  const tmp = memory.reserve("Entrance bake", { ram: w * w * 8 });
  let ticket: Reservation;
  const texture = (() => {
    try {
      const data = bakeLightmap({
        width: w,
        height: w,
        samples: 4,
        receiver: {
          origin: [-1.69, 0, 0.529],
          u: [3.38, 0, 0],
          v: [0, 0, -1.058],
          normal: [0, 1, 0],
        },
        patches: [
          {
            origin: [-1.65, 0.133, -0.573],
            u: [3.3, 0, 0],
            v: [0, 0.966, 0],
            normal: [0, 0, 1],
            albedo: [0.93, 0.35, 0.077],
            irradiance: [3.9, 2.12, 0.58],
          },
        ],
      });
      ticket = memory.reserve("Entrance baked light", { vram: data.pixels.byteLength });
      try {
        return uploadLightmap(device, data);
      } catch (error) {
        ticket.release();
        throw error;
      }
    } finally {
      tmp.release();
    }
  })();
  const batch: Batch = {
    mesh: renderer.createMesh(plane(3.38, 1.058, [0.65, 0.43, 0.289])),
    surface: "wood",
    lightmap: texture.createView(),
    revision: 0,
    instances: [{ model: transform([-5.821, 1.639, -0.417], [0, -0.169, 0]) }],
  };
  return {
    batch,
    destroy() {
      texture.destroy();
      ticket.release(device.queue.onSubmittedWorkDone());
    },
  };
}
