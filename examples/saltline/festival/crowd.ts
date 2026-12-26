import { transform, type Vec3 } from "@crystal/geometry";
import type { Batch, Instance, MeshData, Renderer } from "@crystal/renderer";
import { type Memory, ResourceScope } from "@crystal/resources";
import { sampleHash } from "../islands.ts";
import { road } from "../road.ts";
import { forearm, pivot, spectator, styles, waving } from "./spectator.ts";
import { point, type Stand, stands, tier } from "./stands.ts";

interface Seat {
  site: Stand;
  origin: Vec3;
  style: number;
  phase: number;
  size: number;
  yaw: number;
}

export function audience() {
  const people: Seat[] = [];
  for (const [section, site] of stands.entries()) {
    const yaw = road(site.d).yaw + Math.PI * 0.5;
    for (let row = 0; row < site.rows; row++) {
      const { x, y } = tier(row);
      for (let k = 0; k < 18; k++) {
        const rng = (key: number) => sampleHash(section * 8 + row, k, key);
        if (rng(809) < 0.082) continue;
        const z = (k < 9 ? -1 : 1) * (1.039 + 0.806 * (k % 9) + 0.087 * rng(867));
        people.push({
          site,
          origin: point(site, x + 0.128 + 0.076 * rng(868), y, z),
          style: Math.floor(rng(314) * styles),
          phase: rng(105) * 2 * Math.PI,
          yaw: yaw + 0.381 * (rng(710) - 0.5),
          size: 0.886 + 0.203 * rng(44),
        });
      }
    }
  }
  return people;
}

function turn(m: Float32Array, yaw: number, size: number) {
  const s = Math.sin(yaw) * size,
    c = Math.cos(yaw) * size;
  m[0] = c;
  m[2] = -s;
  m[8] = s;
  m[10] = c;
  m[5] = size;
}

function gesture(m: Float32Array, arm: Float32Array, angle: number) {
  const s = Math.sin(angle),
    c = Math.cos(angle);
  for (let i = 0; i < 3; i++) {
    arm[12 + i] = m[12 + i] + pivot[0] * m[i] + pivot[1] * m[4 + i] + pivot[2] * m[8 + i];
    arm[i] = m[i] * c + m[4 + i] * s;
    arm[4 + i] = m[4 + i] * c - m[i] * s;
    arm[8 + i] = m[8 + i];
  }
}

export function createCrowd(renderer: Pick<Renderer, "createMesh">, memory: Memory) {
  return ResourceScope.build((scope) => {
    const sections = new Map<Stand, ReturnType<typeof actor>[]>();
    const batches: Batch[] = [];
    const queues: Instance[][] = [];
    function group(mesh: MeshData, castShadow: boolean) {
      const instances: Instance[] = [];
      batches.push({ mesh: scope.own(renderer.createMesh(mesh)), instances, castShadow });
      queues.push(instances);
      return instances;
    }
    const near = Array.from({ length: styles }, (_, i) => group(spectator(i, true), true));
    const far = Array.from({ length: styles }, (_, i) => group(spectator(i, false), false));
    const arms = Array.from({ length: 4 }, (_, i) => group(forearm(i), false));
    function actor(seat: Seat, index: number) {
      return {
        ...seat,
        body: { model: transform(seat.origin), motionId: `crowd/${index}`, roughness: 0.825 },
        ...(waving(seat.style) && {
          hand: { model: transform(), motionId: `wave/${index}`, roughness: 0.79 },
        }),
      };
    }
    const people = audience().map(actor);
    const reservation = memory.reserve("Crowd pose matrices", {
      ram: people.reduce((n, p) => n + (p.hand ? 128 : 64), 0),
    });
    scope.defer(() => reservation.release());
    for (const site of stands)
      sections.set(
        site,
        people.filter((p) => p.site === site),
      );
    const visible: Batch[] = [];
    let count = 0;
    function update(eye: Vec3, time: number, d: number) {
      count = visible.length = 0;
      for (const q of queues) q.length = 0;
      for (const [site, crowd] of sections) {
        const base = site.model;
        const distance = Math.hypot(eye[0] - base[12], eye[2] - base[14]);
        if (distance > 342) continue;
        const queue = distance < 91 ? near : far;
        const yaw = 0.577 * Math.tanh((site.d - d) * 0.041);
        for (const { body, hand, phase, yaw: angle, style, size } of crowd) {
          const clock = phase + time * (1.387 + 0.179 * phase);
          turn(body.model, angle + yaw + 0.099 * Math.sin(clock), size);
          queue[style].push(body);
          count++;
          if (hand) {
            gesture(body.model, hand.model, 0.52 * Math.cos(clock * 2.77) - 0.16);
            arms[style % arms.length].push(hand);
          }
        }
      }
      for (const batch of batches) if (batch.instances.length) visible.push(batch);
      return visible;
    }
    return {
      update,
      get count() {
        return count;
      },
    };
  });
}
