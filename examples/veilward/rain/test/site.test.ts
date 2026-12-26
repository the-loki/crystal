import assert from "node:assert/strict";
import { test } from "node:test";
import { skyFlash, thunder } from "../index.ts";

test("Thunder follows a soft single sky flash, once per fixed-step window with at least 13s quiet", () => {
  let last = -Infinity,
    episodes = 0,
    previous = 0,
    peak = 0;
  const cracks: number[] = [];
  for (let i = 0; i < 60 * 240; i++) {
    const t = i / 60,
      flash = skyFlash(t);
    assert.ok(flash >= 0 && flash <= 1);
    assert.ok(Math.abs(flash - previous) < 0.178, "avoid abrupt exposure changes");
    if (!previous && flash) episodes++;
    previous = flash;
    peak = Math.max(peak, flash);
    if (thunder(t)) {
      assert.ok(t - last >= 13);
      assert.ok(skyFlash(t - 2.22) > 0.66);
      assert.equal(thunder(t - 1e-5), false);
      assert.equal(thunder(t + 0.015), true);
      assert.equal(thunder(t + 1 / 60), false);
      last = t;
      cracks.push(t);
    }
  }
  assert.ok(episodes >= 9 && episodes <= 16);
  assert.ok(peak > 0.73);
  assert.equal(cracks[0], 7.65);
  assert.equal(episodes, cracks.length);
  for (const t of [-1, NaN, Infinity]) {
    assert.equal(thunder(t), false);
    assert.equal(skyFlash(t), 0);
  }
});

import type { Vec3 } from "@crystal/geometry";
import type { DynamicMesh, Renderer } from "@crystal/renderer";
import { Memory } from "@crystal/resources";
import { createRain, rainSurfaceWGSL } from "../index.ts";

const eye: Vec3 = [-0.512, 2.491, -30.31],
  aim: Vec3 = [0, 1.076, -20.87];
function stage(fail = false) {
  let alive = 0,
    writes = 0;
  let data = new Float32Array();
  const renderer: Pick<Renderer, "createDynamicMesh" | "createMaterial"> = {
    createMaterial({ variant = 0 } = {}) {
      assert.ok(variant >= 800 && variant < 850);
      alive++;
      return {
        masked: false,
        maskRevision: 0,
        invalidateMask() {},
        destroy() {
          alive--;
        },
      };
    },
    createDynamicMesh(d) {
      if (fail) throw Error("rain upload");
      assert.equal(d.vertices.length, d.indices.length * 8);
      alive++;
      return {
        revision: 0,
        write(v: Float32Array) {
          writes++;
          assert.equal(v.length, d.vertices.length);
          assert.ok(v.every(Number.isFinite));
          data = v.slice();
        },
        destroy() {
          alive--;
        },
      } as DynamicMesh;
    },
  };
  return {
    renderer,
    get alive() {
      return alive;
    },
    get writes() {
      return writes;
    },
    get data() {
      return data;
    },
  };
}
test("Rain keeps a bounded transparent pass with deterministic, wind-swept world streaks", () => {
  const probe = stage();
  const memory = new Memory();
  const rain = createRain(probe.renderer, { memory });
  assert.equal(rain.batches.length, 1);
  assert.ok(rain.batches[0].transparent && rain.batches[0].castShadow === false);
  assert.ok(rainSurfaceWGSL.includes("materialVariant"));
  assert.equal(rain.batches[0].instances.length, 0);
  rain.update(eye, aim, 0.376, 0.8);
  assert.equal(rain.batches[0].instances.length, 1);
  const before = probe.data;
  assert.ok(rain.stats.streaks > 300);
  assert.ok(rain.stats.quads <= rain.stats.capacity);
  assert.ok(rain.stats.bytes <= 1024 * 1024);
  assert.equal(memory.usage().ram.used, rain.stats.bytes);
  assert.equal(rain.stats.uploaded, before.byteLength);
  let diagonal = 0;
  for (let i = 0; i < before.length; i += 48) {
    if (Math.round(before[i + 11] * 10) !== 1) continue;
    const h = before[i + 25] - before[i + 1],
      x = before[i + 24] - before[i];
    if (Math.abs(h) > 0.093 && Math.abs(x) > 0.016) diagonal++;
  }
  assert.ok(diagonal > 200);
  rain.update(eye, aim, 0.376, 0.8);
  assert.equal(probe.writes, 1);
  assert.equal(rain.stats.uploaded, 0);
  rain.update(eye, aim, 0.792, 0.8);
  assert.notDeepEqual(probe.data, before);
  rain.update(eye, aim, 0.376, 0.8);
  assert.deepEqual(probe.data, before);
  rain.update(eye, aim, 0.376, 0);
  assert.equal(rain.batches[0].instances.length, 0);
  assert.equal(rain.stats.quads, 0);
  rain.destroy();
  rain.destroy();
  assert.equal(memory.status().count, 0);
  assert.equal(probe.alive, 0);
  assert.throws(() => rain.update(eye, aim, 1, 0.5));
});
test("Drops hit wet paving and the lower reservoir, with localized splashes and drifting spray", () => {
  const probe = stage();
  const rain = createRain(probe.renderer);
  function contact(a: Vec3, b: Vec3, time: number) {
    rain.update(a, b, time, 0.82);
    const v = probe.data;
    const hits: Vec3[] = [];
    for (let i = 0; i < rain.stats.quads * 48; i += 48) {
      const mode = Math.round(10 * v[i + 11]);
      if (mode === 2 || mode === 3) {
        hits.push([(v[i] + v[i + 36]) / 2, v[i + 1], (v[i + 2] + v[i + 38]) / 2]);
        for (let j = 12; j < 48; j += 12) assert.equal(v[i + 1], v[i + j + 1]);
      }
    }
    assert.equal(hits.length, rain.stats.ripples);
    return hits;
  }
  const path = contact(eye, aim, 0.376);
  assert.ok(path.length > 28);
  assert.ok(
    path.every(
      ([x, y, z]) =>
        y > 0.018 && y < 0.034 && ((Math.abs(x) <= 6.07 && z >= -32) || Math.hypot(x, z) < 16.1),
    ),
  );
  assert.ok(rain.stats.splashes > 5 && rain.stats.mist > 1);
  const water = contact([23.58, -14.538, 40.234], [23.55, -19.13, 46.3], 1.192);
  assert.ok(water.filter(([, y]) => y > -21 && y < -20.91).length > 23);
  const high = contact([0.239, 31.32, 34], [1, 12, 41], 1.038);
  assert.equal(high.length, 0);
  rain.destroy();
});
test("The storm keeps fireflies by the verge and branches lightning behind the courts only during a flash", () => {
  const probe = stage();
  const rain = createRain(probe.renderer);
  const view: Vec3 = [1.71, 1.81, 16.87],
    look: Vec3 = [0, 3.64, 27.71];
  rain.update(view, look, 4.5, 0.72);
  assert.equal(rain.stats.bolts, 0);
  assert.ok(rain.stats.flies >= 3 && rain.stats.flies <= 42);
  const t = 326 / 60;
  rain.update(view, look, t, 0.72);
  assert.ok(rain.stats.bolts > 40 && rain.stats.bolts < 310);
  const v = probe.data;
  let count = 0;
  for (let i = 0; i < 48 * rain.stats.quads; i += 48) {
    const type = Math.round(v[i + 11] * 10);
    if (type === 6) {
      assert.ok(Math.abs(v[i]) > 3.78);
      assert.ok(v[i + 1] > 0.16 && v[i + 1] < 3.7);
    }
    if (type === 7) {
      assert.ok(v[i + 1] > 10 && v[i + 2] > 77);
      count++;
    }
  }
  assert.equal(count, rain.stats.bolts);
  rain.update(eye, aim, 6.48, 1);
  assert.equal(rain.stats.bolts, 0);
  rain.destroy();
});
test("Full-strength rain across chase, pool, overhead and flash frames remains below half a MiB without drops", () => {
  const probe = stage();
  const rain = createRain(probe.renderer);
  assert.ok(rain.stats.bytes <= 512 * 1024);
  let peak = 0;
  for (let i = 0; i < 96; i++) {
    const time = (i % 47) / 60 + 5.12;
    const alt = [1.16, 2.4, 4.6, 8.1, 12.4, 19, 22, 33, -9.8, -16][i % 10];
    const x = Math.sin(i * 0.31) * 9;
    const v = Math.PI * Math.sin(i * 0.531) * 0.5;
    const camera: Vec3 = [x, alt, -31 + (i % 105)],
      target: Vec3 = [
        x + Math.cos(i) * Math.cos(v),
        alt + Math.sin(v),
        camera[2] + Math.sin(i) * Math.cos(v),
      ];
    rain.update(camera, target, time, 1);
    assert.equal(rain.stats.discarded, 0);
    assert.ok(rain.stats.flies <= 42);
    peak = Math.max(peak, rain.stats.quads);
  }
  assert.ok(peak > 1500);
  rain.destroy();
});
test("Bad view samples fail before upload, while a failed allocation releases the pass", () => {
  for (const mode of ["ticket", "mesh"]) {
    const memory = new Memory(mode === "ticket" ? { ram: 128 } : {});
    const probe = stage(mode === "mesh");
    assert.throws(
      () => createRain(probe.renderer, { memory }),
      mode === "mesh" ? /rain upload/ : /Rain vertices/,
    );
    assert.equal(memory.status().count, 0);
    assert.equal(probe.alive, 0);
  }
  const probe = stage();
  const rain = createRain(probe.renderer);
  assert.throws(() => rain.update(eye, [1, NaN, 1], 0.4, 0.9));
  assert.throws(() => rain.update(eye, aim, Infinity, 0.4));
  assert.throws(() => rain.update(eye, aim, 0.1, NaN));
  assert.equal(probe.writes, 0);
  rain.update(eye, eye, 0.77, 1.31);
  const sample = probe.data;
  rain.update(eye, eye, 0.77, 1);
  assert.equal(probe.writes, 1);
  assert.equal(probe.data, sample);
  rain.update(eye, aim, 1, -2);
  assert.equal(rain.stats.quads, 0);
  assert.equal(probe.writes, 1);
  rain.destroy();
});
test("A failed frame upload never marks that camera sample as current", () => {
  const probe = stage();
  const original = probe.renderer.createDynamicMesh;
  let reject = true;
  probe.renderer.createDynamicMesh = (data) => {
    const mesh = original(data);
    const upload = mesh.write;
    mesh.write = (vertices) => {
      if (reject) throw Error("device write rejected");
      upload(vertices);
    };
    return mesh;
  };
  const rain = createRain(probe.renderer);
  assert.throws(() => rain.update(eye, aim, 1, 0.77), /rejected/);
  reject = false;
  rain.update(eye, aim, 1, 0.77);
  assert.equal(probe.writes, 1);
  assert.equal(rain.batches[0].instances.length, 1);
  rain.destroy();
});

test("footfalls throw spray from the planted sole and leave fading rings on wet stone", () => {
  const { renderer } = stage(),
    rain = createRain(renderer);
  const draw = (time: number) => {
    rain.update(eye, aim, time, 0.75);
    return { ...rain.stats };
  };
  const at = 1.19;
  const rest = draw(at);
  rain.footprint([0.13, 0, -25], 1.1, 0.16, 1);
  const wet = draw(at);
  assert.ok(wet.ripples > rest.ripples);
  assert.ok(wet.splashes > rest.splashes + 10);
  assert.equal(wet.discarded, 0);
  rain.reset();
  assert.deepEqual(draw(at), rest);
  rain.footprint([0.13, 0, -25], 1.1, 0.16, 1);
  const gone = draw(1.9);
  rain.reset();
  assert.deepEqual(draw(1.9), gone);
  rain.destroy();
});
