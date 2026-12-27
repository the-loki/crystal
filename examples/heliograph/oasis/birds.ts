import { plane, transform, type Vec3 } from "@crystal/geometry";
import type { Batch, Instance, Renderer } from "@crystal/renderer";
import type { Memory, ResourceScope } from "@crystal/resources";
import { flightPath, flush, nurseries, type Path, type Wader } from "./colony.ts";
import { flamingo } from "./flamingo.ts";
import { flyways, migration } from "./migration.ts";
import type { Wetland } from "./placement.ts";
import { articulate } from "./pose.ts";
import { neckStride, spine } from "./spine.ts";
import { tracks } from "./tracks.ts";

type Row = Batch & { instances: Instance[] };
const pieces = [0, 1, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 3, 4, 3, 4, 5, 6, 7, 8];

function member(b: Wader, i: number, sky = false) {
  const id = `${sky ? "migrant/" : ""}${b.flat.name}/${i}`;
  const tint: Vec3 = [0.97 + 0.19 * b.tint, 0.737 + 0.342 * b.tint, 0.723 + 0.427 * b.tint];
  const bones: Instance[] = pieces.map((_, j) => ({
    motionId: `oasis/bird/${id}/${j}`,
    model: transform(),
    tint,
    roughness: j >= 16 ? 0.704 : 0.391,
  }));
  const ring: Instance = { motionId: `oasis/ripple/${id}`, model: transform() };
  return { b, bones, ring };
}

function water(ring: Instance, b: Wader, path: Path, d: number, rows: Instance[]) {
  const [x, y, z] = path.position;
  const h = y - b.flat.level;
  if (h > 3.82 || d >= 133) return;
  const opacity = Math.min(1, (3.82 - h) * 0.51, (133 - d) * 0.034);
  ring.model = transform([x, b.flat.level + 0.011, z], [0, 0, 0], [4.8, 1, 4.8]);
  ring.tint = [opacity, 0.5 + 0.5 * Math.sin(path.yaw), 0.5 + 0.5 * Math.cos(path.yaw)];
  ring.roughness = b.phase / (2 * Math.PI);
  ring.metallic = path.run;
  ring.emissive = h;
  rows.push(ring);
}

function necks(
  renderer: Pick<Renderer, "createDynamicMesh">,
  scope: ResourceScope,
  n: number,
  memory?: Memory,
) {
  const data = spine(n);
  const ticket = memory?.reserve("Wetland neck stream", { ram: data.vertices.byteLength });
  if (ticket) scope.defer(() => ticket.release());
  const mesh = scope.own(renderer.createDynamicMesh(data));
  const vertices = data.vertices;
  const model = transform();
  const instance: Instance = { model, motionId: "oasis/necks", roughness: 0.47 };
  let count = 0;
  let origin: Vec3 = [0, 0, 0];
  return {
    mesh,
    begin(eye: Vec3) {
      if (count) vertices.fill(0, 0, (count * vertices.length) / n);
      origin = eye;
      model.set(eye, 12);
      count = 0;
    },
    append(pose: ReturnType<typeof articulate>) {
      neckStride(pose, vertices, count++, origin);
    },
    upload(target: Instance[]) {
      if (!count) return;
      mesh.write(vertices);
      target.push(instance);
    },
  };
}

export function waders(
  renderer: Pick<Renderer, "createMaterial" | "createMesh" | "createDynamicMesh">,
  scope: ResourceScope,
  wet: Wetland,
  memory?: Memory,
) {
  const sites = nurseries(wet);
  const migrants = flyways.flatMap((route) => {
    const site = sites.find((s) => s.flat.name === route.flat);
    if (!site) return [];
    const flock = site.homes.slice(0, route.count).map((b, i) => member(b, i, true));
    return [{ route, flock }];
  });
  const count =
    sites.reduce((n, s) => n + s.homes.length, 0) +
    migrants.reduce((n, m) => n + m.flock.length, 0);
  const ticket = memory?.reserve("Flamingo poses", { ram: count * (pieces.length + 1) * 16 * 4 });
  if (ticket) scope.defer(() => ticket.release());
  const groups = sites.map(({ flat, homes }) => ({
    flat,
    flock: homes.map((b, i) => member(b, i)),
    alarm: flush(flat),
  }));
  const capacity = Math.max(1, ...sites.map((s) => s.homes.length));
  const close = necks(
    renderer,
    scope,
    capacity + Math.max(0, ...migrants.map((m) => m.flock.length)),
    memory,
  );
  const tread = tracks(renderer, scope, capacity, memory);
  const pbr = scope.own(renderer.createMaterial({ variant: 2510 }));
  function layer(fine: boolean): Row[] {
    return flamingo(fine).map((mesh, i) => ({
      mesh: fine && i === 2 ? close.mesh : scope.own(renderer.createMesh(mesh)),
      pbr,
      surface: "custom",
      castShadow: false,
      instances: [],
    }));
  }
  const near = layer(true),
    far = layer(false);
  const marks: Row = {
    mesh: scope.own(renderer.createMesh(plane())),
    pbr: scope.own(renderer.createMaterial({ variant: 2511 })),
    surface: "custom",
    castShadow: false,
    transparent: true,
    instances: [],
  };
  function place(
    { b, bones, ring }: ReturnType<typeof member>,
    elapsed: number,
    t: number,
    eye: Vec3,
    path = flightPath(b, elapsed),
  ) {
    const [x, y, z] = path.position;
    const d = Math.hypot(eye[0] - x, eye[1] - y, eye[2] - z);
    if (d >= 521) return;
    const rows = d < 82 ? near : far;
    const pose = articulate(b, path, t, Math.min(1, (521 - d) / 187));
    if (rows === near) close.append(pose);
    const parts = [pose.body, pose.head, ...pose.neck, ...pose.legs, ...pose.wings];
    for (let j = 0; j < parts.length; j++) {
      if (rows === near && pieces[j] === 2) continue;
      bones[j].model = parts[j];
      const part =
        j === 0 && path.spread > 0.482 ? 9 : pieces[j] === 4 && path.air > 0.653 ? 10 : pieces[j];
      rows[part].instances.push(bones[j]);
    }
    water(ring, b, path, d, marks.instances);
    if (y - b.flat.level < 4.96) tread.kick(b, elapsed, t, d);
  }

  const rows = [...near, ...far, marks];
  scope.defer(() => {
    for (const r of rows) r.instances.length = 0;
    groups.length = 0;
    migrants.length = 0;
  });
  return (batches: Batch[], eye: Vec3, t: number, craft?: Vec3) => {
    for (const row of rows) row.instances.length = 0;
    tread.begin(eye);
    close.begin(eye);
    for (const { flat, flock, alarm } of groups) {
      const elapsed = alarm(t, craft);
      if (Math.abs(eye[0] - flat.x) > 715 || Math.abs(eye[2] - flat.z) > 715 || eye[1] > 634)
        continue;
      for (const bird of flock) place(bird, elapsed, t, eye);
    }
    for (const { route, flock } of migrants) {
      const lead = migration(route, 0, t);
      const [x, y, z] = lead.position;
      if (Math.hypot(eye[0] - x, eye[1] - y, eye[2] - z) > 594) continue;
      for (let i = 0; i < flock.length; i++) {
        const path = i ? migration(route, i, t) : lead;
        place(flock[i], Infinity, t, eye, path);
      }
    }
    close.upload(near[2].instances);
    for (const row of rows) if (row.instances.length) batches.push(row);
    batches.push(...tread.upload());
  };
}
