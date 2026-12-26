import { transformPoint } from "@crystal/geometry";
import type { HeroInput } from "./pose.ts";
import { phase as ramp } from "./stance.ts";

const panels = [
  [32, 40],
  [8, 26],
  [8, 24],
] as const;
const count = panels.reduce((n, [w, h]) => n + (w + 1) * (h + 1), 0);
export const clothBytes = count * 12 * Float32Array.BYTES_PER_ELEMENT;

function normal(
  vertices: Float32Array,
  index: number,
  left: number,
  right: number,
  top: number,
  bottom: number,
) {
  const a = vertices[right] - vertices[left],
    b = vertices[right + 1] - vertices[left + 1],
    c = vertices[right + 2] - vertices[left + 2];
  const x = vertices[bottom] - vertices[top],
    y = vertices[bottom + 1] - vertices[top + 1],
    z = vertices[bottom + 2] - vertices[top + 2];
  const nx = b * z - c * y,
    ny = c * x - a * z,
    nz = a * y - b * x,
    scale = 1 / Math.max(0.00000001, Math.hypot(nx, ny, nz));
  vertices[index + 3] = nx * scale;
  vertices[index + 4] = ny * scale;
  vertices[index + 5] = nz * scale;
}

export function cloak() {
  const vertices = new Float32Array(count * 12);
  const indices = new Uint32Array(panels.reduce((n, [w, h]) => n + w * h * 6, 0));
  let start = 0,
    index = 0;
  for (const [n, [w, h]] of panels.entries()) {
    for (let j = 0; j <= h; j++)
      for (let i = 0; i <= w; i++) {
        vertices.set(
          [i / w, j / h, n ? 0.269 : 0.344, 0.006, 0.013, n ? 0.7 : 0.4],
          start * 12 + 6,
        );
        if (i && j) {
          indices.set(
            [start - w - 2, start - w - 1, start - 1, start - w - 1, start, start - 1],
            index,
          );
          index += 6;
        }
        start++;
      }
  }

  function update(
    { time, speed = 0, action, phase = 0, weight = 1 }: HeroInput,
    coat: Float32Array,
  ) {
    const turn = coat[8];
    const spin =
      action === "burst" ? weight * ramp(phase, 0.118, 0.369) * (1 - ramp(phase, 0.626, 0.936)) : 0;
    const riposte =
      action === "parry" ? weight * ramp(phase, 0.096, 0.395) * (1 - ramp(phase, 0.483, 0.889)) : 0;
    const rush = action === "dodge" ? Math.sin(Math.PI * phase) * weight : 0;
    const surge = Math.min(
      1,
      speed / 6 +
        Math.max(0, rush) +
        spin * 0.93 +
        riposte * 0.46 +
        (action === "run" ? weight * 0.86 : action === "walk" ? weight * 0.21 : 0),
    );
    const fall = Math.min(1, Math.max(0, (0.64 - coat[13]) / 0.43));
    const slash =
      action === "attack1"
        ? Math.min(1, phase * 5)
        : action === "attack2"
          ? -1
          : action === "attack3"
            ? Math.min(1, (1 - phase) * 5)
            : 0;
    const incline = Math.max(0, coat[6]);
    let offset = 0;
    for (const [n, [w, h]] of panels.entries()) {
      const base = offset;
      const center = n ? -0.141 - 0.019 * n : 0.152;
      let [x, y, z] = transformPoint(coat, [center, n ? 0.512 : 0.548, n ? -0.153 : -0.167]);
      const length = (n ? 1.12 - 0.09 * n : 1.19) / h;
      for (let j = 0; j <= h; j++) {
        const v = j / h;
        const pulse = time * 2.55 - v * 5.4 + n * 0.93;
        const delayed = phase - 0.34 * v;
        const stroke =
          slash * weight * Math.sin(Math.PI * delayed) * 0.65 +
          spin * (1.3 + v * 0.33) -
          riposte * (0.55 + v * 0.33);
        const cast = 0.15 * Math.sin(pulse) + 0.078 * Math.cos(5.88 * time - v * 9 + n);
        const side = (n ? -0.09 - 0.119 * n : 0.23) + cast + stroke * 0.88 + turn * 0.118;
        const gravity =
          (0.71 + 0.38 * v) * (1 - 0.43 * surge - 0.23 * fall) + 0.17 * v * Math.sin(pulse);
        const wind =
          0.85 -
          0.72 * v +
          0.56 * surge +
          0.34 * incline +
          cast +
          Math.abs(stroke) * 0.82 -
          spin * 1.21;
        const stride = j ? length / Math.hypot(side, gravity, wind) : 0;
        x += side * stride;
        y -= gravity * stride;
        z -= wind * stride;
        const spread = n ? 0.049 + 0.017 * v : 0.132 + 0.407 * v ** 0.72;
        const twist =
          turn * Math.exp(-5 * v) + (n ? 0.9 : 0.38) * Math.sin(pulse * 0.89) * v + stroke * 0.49;
        for (let i = 0; i <= w; i++) {
          const u = i / w;
          const across = (u - 0.5) * spread;
          const furl =
            Math.sin((n ? 3 : 21) * u + v * 2.37 + 0.49 * Math.sin(pulse)) +
            0.31 * Math.sin(39 * u - 2 * v);
          const fold = furl * (n ? 0.003 + 0.005 * v : 0.011 + 0.043 * v);
          const hem =
            (Math.sin(5 * Math.PI * u) * 0.019 +
              Math.sin(40 * u) * 0.008 -
              0.089 * u +
              0.061 * Math.sin(6 * u + time * 2.1)) *
            v ** 4;
          vertices[offset] = x + across * Math.cos(twist) + fold * twist;
          vertices[offset + 1] = Math.max(
            0.027,
            y + (n ? 0.043 * (0.5 - u) : hem) + fold * wind * 0.43,
          );
          vertices[offset + 2] = z - across * Math.sin(twist) + fold;
          offset += 12;
        }
      }
      const dy = (w + 1) * 12;
      for (let y = 0; y <= h; y++)
        for (let x = 0; x <= w; x++) {
          const p = base + dy * y + x * 12;
          normal(
            vertices,
            p,
            x ? p - 12 : p,
            x < w ? p + 12 : p,
            y ? p - dy : p,
            y < h ? p + dy : p,
          );
        }
    }
    return vertices;
  }

  return { vertices, indices, update };
}
