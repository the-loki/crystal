import { inputCommand, inspectComponent, operation, schema as s } from "@crystal/agent";
import type { World } from "@crystal/core";
import { type AnimationInput, animation } from "./index.ts";
import { prepare } from "./player.ts";

const entity = s.integer({ minimum: 1 }),
  index = s.integer({ minimum: 0 }),
  seconds = s.number({ minimum: 0 });
const page = {
  entity,
  offset: s.optional(index),
  limit: s.optional(s.integer({ minimum: 1, maximum: 64 })),
};
const speed = s.number({ minimum: -16, maximum: 16 });
const change = s.anyOf([
  s.object({
    action: s.enum(["play"]),
    clip: s.anyOf([index, s.string({ maxLength: 128 })]),
    start: s.optional(seconds),
    end: s.optional(seconds),
    speed: s.optional(speed),
    loop: s.optional(s.boolean()),
    fade: s.optional(seconds),
  }),
  s.object({ action: s.enum(["pause", "resume"]) }),
  s.object({ action: s.enum(["seek"]), time: seconds }),
  s.object({ action: s.enum(["speed"]), speed }),
]);

export function animationOperations(host: { world: World; send(input: AnimationInput): unknown }) {
  const { world } = host;
  function find(entity: number) {
    const p = world.get(entity, animation);
    if (!p) throw Error("No animation player");
    return p;
  }
  return [
    inspectComponent(world, animation, {
      id: "animation.state",
      summary: "Read playback, clip range, speed and fade for selected entities",
      project({ track: t, paused, transition, pending, target }) {
        return {
          clip: t.clip,
          time: t.time,
          start: t.start,
          end: t.end,
          speed: t.speed,
          loop: t.loop,
          ended: t.ended,
          paused,
          clips: target.animations.length,
          skins: target.skins?.length ?? 0,
          ...(transition && {
            from: transition.from.clip,
            elapsed: transition.elapsed,
            fade: transition.duration,
          }),
          ...(pending && { queued: pending.track.clip }),
        };
      },
    }),
    operation({
      id: "animation.clips",
      permission: "debug",
      summary: "Inspect available clips and markers in seconds",
      input: s.object(page),
      run({ entity, offset = 0, limit = 32 }) {
        const { target, markers } = find(entity);
        const items = target.animations
          .slice(offset, offset + limit)
          .map(({ name, duration }, i) => ({
            clip: offset + i,
            name: name.slice(0, 128),
            duration,
            markers: markers.filter((m) => m.clip === offset + i),
          }));
        return { items, total: target.animations.length };
      },
    }),
    operation({
      id: "animation.joints",
      permission: "debug",
      summary: "Inspect model-space joint positions by skin index",
      input: s.object({ ...page, skin: index }),
      run({ entity, skin, offset = 0, limit = 32 }) {
        const { target } = find(entity);
        const rig = target.skins?.[skin];
        if (!rig) throw Error("Unknown skin");
        const items = [];
        for (let i = offset; i < Math.min(offset + limit, rig.joints.length); i++) {
          const node = rig.joints[i],
            matrix = target.matrices?.[node];
          items.push({
            joint: i,
            node,
            name: target.nodeNames?.[node]?.slice(0, 128) ?? "",
            ...(matrix && { position: [matrix[12], matrix[13], matrix[14]] }),
          });
        }
        return {
          name: rig.name.slice(0, 128),
          revision: rig.revision,
          items,
          total: rig.joints.length,
        };
      },
    }),
    inputCommand(host, {
      id: "animation.control",
      summary: "Queue an animation change for the next fixed tick. Times are in seconds.",
      input: s.object({ entity, change }),
      command(args) {
        prepare(find(args.entity), args.change);
        return args;
      },
    }),
  ];
}
