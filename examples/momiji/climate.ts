import type { Engine } from "@crystal/engine";
import type { FogVolume } from "@crystal/fog";
import type { Vec3 } from "@crystal/geometry";
import { type Volume, Volumes, volume } from "@crystal/volumes";
import { sites } from "./landmarks.ts";
import type { Input, Progress } from "./play.ts";

function pool(night: boolean): Vec3 {
  return night ? [0.021, 0.062, 0.131] : [0.172, 0.299, 0.391];
}

const mist: Volume[] = [
  {
    shape: { type: "capsule", a: [-5, 0.65, -0.1], b: [9, 0.44, 2.1], radius: 0.6 },
    blendRadius: 1.15,
    params: { extinction: 0.052 },
  },
  {
    shape: {
      type: "box",
      center: [2, 0.27, 6.8],
      halfExtents: [12, 0.26, 1.4],
      rotation: [0, 0.1, 0, 0.995],
    },
    blendRadius: 1.27,
    params: { extinction: 0.02 },
  },
  {
    shape: { type: "sphere", center: [-3.9, 2.68, 0.5], radius: 1.9 },
    blendRadius: 2.4,
    params: { extinction: 0.014 },
  },
  {
    shape: { type: "sphere", center: sites[1].eye, radius: 0.9 },
    blendRadius: 2.4,
    priority: 1,
    post: { bloom: 0.247, saturation: 1.076, temperature: 0.031 },
    params: { density: 0.0087 },
  },
];

export function climate(engine: Engine<Input>) {
  const zones = new Volumes(engine.world, { memory: engine.resources });
  const ids = mist.map((v) => {
    const id = engine.world.create();
    engine.world.set(id, volume, v);
    return id;
  });
  zones.sync();
  function sample({ night, eye }: Progress) {
    const { post, params } = zones.sample(eye, {
      hdr: true,
      params: { density: night ? 0.012 : 0.0067 },
      post: {
        bloom: night ? 0.275 : 0.162,
        threshold: 0.8,
        sharpness: 0.074,
        saturation: 1.034,
        contrast: 1.028,
        vignette: 0.251,
      },
    });
    const volumes: FogVolume[] = [];
    for (const v of zones.entries()) {
      const density = v.params?.extinction;
      if (density)
        volumes.push({ ...v, density, albedo: night ? [0.87, 0.94, 1] : [1, 0.94, 0.83] });
    }
    return {
      post,
      fog: {
        layers: [
          { height: 1, density: params.density, falloff: 0.035 },
          { height: 0.2, density: night ? 0.028 : 0.012, falloff: 0.92 },
        ],
        color: pool(night),
        volumes,
        start: night ? 1.2 : 4.5,
        distance: 112,
        sky: false,
        lights: 2.4,
        sun: 0.7,
        anisotropy: 0.35,
        tileSize: 10,
        slices: 64,
      },
    };
  }
  function dispose() {
    zones.dispose();
    for (const id of ids) engine.world.destroy(id);
  }
  return { zones, sample, dispose };
}
