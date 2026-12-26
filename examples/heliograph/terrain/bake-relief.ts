import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { gunzipSync, gzipSync } from "node:zlib";
import { pageAt, pageCount } from "@crystal/pages";
import { decodeRelief } from "./codec.ts";
import { border, side, spacing } from "./layout.ts";
import { packRelief } from "./relief.ts";
import { survey } from "./survey.ts";

const output = new URL("../assets/relief/", import.meta.url);
const size = 256,
  level = 3;

function quantize(x: number, steps: number) {
  return Math.round((255 * Math.round(Math.min(1, Math.max(0, x)) * steps)) / steps);
}

function slopes() {
  return Array.from({ length: 12 }, (_, i) => {
    const a = (Math.PI * i) / 6;
    return [2, 5, 12, 28, 60, 124].map((radius) => {
      const x = Math.round(Math.cos(a) * radius),
        z = Math.round(Math.sin(a) * radius);
      return { offset: x + z * side, distance: spacing * Math.hypot(x, z) };
    });
  });
}

function analyze(values: Float32Array) {
  const rays = slopes(),
    width = size << level;
  const data = new Uint8Array(width * width * 4);
  for (let y = 0; y < width; y++) {
    for (let x = 0; x < width; x++) {
      const k = (y * width + x) * 4;
      const i = side * (border + y * 2 + 1) + border + x * 2 + 1;
      const h = Math.max(0, values[i]);
      let lit = 0,
        hollow = 0,
        rough = 0,
        erosion = 0;
      for (const ray of rays) {
        let strongest = 0;
        for (let j = 0; j < ray.length; j++) {
          const p = ray[j];
          const slope = (values[i + p.offset] - h) / p.distance;
          strongest = Math.max(strongest, slope);
          if (j < 2) hollow += slope;
          if (j === 0) rough += Math.abs(slope);
          if (j === 3 || j === 4) erosion += slope;
        }
        lit += 1 / (1 + strongest * strongest);
      }
      data[k] = quantize(lit / 12, 31);
      data[k + 1] = quantize(0.5 + hollow / 8, 15);
      data[k + 2] = quantize(rough / 11, 15);
      data[k + 3] = quantize(0.5 + erosion / 12, 15);
    }
  }
  return data;
}

function reduce(data: Uint8Array, width: number) {
  const next = new Uint8Array(data.length / 4);
  const stride = width * 4;
  for (let y = 0; y < width; y += 2) {
    for (let x = 0; x < width; x += 2) {
      const i = y * stride + x * 4;
      for (let c = 0; c < 4; c++) {
        const j = i + c;
        next[y * width + x * 2 + c] = Math.round(
          (data[j] + data[j + 4] + data[j + stride] + data[j + stride + 4]) / 4,
        );
      }
    }
  }
  return next;
}

function tile(data: Uint8Array, width: number, x: number, y: number) {
  const block = new Uint8Array((size + 2) ** 2 * 4);
  for (let v = 0; v < size + 2; v++) {
    const row = Math.min(width - 1, Math.max(0, y * size + v - 1)) * width;
    for (let u = 0; u < size + 2; u++) {
      const i = (row + Math.min(width - 1, Math.max(0, x * size + u - 1))) * 4;
      const j = (v * (size + 2) + u) * 4;
      for (let c = 0; c < 4; c++) block[j + c] = data[i + c];
    }
  }
  return gzipSync(packRelief(block), { level: 7 });
}

function build() {
  const source = readFileSync(new URL("../assets/basin.bin.gz", import.meta.url));
  if (createHash("sha256").update(source).digest("base64") !== survey.sha256)
    throw Error("Unexpected height data");
  const bytes = gunzipSync(source, { maxOutputLength: survey.unpacked });
  const mips = [analyze(decodeRelief(bytes, side))];
  for (let n = level; n > 0; n--) mips.unshift(reduce(mips[0], size << n));
  mkdirSync(output, { recursive: true });
  const pages = Array.from({ length: pageCount(level) }, (_, i) => {
    const at = pageAt(i);
    const page = tile(mips[at.level], size << at.level, at.x, at.y);
    writeFileSync(new URL(`${i}.bin.gz`, output), page);
    return { bytes: page.length, sha256: createHash("sha256").update(page).digest("base64") };
  });
  writeFileSync(
    new URL("./relief-pages.ts", import.meta.url),
    `export const reliefPages = ${JSON.stringify(pages, null, 2)} as const;\n`,
  );
  console.log(
    pages.length,
    pages.reduce((n, p) => n + p.bytes, 0),
  );
}
if (import.meta.main) build();
