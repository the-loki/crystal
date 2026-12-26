import {
  component,
  type Entity,
  event,
  type Optional,
  type Plugin,
  type Query,
  type Step,
  type World,
} from "@crystal/core";
import { type AnimationChange, advance, control, type Player } from "./player.ts";
import type { Notice } from "./track.ts";

export {
  type AnimationChange,
  control,
  type Player,
  type PlayerOptions,
  player,
} from "./player.ts";
export type { AnimationTarget, Marker, Slice, Track } from "./track.ts";

export interface AnimationInput {
  entity: Entity;
  change: AnimationChange;
}
export const animation = component<Player>("animation.player");
export type AnimationEvent = { entity: Entity; clip: number } & Notice;
export const animationEvent = event<AnimationEvent>("animation.event");

export function animationSystem(): Plugin<AnimationInput>;
export function animationSystem<I>(select: (input: I) => Optional<AnimationInput>): Plugin<I>;
export function animationSystem<I>(select?: (input: I) => Optional<AnimationInput>): Plugin<I> {
  const queries = new WeakMap<World, Query<[Player]>>();
  const order: Entity[] = [];
  function run({ world, inputs, dt, events }: Step<I>) {
    let query = queries.get(world);
    if (!query) {
      query = world.query(animation);
      queries.set(world, query);
    }
    const targets = new Set();
    order.length = 0;
    query.each((id, p) => {
      if (targets.has(p.target)) throw Error("An animation target can have only one player");
      targets.add(p.target);
      order.push(id);
    });
    for (const input of inputs) {
      const command = select ? select(input) : (input as AnimationInput);
      if (!command) continue;
      const p = world.get(command.entity, animation);
      if (p) control(p, command.change);
    }
    order.sort((a, b) => a - b);
    for (const entity of order) {
      const p = world.get(entity, animation);
      if (p)
        advance(p, dt, (notice) =>
          events.emit(animationEvent, { entity, clip: p.track.clip, ...notice }),
        );
    }
  }
  return {
    name: "animation",
    systems: [{ phase: "update", run }],
    dispose() {
      order.length = 0;
    },
  };
}
