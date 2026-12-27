import { merge } from "@crystal/geometry";
import type { Batch, Vec3 } from "@crystal/renderer";
import { type Memory, ResourceScope } from "@crystal/resources";
import type { HeightAt } from "../flight/terrain.ts";
import { ribbon } from "../wake/ribbon.ts";
import { landslides, riverBends, wetlands } from "./bends.ts";
import { type Cliff, flights, openCliffs, sitePose } from "./falls.ts";
import { garden } from "./flora.ts";
import { cliffStones, rockFace, solid } from "./ledge.ts";
import { rimstone } from "./opal.ts";
import { type Palette, type Port, palette } from "./palette.ts";
import type { Channel } from "./placement.ts";
import { plungePool } from "./pool.ts";
import { channelRocks } from "./riparian.ts";
import { foreshore, shoreWash } from "./shore.ts";
import { backwash, packSpray, spindrift } from "./spray.ts";
import { openChannels, stream } from "./stream.ts";

export { cascadeSurfaceWGSL } from "./surface.ts";

function waterfall(site: Cliff, heightAt: HeightAt, { piece, rockRows, vegetation }: Palette) {
  const stones = [...cliffStones(site, heightAt), ...landslides(site, heightAt)];
  const marsh = wetlands(site, heightAt),
    slope = rockFace(site, heightAt);
  const shore = foreshore(site, heightAt),
    terraces = riverBends(site, heightAt);
  const model = sitePose(site);
  const local = sitePose({ ...site, x: 0, z: 0 });
  const foam = merge([{ model: local, mesh: shoreWash(shore) }, ...marsh.foam]);
  const pool = merge(site.jets.map((jet) => ({ mesh: plungePool(jet) })));
  const id = site.id;
  const rows = [
    ...rockRows([...stones, ...marsh.stones], id),
    piece(`${id}/apron`, slope, 2308, { model, roughness: 0.75, metallic: 0.41 }, true),
    piece(`${id}/bank`, shore.mesh, 2309, { model, roughness: 0.679, metallic: 0.53 }),
    piece(`${id}/terraces`, terraces.mesh, 2310, {
      model: terraces.model,
      roughness: 0.31,
      metallic: 0.43,
    }),
    piece(`${id}/marsh`, marsh.mesh, 2309, {
      model: marsh.model,
      roughness: 0.538,
      metallic: 0.54,
    }),
    piece(`${id}/drift`, foam, 2305, { model: marsh.model }, true),
    piece(`${id}/foam`, pool, 2302, { model }, true),
    piece(`${id}/jet`, flights(site), 2300, { model }, true),
  ];
  const roots = garden(site, shore, stones, slope);
  roots.push(...marsh.plants);
  return {
    site,
    rows,
    leaves: vegetation(roots, id),
    spray: spindrift(site),
    surge: backwash(site),
  };
}

function creek(site: Channel, heightAt: HeightAt, { piece, rockRows, vegetation }: Palette) {
  const { bed, water, stones, plants } = stream(site, heightAt);
  const model = sitePose(site),
    id = site.id;
  const rows = [
    ...rockRows(stones, id, site.salt),
    piece(`${id}/bed`, bed, 2311, { model, roughness: 0.66, metallic: site.salt ? 1 : 0 }),
    piece(`${id}/current`, water, 2306, { model }, !site.salt),
  ];
  if (site.salt) rows.push(piece(`${id}/terrace`, rimstone(site, heightAt), 2307, { model }));
  return { site, rows, leaves: vegetation(plants, id) };
}

export function createCascade(renderer: Port, heightAt: HeightAt, memory?: Memory) {
  return ResourceScope.build((scope) => {
    const art = palette(renderer, scope);
    const groups = openCliffs(heightAt).map((site) => waterfall(site, heightAt, art));
    const runs = openChannels(heightAt).map((site) => creek(site, heightAt, art));
    const cloud = groups.length
      ? scope.own(ribbon(renderer, "Cascade spray", 336, { variant: 2301 }, memory))
      : undefined;
    if (cloud) cloud.batches[0].instances[0].motionId = "cascade/spray";
    const batches: Batch[] = [];
    let closed = false;
    scope.defer(() => {
      closed = true;
    });
    function update(eye: Vec3, time: number, craft?: Vec3): readonly Batch[] {
      if (closed) throw Error("Cascade released");
      if (
        !eye.every(Number.isFinite) ||
        !Number.isFinite(time) ||
        (craft && !craft.every(Number.isFinite))
      )
        throw RangeError("Invalid cascade state");
      batches.length = 0;
      cloud?.sheet.begin(eye, 1);
      for (const { site, rows, leaves, spray, surge } of groups) {
        const d = Math.hypot(eye[0] - site.x, eye[1] - site.jets[0].height * 0.5, eye[2] - site.z);
        if (d > 2800) continue;
        batches.push(...rows);
        if (d < 824) leaves(batches, eye, time, craft);
        if (cloud && d < 1060) {
          packSpray(cloud.sheet, spray(eye, time));
          packSpray(cloud.sheet, surge(eye, time));
        }
      }
      for (const { site, rows, leaves } of runs) {
        const d = Math.hypot(eye[0] - site.x, eye[1], eye[2] - site.z);
        if (d < 1680) batches.push(...rows);
        if (d < 712) leaves(batches, eye, time, craft);
      }
      if (cloud?.sheet.count) {
        cloud.upload();
        batches.push(...cloud.batches);
      }
      return batches;
    }
    return { update };
  });
}

export function cascadeColliders(heightAt: HeightAt) {
  const ledges = openCliffs(heightAt).flatMap((site) => [
    ...cliffStones(site, heightAt),
    ...landslides(site, heightAt),
  ]);
  const banks = openChannels(heightAt).flatMap((site) => channelRocks(site, heightAt));
  return [...ledges, ...banks]
    .filter(solid)
    .map(({ center, size, yaw }) => ({ center, size, yaw }));
}
