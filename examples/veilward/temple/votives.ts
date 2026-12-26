import { surface, transform, type Vec3 } from "@crystal/geometry";
import { ease } from "../seals/gold.ts";
import type { Site, Update } from "./kit.ts";
import {
  alloy,
  copper,
  dark,
  Mason,
  oldGold,
  patina,
  radial,
  random,
  tau,
  vermilion,
  zero,
} from "./masonry.ts";

function cradle() {
  const f = new Mason();
  f.drum([0, 0.629, 0], 0.047, 1.32, dark, 0.031, 7);
  f.drum([0, 1.234, 0], 0.037, 0.148, patina, 0.158, 8);
  f.drum([0, 1.3, 0], 0.168, 0.037, copper, 0.178, 8);
  f.drum([0, 1.327, 0], 0.182, 0.022, oldGold, 0.16, 8);
  return f.finish();
}

function paper() {
  const f = new Mason();
  f.add(
    surface(
      24,
      8,
      (u, v): Vec3 => {
        const radius = 0.137 + 0.112 * Math.sin(Math.PI * v) ** 0.66;
        const pleat = 1 - 0.038 * Math.cos(tau * 8 * u);
        return radial(radius * pleat, 0.318 - v * 0.59, tau * u);
      },
      [1, 0.36, 0.068, 0.2],
    ),
  );
  for (const y of [0.307, -0.276]) {
    f.drum([0, y, 0], 0.159, 0.067, alloy, 0.156, 12);
    f.drum([0, y - 0.011, 0], 0.162, 0.019, oldGold, 0.162, 12);
  }
  f.drum([0, 0.381, 0], 0.104, 0.111, patina, 0.04, 8);
  f.drum([0, -0.352, 0], 0.05, 0.098, oldGold, 0.023, 6);
  for (const side of [-1, 1]) {
    f.wire(
      [
        [0, -0.371, 0],
        [side * 0.025, -0.429, 0],
        [side * 0.069, -0.546, 0.012],
      ],
      (t) => 0.011 + 0.013 * t,
      vermilion,
      4,
    );
  }
  return f.finish();
}

function procession() {
  const rng = random(871);
  const seeds: {
    position: Vec3;
    group: number;
    delay: number;
    scale: number;
    phase: number;
    rise: number;
  }[] = [];
  function add(position: Vec3, group: number, delay: number) {
    const scale = rng(0.83, 1.24);
    const phase = rng(0, tau);
    seeds.push({
      position,
      group,
      delay: delay + rng(0, 0.173),
      scale,
      phase,
      rise: rng(2.36, 4.21),
    });
  }
  for (const side of [-1, 1]) {
    for (const z of [18.71, 19.576, 20.76, 23.23, 24.392, 25.18, 26.615, 29.04, 29.77, 30.81]) {
      add([side * 6.457, 0, z], 0, (z - 18) * 0.093);
    }
    for (const [i, a] of [
      0.411, 0.478, 0.536, 0.621, 0.678, 0.865, 0.927, 0.991, 1.091, 1.178,
    ].entries()) {
      add(radial(20.478, 0, side * (Math.PI - a), 54), 1, i * 0.127);
      add(radial(20.478, 0, side * a, 54), 2, i * 0.079);
    }
  }
  return seeds;
}

export function votives(site: Site): Update {
  const seeds = procession();
  site.add(
    "bronze",
    cradle(),
    seeds.map((s) => transform(s.position)),
  );
  const row = site.add(
    "paper",
    paper(),
    seeds.map((s) => transform(s.position, zero, s.scale)),
  );
  let last = NaN;
  const released = new Float64Array(3);
  return (_, time, _storm, ages = zero) => {
    const clock = ages.some((age) => age > 0) ? time : 0;
    if (clock === last && ages.every((age, i) => age === released[i])) return;
    last = clock;
    released.set(ages);
    for (const [i, { position, scale, phase, rise, delay, group }] of seeds.entries()) {
      const age = ages[group] - delay;
      const fire = ease(0, 0.29, age);
      const high = ease(0.19, 3.14, age);
      const gust = 1.69 * clock + phase;
      const { model } = row.instances[i];
      model[12] = position[0] + 0.119 * high * Math.sin(gust);
      model[13] = 1.337 + 0.543 * scale + high * (rise + 0.203 * Math.cos(gust));
      model[14] = position[2] + 0.046 * high * Math.cos(gust * 0.78);
      const tilt = 0.187 * high * Math.sin(gust * 1.21);
      model[0] = model[5] = scale * Math.cos(tilt);
      model[1] = scale * Math.sin(tilt);
      model[4] = -model[1];
      row.instances[i].emissive = fire * (1.18 - 0.241 * high + 0.088 * Math.sin(gust * 3.43));
      row.instances[i].roughness = phase / tau;
    }
    row.revision++;
  };
}
