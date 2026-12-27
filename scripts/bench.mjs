import assert from "node:assert/strict";
import { performance } from "node:perf_hooks";
import { component, World } from "../packages/runtime/core/src/index.ts";

function setup(n) {
  const state = Array.from({ length: n }, (_, i) => ({ x: 0, v: (i % 4) + 1 }));
  const world = new World();
  const pos = component("pos"),
    velocity = component("velocity");
  for (const item of state) {
    const id = world.create();
    world.set(id, pos, item).set(id, velocity, item.v);
  }
  const query = world.query(pos, velocity);
  const move = (_, p, v) => {
    p.x += v;
  };
  const listeners = [
    (item) => {
      item.x += item.v;
    },
  ];
  const paths = {
    loop: () => {
      for (const p of state) p.x += p.v;
    },
    ecs: () => query.each(move),
    oneListener: () => {
      for (const item of state) for (const listener of listeners) listener(item);
    },
  };
  return { paths, state };
}

function measure(n) {
  const { paths, state } = setup(n);
  const samples = Object.fromEntries(Object.keys(paths).map((k) => [k, []]));
  const times = Math.ceil(100000 / n);
  for (let run = 0; run < 40; run++) {
    for (const [name, update] of Object.entries(paths)) {
      for (const item of state) item.x = 0;
      const start = performance.now();
      for (let j = 0; j < times; j++) update();
      const ms = (performance.now() - start) / times;
      if (run >= 10) samples[name].push(ms);
      for (const item of state) assert.equal(item.x, item.v * times);
    }
  }
  for (const [name, values] of Object.entries(samples)) {
    values.sort((a, b) => a - b);
    console.log(n, name, "p50", values[15].toFixed(4), "ms p95", values[28].toFixed(4), "ms");
  }
}

for (const count of [1000, 10000, 100000]) measure(count);
