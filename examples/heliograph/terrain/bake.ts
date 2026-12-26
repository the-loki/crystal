import { createHash } from "node:crypto";
import { readFileSync, statSync, writeFileSync } from "node:fs";
import { endianness } from "node:os";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
import { encodeRelief } from "./codec.ts";
import { samplePosition, side } from "./layout.ts";
import { heightFunction } from "./sculpt.ts";

const rawHashes = {
  n37w113: "62e69493d9a5c323801219eadf8e50de6d9398a0931cf4010a203b8e9f930536",
  n37w118: "ca95febdd9a54b953544e04a26c485774725ba6d4e85985493b23d67bc3692ad",
  n39w110: "925c0f0c9033f4e93ec5898ad8555aa7e6cbce0ce821d3f44c14e094d8820f8d",
};
function raster(root: string, name: keyof typeof rawHashes) {
  const width = 10812;
  const path = join(root, name + ".f32");
  if (endianness() !== "LE" || statSync(path).size !== width * width * 4)
    throw RangeError("Expected a little-endian survey raster");
  const raw = readFileSync(path);
  if (createHash("sha256").update(raw).digest("hex") !== rawHashes[name])
    throw Error("Unexpected upstream tile " + name);
  const samples = new Float32Array(raw.buffer, raw.byteOffset, width * width);
  return (u: number, v: number) => {
    const x = Math.max(0, Math.min(width - 1.001, u)),
      z = Math.max(0, Math.min(width - 1.001, v));
    const i = Math.floor(x),
      j = Math.floor(z),
      index = j * width + i;
    const a = samples[index] * (1 + i - x) + samples[index + 1] * (x - i);
    const b = samples[index + width] * (1 + i - x) + samples[index + 1 + width] * (x - i);
    return a * (1 + j - z) + b * (z - j);
  };
}

function build(root: string) {
  const field = heightFunction({
    canyon: raster(root, "n37w113"),
    mesa: raster(root, "n39w110"),
    range: raster(root, "n37w118"),
  });
  const values = new Float32Array(side * side);
  for (let j = 0; j < side; j++) {
    const z = samplePosition(j);
    for (let i = 0; i < side; i++) values[j * side + i] = field(samplePosition(i), z);
  }
  const raw = encodeRelief(values, side);
  const packed = gzipSync(raw, { level: 6 });
  const sha256 = createHash("sha256").update(packed).digest("base64");
  const survey = { bytes: packed.byteLength, unpacked: raw.byteLength, sha256 };
  writeFileSync(new URL("../assets/basin.bin.gz", import.meta.url), packed);
  writeFileSync(
    new URL("./survey.ts", import.meta.url),
    "export const survey = " + JSON.stringify(survey, null, 2) + " as const;\n",
  );
  console.log(survey);
}
if (import.meta.main) build(process.argv[2]);
