import assert from "node:assert/strict";
import { test } from "node:test";
import { assertDistinctFaces } from "../../test/faces.ts";
import { createErg, ergSite } from "../index.ts";
import { heightAt } from "./dunes.ts";
import { points, recorder } from "./recorder.ts";

test("Spars, rotor fittings and carrier panels have distinct outer surfaces", () => {
  const render = recorder();
  const field = createErg(render, heightAt);
  try {
    field.update(ergSite, 1, 0, ergSite, 0);
    for (const part of render.meshes.values()) assertDistinctFaces(part, 0.12);
  } finally {
    field.destroy();
  }
});

test("the wind station rises above the ridge and leaves the survey deck clear across the north approach", () => {
  assert.deepEqual(ergSite, [11712, 132, 12544]);
  const [x, y, z] = ergSite;
  assert.ok(Math.abs(heightAt(x, z) - 93.0625) < 0.04);
  const render = recorder();
  const field = createErg(render, heightAt);
  for (const t of [0, 0.4, 1]) {
    const batches = field.update([x, y + 71, z - 42], t * 18, t, ergSite, t);
    let peak = 0,
      deck = -Infinity,
      edge = 0;
    points(batches, render.meshes, ergSite, (x, y, z) => {
      if (z < 0 && z > -600 && Math.abs(x) < 55) deck = Math.max(deck, y);
      if (Math.hypot(x, z) <= 55) deck = Math.max(deck, y);
      if (z > 60 && z < 500 && Math.abs(x) < 510) {
        peak = Math.max(peak, y);
        if (y > 310) edge = Math.max(edge, Math.abs(x));
      }
    });
    assert.ok(Math.abs(deck) < 0.005, String(deck));
    assert.ok(peak > 420 && edge > 365);
  }
  field.destroy();
  assert.equal(render.live(), 0);
});

test("the helical collector turns about a fixed shaft, rewinds and never uploads meshes per frame", () => {
  const r = recorder();
  const field = createErg(r, heightAt);
  const n = r.meshes.size;
  function sample(t: number) {
    const list = field.update(ergSite, t, 0, ergSite, 0);
    const spin = list.find((b) => String(b.instances[0].motionId).includes("/rotor/"));
    assert.ok(spin && !spin.castShadow);
    return spin.instances[0].model.slice();
  }
  const a = sample(3),
    b = sample(6);
  assert.notDeepEqual(a, b);
  assert.deepEqual(a.slice(12), b.slice(12));
  assert.deepEqual(sample(3), a);
  assert.equal(n, r.meshes.size);
  field.destroy();
});

test("a failed upload, bad ground, a hidden site and shutdown leave no active resources", () => {
  const r = recorder(4);
  assert.throws(() => createErg(r, heightAt), /Upload/);
  assert.equal(r.live(), 0);
  const ok = recorder();
  assert.throws(() => createErg(ok, () => Number.NaN), /height/);
  assert.equal(ok.live(), 0);
  const field = createErg(ok, heightAt);
  assert.throws(() => field.update(ergSite, Number.NaN, 0, ergSite, 0), /controls/);
  assert.equal(field.update([-16000, 1800, -1200], 8, 0, ergSite, 1).length, 0);
  assert.equal(field.lights().length, 0);
  field.destroy();
  field.destroy();
  assert.throws(() => field.update(ergSite, 2, 0, ergSite, 1), /released/);
  assert.equal(field.lights().length, 0);
  assert.equal(field.inspect().bytes, 0);
  assert.equal(ok.live(), 0);
});

test("both banks of sounding tubes retain their suspension points as the wind shifts", () => {
  const r = recorder(),
    field = createErg(r, heightAt);
  function ring(t: number, active: number) {
    const row = field
      .update(ergSite, t, active, ergSite, 0)
      .find((b) => String(b.instances[0].motionId).includes("/chime/"));
    assert.ok(row && !row.castShadow && row.instances.length >= 16);
    return row.instances.map(({ model, parameter }) => ({
      m: model.slice(),
      light: parameter ?? 0,
    }));
  }
  const a = ring(0.19, 0),
    b = ring(9.814, 1);
  for (const [index, { m, light }] of a.entries()) {
    const n = b[index];
    assert.ok(Math.abs(m[12] - ergSite[0]) > 154);
    assert.deepEqual(m.slice(12), n.m.slice(12));
    assert.notDeepEqual(m, n.m);
    assert.ok(n.light > light);
  }
  assert.deepEqual(ring(0.19, 0), a);
  field.destroy();
});

test("the auxiliary turbine counter-rotates above the windward shaft, clear of the helical wheel", () => {
  const r = recorder(),
    field = createErg(r, heightAt);
  function heading(t: number) {
    const rows = field.update(ergSite, t, 0, ergSite, 0);
    const rotor = (name: string) => {
      const b = rows.find((b) => String(b.instances[0].motionId).includes(`/${name}/`));
      assert.ok(b);
      const m = b.instances[0].model;
      return Math.atan2(m[8], m[10]);
    };
    const crown = rows.filter((b) => String(b.instances[0].motionId).includes("/crown/"));
    points(crown, r.meshes, ergSite, (x, y, z) => {
      assert.ok(y > 337 && y < 415 && Math.hypot(x, z - 242) < 55);
    });
    return [rotor("crown"), rotor("rotor")];
  }
  const a = heading(0),
    b = heading(0.5);
  assert.ok((a[0] - b[0]) * (a[1] - b[1]) < 0);
  field.destroy();
});
