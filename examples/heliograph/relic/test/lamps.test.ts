import assert from "node:assert/strict";
import { test } from "node:test";
import type { Vec3 } from "@crystal/geometry";
import { relicSites } from "../index.ts";
import { field } from "./field.ts";

interface Lamp {
  type: "point";
  radius: number;
  intensity: number;
  position: Vec3;
  color: Vec3;
}
test("the flood gates guide a night flight and relinquish their local light budget", () => {
  const { city } = field(),
    { city: other } = field();
  try {
    const p = relicSites[1].position;
    const lights = (): readonly Lamp[] => city.lights();
    function survey(time: number, darkness: number, active: number) {
      city.update(p, time, active, p, darkness);
      return structuredClone(lights());
    }
    const day = survey(33, 0, 0);
    const night = survey(33, 1, 1);
    assert.ok(night.length >= 7 && night.length <= 24);
    assert.equal(other.lights().length, 0);
    assert.ok(
      night.every(
        (l) =>
          l.type === "point" &&
          l.intensity > 0 &&
          l.radius > 0 &&
          l.position.every(Number.isFinite),
      ),
    );
    const sum = (lights: readonly Lamp[]) => lights.reduce((n, l) => n + l.intensity, 0);
    assert.ok(sum(night) > sum(day) * 6);
    assert.ok(
      night.some((l) => l.color[2] > l.color[0]) && night.some((l) => l.color[0] > l.color[2]),
    );
    assert.notDeepEqual(night, survey(56, 1, 1));
    const far: Vec3 = [14568, 3456, -13266];
    city.update(far, 22, 1, p, 1);
    assert.equal(lights().length, 0);
    assert.deepEqual(survey(33, 1, 1), night);
  } finally {
    city.destroy();
    other.destroy();
  }
  assert.equal(city.lights().length, 0);
});
test("local reflection capture sees only backlit enamel and marker glass as emissive", () => {
  const { city, meshes } = field();
  try {
    const p = relicSites[1].position;
    let fixtures = 0;
    for (const row of city.update(p, 14.88, 0.91, p, 1)) {
      const count = row.instances.filter((i) => (i.emissive ?? 0) > 0).length;
      if (!count) continue;
      fixtures += count;
      const v = meshes.get(row.mesh)?.vertices;
      assert.ok(v);
      for (let i = 11; i < v.length; i += 12) {
        const tag = Math.round(10 * v[i]);
        assert.ok(tag === 3 || tag === 5, "non-emissive housing entered a probe as a lamp");
      }
    }
    assert.ok(fixtures > 20);
  } finally {
    city.destroy();
  }
});
