import { multiply, type Quat, transform, transformPoint, type Vec3 } from "@crystal/geometry";
import { type VolumeShape, validate } from "./shapes.ts";

function unit([x, y, z, w]: Quat): Quat {
  const n = Math.hypot(x, y, z, w);
  return [x / n, y / n, z / n, w / n];
}

function scales(m: Float32Array): Vec3 {
  const size: Vec3 = [
    Math.hypot(m[0], m[1], m[2]),
    Math.hypot(m[4], m[5], m[6]),
    Math.hypot(m[8], m[9], m[10]),
  ];
  for (let i = 0; i < 3; i++) {
    if (!(size[i] > 0 && Number.isFinite(size[i]))) throw RangeError("Singular volume scale");
    const j = (i + 1) % 3,
      a = 4 * i,
      b = 4 * j;
    const dot = m[a] * m[b] + m[a + 1] * m[b + 1] + m[a + 2] * m[b + 2];
    if (Math.abs(dot) > 1e-5 * size[i] * size[j])
      throw RangeError("Volume axes must stay orthogonal");
  }
  return size;
}

function boxRotation(m: Float32Array, [sx, sy, sz]: Vec3): Quat {
  let a = m[0] / sx,
    d = m[1] / sx,
    g = m[2] / sx;
  const b = m[4] / sy,
    e = m[5] / sy,
    h = m[6] / sy,
    c = m[8] / sz,
    f = m[9] / sz,
    i = m[10] / sz;
  // A box remains identical when one axis is flipped to restore a right-handed frame.
  if (a * (e * i - f * h) + d * (h * c - b * i) + g * (b * f - e * c) < 0) {
    a = -a;
    d = -d;
    g = -g;
  }
  const trace = a + e + i;
  if (trace > 0) return unit([h - f, c - g, d - b, 1 + trace]);
  if (a > e && a > i) return unit([1 + a - e - i, b + d, c + g, h - f]);
  if (e > i) return unit([b + d, 1 + e - a - i, f + h, c - g]);
  return unit([c + g, f + h, 1 + i - a - e, d - b]);
}

function scale(m: Float32Array) {
  const size = scales(m);
  if (Math.max(...size) > 1.00001 * Math.min(...size))
    throw RangeError("Round volumes require uniform scale");
  return size[0];
}

export function place(shape: VolumeShape, m?: Float32Array): VolumeShape {
  validate(shape);
  switch (shape.type) {
    case "global":
      return { type: "global" };
    case "sphere":
      return {
        type: "sphere",
        center: m ? transformPoint(m, shape.center) : [...shape.center],
        radius: shape.radius * (m ? scale(m) : 1),
      };
    case "capsule":
      return {
        type: "capsule",
        a: m ? transformPoint(m, shape.a) : [...shape.a],
        b: m ? transformPoint(m, shape.b) : [...shape.b],
        radius: shape.radius * (m ? scale(m) : 1),
      };
    case "box": {
      if (!m)
        return {
          type: "box",
          center: [...shape.center],
          halfExtents: [...shape.halfExtents],
          rotation: shape.rotation ? unit(shape.rotation) : [0, 0, 0, 1],
        };
      const box = multiply(m, transform(shape.center, shape.rotation, shape.halfExtents));
      const halfExtents = scales(box);
      return {
        type: "box",
        center: [box[12], box[13], box[14]],
        halfExtents,
        rotation: boxRotation(box, halfExtents),
      };
    }
  }
}
