import type { Entity } from "@crystal/core";
import type { Vec3 } from "@crystal/geometry";
import type { PostOptions } from "@crystal/post";
import {
  controls,
  influence,
  point,
  type Volume,
  type VolumePost,
  type VolumeShape,
} from "./shapes.ts";

export interface VolumeEntry extends Volume {
  id: Entity;
  priority: number;
  weight: number;
  blendRadius: number;
}
export interface VolumeBase {
  post?: PostOptions;
  params?: Readonly<Record<string, number>>;
  hdr?: boolean;
}

const defaults: Required<VolumePost> = {
  bloom: 0,
  threshold: 0.72,
  exposure: 1,
  saturation: 1,
  contrast: 1,
  temperature: 0,
  vignette: 0,
  sharpness: 0,
};
const keys = Object.keys(defaults) as (keyof VolumePost)[];

function validatePost(post: VolumePost) {
  for (const key of keys) {
    const n = post[key];
    if (n === undefined) continue;
    if (
      !Number.isFinite(n) ||
      !Number.isFinite(Math.fround(n)) ||
      n < (key === "temperature" ? -1 : 0) ||
      ((key === "temperature" || key === "sharpness" || key === "vignette") && n > 1)
    )
      throw RangeError(`Invalid volume post setting: ${key}`);
  }
}

function parameters(source: Volume["params"]) {
  const values = { ...source };
  for (const key in values) {
    if (key === "__proto__" || !Number.isFinite(values[key]))
      throw RangeError("Invalid volume parameter");
  }
  return values;
}

export function entry(id: Entity, v: Volume, shape: VolumeShape): VolumeEntry {
  controls(v);
  const { priority = 0, blendRadius = 0, weight = 1 } = v;
  const result: VolumeEntry = { id, shape, priority, blendRadius, weight };
  if (v.post) {
    validatePost(v.post);
    const post: VolumePost = {};
    for (const key of keys) {
      const value = v.post[key];
      if (value !== undefined) post[key] = value;
    }
    result.post = post;
  }
  if (v.params) result.params = parameters(v.params);
  return result;
}

function lerp(a: number, b: number, t: number) {
  return t === 1 ? b : a * (1 - t) + b * t;
}

export function sample(entries: readonly VolumeEntry[], position: Vec3, base: VolumeBase = {}) {
  point(position);
  const post = { ...defaults, threshold: base.hdr ? 1 : 0.72, ...base.post };
  validatePost(post);
  const params = parameters(base.params);
  for (const v of entries) {
    const fraction = influence(v, position);
    if (!fraction) continue;
    if (v.post)
      for (const key of keys) {
        const target = v.post[key];
        if (target !== undefined) post[key] = lerp(post[key], target, fraction);
      }
    if (v.params)
      for (const key in v.params) {
        const start = Object.hasOwn(params, key) ? params[key] : 0;
        params[key] = lerp(start, v.params[key], fraction);
      }
  }
  if (!base.hdr && post.threshold > 1) throw RangeError("LDR threshold cannot exceed one");
  return { post, params };
}
