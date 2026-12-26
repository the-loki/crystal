import type { Frame, World } from "@crystal/engine";
import { camera, cylinder, plane, sphere, torus, transform, type Vec3 } from "@crystal/geometry";
import { pose } from "@crystal/physics";
import { type Batch, type Instance, Renderer } from "@crystal/renderer";
import { texture } from "./art.ts";
import { batMesh, brass, cabinet, spring, vermilion } from "./cabinet.ts";
import { round } from "./game.ts";
import { arrange } from "./layout.ts";
import { enamel } from "./print.ts";
import { ball, flipper, hz, radius, target } from "./table.ts";

const shader = /* wgsl */ `
if s.metallic > 0.75 {
 let ray=reflect(normalize(f.world-frame.eye.xyz),s.normal);
 let horizon=ray.y-0.26*ray.x;
 let key=smoothstep(0.65,0.8,horizon);
 let panel=smoothstep(0.68,0.73,ray.x)*smoothstep(-0.65,-0.55,horizon);
 let fill=1.0-smoothstep(0.03,0.07,abs(horizon+0.48));
 let rim=1.0-smoothstep(0.15,0.21,abs(ray.x+0.66));
 let studio=key*vec3f(1.4,1.6,2.1)+fill*vec3f(1.95,1.1,0.45)+panel*1.8+rim;
 let stripe=0.95-smoothstep(0.018,0.043,abs(horizon+0.11));
 let accent=vec3f(0.92,0.12,0.03)*smoothstep(0.6,0.95,abs(ray.x));
 let contrast=select(0.74,1.42,s.roughness<0.12);
 s.emission=(studio+accent+vec3f(1.45,1.13,0.72)*stripe)*contrast*s.albedo;
 s.albedo*=0.62;
} else if s.roughness < 0.6 {
 let printColor=textureSampleLevel(lightmap,mapSampler,vec2f(uv.x,1.-uv.y),0.).rgb;
 let vignette=smoothstep(0.0,0.13,min(0.5-abs(uv.x-.5),0.5-abs(uv.y-.5)));
 let spill=vec3f(0.046,0.011,0.001)*(1.0-vignette);
 let stage=1.0-0.31*smoothstep(.0,.58,distance(uv,vec2f(.45,.52)));
 s.albedo=printColor*stage*(0.73+0.27*vignette);
 s.emission=printColor*0.062+spill;
 s.occlusion=.61;
} else {
 let radius=length((f.world.xy+vec2f(0.,2.))*vec2f(0.074,0.051));
 let glow=exp(-1.65*radius*radius);
 let grain=hash(f.position.xy);
 s.albedo=vec3f(0.0);
 s.metallic=1.0;
 s.occlusion=0.0;
 let offset=abs(f.world.xy-vec2f(.12,-.18))-vec2f(6.45,9.9);
 let d=length(max(offset,vec2f(0.)));
 let contact=0.18+0.82*smoothstep(.05,1.45,d);
 let floorColor=vec3f(0.009,0.016,0.031)+glow*vec3f(0.026,0.085,0.098);
 let edge=vec3f(.048,.011,.002)*(1.0-smoothstep(.04,.64,d));
 s.emission=(floorColor*contact+edge)*(0.936+grain*0.128);
}
`;
const upright: Vec3 = [Math.PI / 2, 0, 0];

function perspective(width: number, height: number) {
  const aspect = width / height;
  const { extent } = arrange(innerWidth, innerHeight);
  return camera({
    position: [0, -17, 36],
    target: [0, -1.32, 0],
    aspect,
    fovY: 2 * Math.atan(extent / 78.5),
    near: 8,
    far: 90,
  });
}

function lights(renderer: Renderer, world: World) {
  const targets = world.query(target, pose);
  const ring = renderer.createMesh(torus(1, 0.049, 36, 8));
  const light = renderer.createMesh(sphere(1, 16, 9));
  return (tick: number): Batch[] => {
    const rings: Instance[] = [],
      bulbs: Instance[] = [];
    targets.each((_, pad, p) => {
      const [x, y] = p.position;
      const flash = Math.max(0, 1 - (tick - pad.hit) / (hz * 0.29));
      const emissive = flash * 6 + (pad.lit ? 2.9 : 0.26);
      const tint: Vec3 = pad.lit ? [1, 0.31, 0.024] : [0.32, 0.77, 0.81];
      if (pad.kind === "drum")
        rings.push({ model: transform([x, y, 0.34], upright, 1.04), tint, emissive });
      if (pad.kind === "gate")
        bulbs.push({
          model: transform([x, y, 0.06], undefined, [0.35, 0.35, 0.048]),
          tint,
          emissive,
        });
      if (pad.kind === "lantern")
        bulbs.push({
          model: transform([x, y, 0.655], undefined, [0.153, 0.239, 0.115]),
          tint: brass,
          emissive,
        });
    });
    return [
      { mesh: ring, instances: rings },
      { mesh: light, instances: bulbs },
    ];
  };
}

function launcher(renderer: Renderer) {
  const coil = renderer.createMesh(spring());
  const piston = renderer.createMesh(cylinder(0.352, 0.352, 0.23, 24));
  return (power: number): Batch[] => {
    const springHeight = 2.18 - power * 1.39;
    return [
      {
        mesh: coil,
        surface: "custom",
        instances: [
          {
            model: transform([5.3, -9.19, 0.33], undefined, [1, springHeight, 1]),
            metallic: 1,
            roughness: 0.2,
          },
        ],
      },
      {
        mesh: piston,
        instances: [
          { model: transform([5.3, -9.19 + springHeight, 0.33]), tint: vermilion, roughness: 0.32 },
        ],
      },
    ];
  };
}

function hardware(renderer: Renderer, world: World) {
  const bats = world.query(flipper, pose);
  const marble = renderer.createMesh(sphere(radius, 32, 22));
  const bat = renderer.createMesh(batMesh());
  const lamps = lights(renderer, world);
  const plunger = launcher(renderer);
  return (tick: number): Batch[] => {
    const moving: Instance[] = [];
    const state = world.singleton(round);
    const current = world.get(world.singleton(ball).id, pose);
    if (!current) throw Error("Missing ball position");
    bats.each((_, bat, p) =>
      moving.push({
        model: transform(p.position, p.rotation),
        emissive: 0.22 * bat.raised,
        roughness: 0.23,
      }),
    );
    const batches: Batch[] = [
      { mesh: bat, instances: moving },
      ...plunger(state.power),
      ...lamps(tick),
    ];
    if (state.balls)
      batches.push({
        mesh: marble,
        surface: "custom",
        instances: [
          { model: transform(current.position, current.rotation), metallic: 1, roughness: 0.09 },
        ],
      });
    return batches;
  };
}

export function scene(device: GPUDevice, format: GPUTextureFormat, world: World) {
  const renderer = new Renderer(device, format, { shadowSize: 1536, surfaceWGSL: shader });
  const board = texture(device, enamel(), true);
  const fixed: Batch[] = [
    {
      mesh: renderer.createMesh(plane(120, 100)),
      surface: "custom",
      revision: 0,
      instances: [{ model: transform([0, 0, -1.28], upright), roughness: 0.95 }],
    },
    {
      mesh: renderer.createMesh(plane(12, 19)),
      surface: "custom",
      revision: 0,
      lightmap: board.createView(),
      instances: [{ model: transform([0, 0, 0.006], upright), roughness: 0.41 }],
    },
    ...cabinet(renderer),
  ];
  const move = hardware(renderer, world);
  return {
    draw({ encoder, view, width, height, time, tick }: Frame) {
      const eye = perspective(width, height);
      renderer.render(encoder, view, {
        width,
        height,
        camera: eye,
        time,
        batches: [...fixed, ...move(tick)],
        environment: {
          sunDirection: [-0.51, 0.78, 0.79],
          sunColor: [3.53, 3.05, 2.55],
          ambient: [0.29, 0.319, 0.435],
          fogDensity: 0,
          skyHorizon: [0.081, 0.12, 0.22],
          skyTop: [0.73, 0.83, 1.2],
          shadowRadius: 13.2,
          exposure: 0.91,
        },
      });
      return eye.viewProjection;
    },
    destroy() {
      renderer.destroy();
      board.destroy();
    },
  };
}
