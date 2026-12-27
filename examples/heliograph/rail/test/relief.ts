import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { heightmap } from "@crystal/streaming/clipmap";
import { decodeRelief } from "../../terrain/codec.ts";
import { plateau, side } from "../../terrain/layout.ts";

const archive = readFileSync(new URL("../../assets/basin.bin.gz", import.meta.url));
export const { heightAt } = heightmap({
  ...plateau,
  values: decodeRelief(gunzipSync(archive), side),
});
