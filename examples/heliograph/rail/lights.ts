import { transform, transformPoint, type Vec3 } from "@crystal/geometry";
import { ramp } from "../solar/frame.ts";
import { sides } from "./paint.ts";
import { bays, type Terminal } from "./terminal.ts";
import { carPose, cars, type run } from "./traffic.ts";

const amber: Vec3 = [1, 0.351, 0.096],
  ice: Vec3 = [0.147, 0.61, 1],
  white: Vec3 = [0.736, 0.918, 1];
function spot(
  position: Vec3,
  direction: Vec3,
  color: Vec3,
  radius: number,
  power: number,
  outerAngle = 1.12,
) {
  return {
    lamp: {
      type: "spot" as const,
      position,
      direction,
      color,
      intensity: 0,
      radius,
      innerAngle: outerAngle * 0.42,
      outerAngle,
    },
    power,
  };
}
type Fixture = ReturnType<typeof spot>;

function station({ base, west }: Terminal) {
  const color = west ? amber : ice;
  const fixtures = bays.map((x) =>
    spot(base(x, 15.66, 10.678), [0, -1, -0.86], color, 51, 647, 1.391),
  );
  for (const s of sides) {
    fixtures.push(
      spot(base(s * 344, 15.618, -8.315), [s * 0.497, -1, 0.602], white, 61, 582, 1.218),
    );
    if (west) {
      fixtures.push(
        spot(base(0, 84, -114 + 54 * s), [0, 0.914, -0.56 * s], amber, 134, 8272, 1.252),
      );
      fixtures.push(spot(base(191 * s, 31, -192), [0, 0.65, 1], s === 1 ? white : ice, 154, 9422));
      fixtures.push(spot(base(38 * s, 36, -189), [-0.536 * s, 0.526, 1], amber, 139, 5468));
    } else {
      fixtures.push(spot(base(98 * s, 72, 155), [-s, 0.119, 0], ice, 162, 6977));
      fixtures.push(spot(base(s * 112, -35, -52), [0, -0.814, 1], white, 106, 3218));
      fixtures.push(spot(base(258 * s, 49, 92), [-0.633 * s, -0.351, -1], ice, 153, 6822));
    }
  }
  return fixtures;
}

function mobile({ eastbound, head }: ReturnType<typeof run>) {
  const rear = cars.length - 1;
  function frame(index: number) {
    const { position, rotation } = carPose(head, index);
    return transform(position, rotation);
  }
  const lead = frame(eastbound ? 0 : rear),
    tail = frame(eastbound ? rear : 0);
  const forward: Vec3 = [
    lead[8] - 0.136 * lead[4],
    lead[9] - 0.136 * lead[5],
    lead[10] - 0.136 * lead[6],
  ];
  return [
    spot(transformPoint(lead, [0, 3.768, 15.504]), forward, white, 169, 2837, 0.413),
    spot(
      transformPoint(tail, [0, 2.843, 15.54]),
      [tail[8], -0.613, tail[10]],
      [1, 0.044, 0.011],
      28,
      97,
      0.742,
    ),
    ...sides.map((s) =>
      spot(
        transformPoint(lead, [s * 3.565, 2.719, 6.486]),
        [s * 0.577 * lead[0], -1, s * 0.577 * lead[2]],
        ice,
        22,
        19,
        1.358,
      ),
    ),
  ];
}

export function lights(sites: Terminal[]) {
  const fixed = sites.flatMap(station);
  const visible: Fixture["lamp"][] = [];
  function update(eye: Vec3, darkness: number, service: ReturnType<typeof run>) {
    visible.length = 0;
    const fade = ramp(darkness, 0.114, 0.965);
    if (!fade) return;
    function expose({ lamp, power }: Fixture) {
      const p = lamp.position,
        d = Math.hypot(p[0] - eye[0], p[1] - eye[1], p[2] - eye[2]);
      const reach = 440 + lamp.radius * 5.9;
      if (d >= reach) return;
      lamp.intensity = power * fade * (1 - ramp(d, reach * 0.719, reach));
      if (lamp.intensity > 0) visible.push(lamp);
    }
    for (const item of fixed) expose(item);
    for (const item of mobile(service)) expose(item);
  }
  return {
    update,
    values: () => visible,
    clear: () => {
      fixed.length = visible.length = 0;
    },
  };
}
