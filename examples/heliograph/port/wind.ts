import { type Color, lathe, transform } from "@crystal/geometry";
import { joint } from "../craft/joint.ts";
import { amber, coal, Frame, iron, ivory, orange, steel } from "../solar/frame.ts";
import { local, mount, type Port } from "./site.ts";

const band: Color = [0.959, 0.114, 0.029, 0.9];
export const sleeve = [-24.99, -22.414] as const;
const mastHeight = 9.147;

function staff() {
  const d = new Frame();
  d.drum([0, 0.214, 0], 0.781, 0.654, iron, 0.616, 14);
  d.drum([0, 0.678, 0], 0.429, 0.42, orange, 0.357, 14);
  d.drum([0, 4.692, 0], 0.147, 8.571, steel, 0.081, 16);
  for (let i = 0; i < 4; i++) d.drum([0, 3.859 + i * 1.371, 0], 0.159, 0.671, ivory, 0.147, 16);
  d.drum([0, mastHeight, 0], 0.131, 0.391, coal, 0.117, 14);
  d.drum([0, mastHeight + 0.254, 0], 0.084, 0.19, amber, 0.076, 12);
  for (let i = 0; i < 3; i++) {
    const x = Math.sin((i * 2 * Math.PI) / 3),
      z = Math.cos((i * 2 * Math.PI) / 3);
    d.beam([x * 0.629, 0.418, z * 0.629], [x * 0.066, 1.84, z * 0.066], 0.149, 0.194, iron);
  }
  return d.finish();
}
function cone(n: number) {
  const d = new Frame();
  const radius = 0.441 - 0.036 * n;
  const rot = [Math.PI / 2, 0, 0] as const;
  d.add(
    lathe(
      [
        [radius, 0],
        [radius - 0.036, 0.447],
      ],
      23,
      n % 2 ? ivory : band,
    ),
    [0, 0, 0],
    rot,
  );
  d.add(
    lathe(
      [
        [radius - 0.04, 0.447],
        [radius - 0.004, 0],
      ],
      23,
      n % 2 ? ivory : band,
    ),
    [0, 0, 0],
    rot,
  );
  if (n === 0) {
    d.add(
      lathe(
        [
          [0.432, -0.038],
          [0.457, -0.005],
          [0.438, 0.041],
        ],
        24,
        iron,
      ),
      [0, 0, 0],
      rot,
    );
    for (let i = 0; i < 5; i++) {
      const a = (2 * Math.PI * i) / 5;
      d.beam([0, 0, -0.688], [0.435 * Math.sin(a), 0.435 * Math.cos(a), 0], 0.029, 0.029, steel);
    }
  }
  return d.finish();
}
export function wind(port: Port) {
  const [x, z] = sleeve;
  port.add(staff(), [mount(x, 0, z)]);
  const base = transform(local(x, mastHeight, z));
  const swivel = transform();
  const joints = Array.from({ length: 8 }, (_, n) => {
    const part = mount(0, 0, 0);
    port.add(cone(n), [part], { range: 814, moving: true, variant: 1605 });
    return part.model;
  });
  return (time: number) => {
    const gust = 0.5 + 0.5 * Math.sin(0.783 * time - 0.3);
    const angle = -1.24 + 0.289 * Math.sin(0.83 * time) + 0.089 * Math.sin(2.19 * time);
    joint(swivel, base, 1, angle);
    for (let i = 0; i < joints.length; i++) {
      const pose = joints[i];
      const bend =
        0.051 +
        0.071 * gust +
        i * (0.016 + 0.059 * gust) +
        (0.021 + 0.013 * i) * Math.sin(6.131 * time - i * 0.83);
      const parent = i === 0 ? swivel : joints[i - 1];
      joint(pose, swivel, 0, bend);
      // Shear along local Z so every conical panel shares its rim with the next one.
      pose[4] = 0;
      pose[5] = 1;
      pose[6] = 0;
      for (let j = 0; j < 3; j++)
        pose[j + 12] = parent[j + 12] + parent[j + 8] * (i ? 0.447 : 0.694);
    }
  };
}
