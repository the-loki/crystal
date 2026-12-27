import { operation, schema as s } from "@crystal/agent";
import type { Mixer } from "./mixer.ts";

export function audioOperations(mixer: Mixer) {
  const name = s.string({ minLength: 1, maxLength: 64 });
  const id = s.integer({ minimum: 1 });
  const gain = s.number({ minimum: 0, maximum: 1 });
  const rate = s.optional(s.number({ minimum: 0.125, maximum: 8 }));
  const seconds = s.optional(s.number({ minimum: 0, maximum: 30 }));
  const pan = s.number({ minimum: -1, maximum: 1 });
  const point = s.vector(3, { minimum: -1e8, maximum: 1e8 });
  const distance = s.optional(s.number({ minimum: 0, maximum: 1e8 }));
  return [
    operation({
      id: "audio.status",
      summary: "Inspect the mixer, voice limit, groups and one page of registered clips.",
      permission: "read",
      input: s.object({
        offset: s.optional(s.integer({ minimum: 0 })),
        limit: s.optional(s.integer({ minimum: 1, maximum: 64 })),
      }),
      run: (args) => mixer.inspect(args),
    }),
    operation({
      id: "audio.mix",
      summary: "Adjust master or a named group. Fade over seconds.",
      permission: "write",
      input: s.object({ group: name, volume: gain, seconds }),
      run: ({ group, volume, seconds }) => {
        mixer.volume(group, volume, seconds);
        return { group, volume };
      },
    }),
    operation({
      id: "audio.play",
      summary:
        "Play a registered clip using pan or a 3D position. Live audio requires local unlock.",
      permission: "write",
      input: s.object({
        clip: name,
        group: s.optional(name),
        volume: s.optional(gain),
        loop: s.optional(s.boolean()),
        rate,
        fadeIn: seconds,
        priority: s.optional(s.number({ minimum: 0, maximum: 255 })),
        pan: s.optional(pan),
        position: s.optional(point),
        refDistance: distance,
        maxDistance: distance,
      }),
      run: (args) => {
        const voice = mixer.play(args.clip, args);
        return voice === undefined ? { played: false } : { played: true, id: voice };
      },
    }),
    operation({
      id: "audio.modulate",
      summary: "Adjust a running loop's volume, rate or both, optionally over seconds.",
      permission: "write",
      input: s.object({ id, volume: s.optional(gain), rate, seconds }),
      run: ({ id, seconds, ...targets }) => ({ updated: mixer.modulate(id, targets, seconds) }),
    }),
    operation({
      id: "audio.move",
      summary: "Set an active voice's stereo pan or 3D position.",
      permission: "write",
      input: s.object({ id, to: s.anyOf([pan, point]) }),
      run: ({ id, to }) => ({ moved: mixer.move(id, to) }),
    }),
    operation({
      id: "audio.listener",
      summary: "Position the listener in the current 3D audio context.",
      permission: "write",
      input: s.object({ position: point, forward: s.optional(point), up: s.optional(point) }),
      run: (args) => ({ updated: mixer.listener(args) }),
    }),
    operation({
      id: "audio.stop",
      summary: "Stop a playing voice by ID, optionally fading out over seconds.",
      permission: "write",
      input: s.object({ id, fadeOut: seconds }),
      run: ({ id, fadeOut }) => ({ stopped: mixer.stop(id, fadeOut) }),
    }),
  ];
}
