import {
  component,
  type Entity,
  event,
  type Optional,
  type Plugin,
  type Step,
  type World,
} from "@crystal/core";
import { transformPoint, type Vec3 } from "@crystal/geometry";
import type { Memory, Reservation } from "@crystal/resources";
import { local, type Spatial } from "@crystal/spatial";
import { entry, sample, type VolumeBase, type VolumeEntry } from "./blend.ts";
import { place } from "./placement.ts";
import { distance, point, type Volume } from "./shapes.ts";

export type { Quat, Vec3 } from "@crystal/geometry";
export type { VolumeBase, VolumeEntry } from "./blend.ts";
export {
  type Volume,
  type VolumePost,
  type VolumeShape,
  validate as validateShape,
  volumeDistance,
  volumeWeight,
} from "./shapes.ts";

export const volume = component<Volume>("volume.region");
export const probe = component<{ position?: Vec3 }>("volume.probe");
export interface Crossing {
  type: "enter" | "leave";
  volume: Entity;
  probe: Entity;
}
export const crossing = event<Crossing>("volume.crossing");

type Pairs = Map<Entity, Set<Entity>>;
interface Options {
  memory?: Memory;
  spatial?: Spatial;
}

const pairBytes = 64;

function estimate(memory: Optional<Memory>, held: number) {
  let limit = held;
  return {
    bytes: 0,
    add(cost: number) {
      this.bytes += cost;
      if (!memory || this.bytes <= limit) return;
      // Check available RAM only when the new snapshot grows beyond the retained one.
      const { ram } = memory.status();
      limit = held + ram.limit - ram.pending - ram.pinned;
      if (this.bytes > limit) memory.reserve("Volume growth", { ram: this.bytes - held }).release();
    },
  };
}

function bind(world: World, { spatial, memory }: Options) {
  const regions = world.query(volume),
    probes = world.query(probe);
  function matrix(id: Entity) {
    if (!spatial || !world.has(id, local)) return;
    return spatial.visible(id) ? spatial.matrix(id) : null;
  }
  function read(held: number) {
    const usage = estimate(memory, held);
    spatial?.sync();
    const rows: VolumeEntry[] = [];
    regions.each((id, value) => {
      if (value.enabled === false) return;
      const model = matrix(id);
      if (model === null) return;
      usage.add(256 + (value.params ? Object.keys(value.params).length * 32 : 0));
      rows.push(entry(id, value, place(value.shape, model)));
    });
    rows.sort((a, b) => a.priority - b.priority || a.id - b.id);
    return { rows, usage };
  }
  function overlaps({ rows, usage }: ReturnType<typeof read>) {
    let count = 0;
    const pairs: Pairs = new Map();
    probes.each((id, { position = [0, 0, 0] }) => {
      const model = matrix(id);
      if (model === null) return;
      const p = model ? transformPoint(model, position) : position;
      point(p);
      for (const row of rows) {
        if (!(distance(row.shape, p) <= 0)) continue;
        usage.add(pairBytes);
        count++;
        let set = pairs.get(id);
        if (!set) {
          set = new Set();
          pairs.set(id, set);
        }
        set.add(row.id);
      }
    });
    return { pairs, count };
  }
  return { world, memory, probes, read, overlaps };
}

function changes(from: Pairs, to: Pairs, type: Crossing["type"]) {
  const list: Crossing[] = [];
  for (const [id, volumes] of from) {
    const unchanged = to.get(id);
    for (const region of volumes)
      if (!unchanged?.has(region)) list.push({ type, probe: id, volume: region });
  }
  return list.sort((a, b) => a.probe - b.probe || a.volume - b.volume);
}

export class Volumes implements Plugin<unknown> {
  readonly name = "volumes";
  readonly systems = [
    { phase: "late" as const, run: (step: Step<unknown>) => this.#advance(step) },
  ];
  #bindings: Optional<ReturnType<typeof bind>>;
  #rows: VolumeEntry[] = [];
  #inside: Pairs = new Map();
  #count = 0;
  #bytes = 0;
  #lease: Optional<Reservation>;

  constructor(world: World, options: Options = {}) {
    this.#bindings = bind(world, options);
  }

  get #active() {
    if (!this.#bindings) throw Error("Volume system is disposed");
    return this.#bindings;
  }

  #budget(bytes: number, count: number) {
    const { memory } = this.#active;
    if (memory && bytes !== this.#bytes) {
      if (bytes > this.#bytes)
        memory.reserve("Volume growth", { ram: bytes - this.#bytes }).release();
      this.#lease?.release();
      this.#lease = bytes
        ? memory.reserve("Volume snapshots and overlaps", { ram: bytes })
        : undefined;
    }
    this.#bytes = bytes;
    this.#count = count;
  }

  sync() {
    const { rows, usage } = this.#active.read(this.#bytes);
    this.#budget(usage.bytes + this.#count * pairBytes, this.#count);
    this.#rows = rows;
    return this.entries();
  }

  #advance({ world, events }: Step<unknown>) {
    const bindings = this.#active;
    if (bindings.world !== world) throw Error("Volume system belongs to another world");
    const frame = bindings.read(this.#bytes);
    const { pairs: next, count } = bindings.overlaps(frame);
    this.#budget(frame.usage.bytes, count);
    for (const item of changes(this.#inside, next, "leave")) events.emit(crossing, item);
    for (const item of changes(next, this.#inside, "enter")) events.emit(crossing, item);
    this.#inside = next;
    this.#rows = frame.rows;
  }

  sample(position: Vec3, base?: VolumeBase) {
    return sample(this.#rows, position, base);
  }
  entries(): readonly VolumeEntry[] {
    return this.#rows;
  }
  stats() {
    return {
      volumes: this.#rows.length,
      probes: this.#bindings?.probes.size ?? 0,
      overlaps: this.#count,
      bytes: this.#bytes,
      closed: !this.#bindings,
    };
  }

  dispose() {
    this.#lease?.release();
    this.#lease = undefined;
    this.#bindings = undefined;
    this.#inside.clear();
    this.#rows = [];
    this.#count = this.#bytes = 0;
  }
}
