import assert from "node:assert/strict";
import test from "node:test";
import { environment, pack, parameterBytes, type SkyOptions } from "../src/settings.ts";

function lighting(options: SkyOptions) {
  const data = new Float32Array(parameterBytes / 4);
  pack(data, options);
  return environment(data);
}

test("desert dust is specified by vertical green optical depth above sea level", () => {
  const sunDirection = [0, 1, 0] as const;
  const dust = { dustOpticalDepth: 0.35, dustHeight: 1400 };
  for (const altitude of [0, 1400, 4200, 8000]) {
    const options = { sunDirection, position: [0, altitude, 0] as const };
    const clear = lighting(options);
    const hazy = lighting({ ...options, ...dust });
    const ratio = hazy.sunColor.map((v, i) => v / clear.sunColor[i]);
    const expected = Math.exp(-0.35 * Math.exp(-altitude / 1400));
    assert.ok(Math.abs(ratio[1] - expected) < 0.005);
    assert.ok(ratio[0] > ratio[1] && ratio[1] > ratio[2]);
  }
});

test("finite sources fade through the geometric horizon and remain lit higher up", () => {
  function intensity(y: number, altitude = 0) {
    const options = {
      multipleScattering: 1,
      sunDirection: [0, y, -1] as const,
      sunRadius: 0.007,
      position: [0, altitude, 0] as const,
      rayleigh: 0,
      mie: 0,
      ozone: 0,
    };
    return lighting(options).sunColor[0];
  }
  const noon = intensity(0.5);
  assert.equal(intensity(-0.008), 0);
  assert.ok(intensity(-0.003) > 0 && intensity(-0.003) < noon * 0.5);
  assert.ok(Math.abs(intensity(0) / noon - 0.5) < 0.001);
  assert.equal(intensity(0.008), noon);
  assert.equal(intensity(-0.008, 3200), noon);
});

test("twilight fog and ambient follow illumination while direct solar occlusion remains exact", () => {
  const air = { multipleScattering: 1, dustOpticalDepth: 0.04, sunRadius: 0.009, moonRadius: 0.01 };
  const dawn = lighting({ ...air, sunDirection: [0, -0.055, -1] });
  const sunrise = lighting({ ...air, sunDirection: [0, 0.034, -1] });
  const day = lighting(air);
  const total = lighting({ ...air, eclipse: { progress: 0.5 } });
  assert.deepEqual(dawn.sunColor, [0, 0, 0]);
  assert.deepEqual(total.sunColor, [0, 0, 0]);
  assert.ok(dawn.ambient[2] > 0 && dawn.fogColor[2] < day.fogColor[2] * 0.1);
  assert.ok(sunrise.fogColor[0] > sunrise.fogColor[2]);
  assert.ok(day.fogColor[2] > day.fogColor[0]);
  assert.ok(total.fogColor[2] > 0 && total.fogColor[2] < day.fogColor[2] * 0.1);
  assert.ok(total.ambient[2] < day.ambient[2] * 0.25);
});

test("optical controls validate their physical ranges and leave inactive transport unchanged", () => {
  for (const bad of [
    { multipleScattering: 1.01 },
    { multipleScattering: -0.1 },
    { multipleScattering: NaN },
    { dustOpticalDepth: -1 },
    { dustOpticalDepth: 2.01 },
    { dustHeight: 249 },
    { dustHeight: 8001 },
  ])
    assert.throws(() => lighting(bad), RangeError);
  const baseline = lighting({});
  assert.deepEqual(
    lighting({ multipleScattering: 0, dustOpticalDepth: 0, dustHeight: 250 }),
    baseline,
  );
});

test("unlit lower air receives cool fill from the high atmosphere at civil twilight", () => {
  const options = {
    multipleScattering: 1,
    sunDirection: [0, -0.06, -1] as const,
    sunRadius: 0.038,
    dustOpticalDepth: 0.036,
  };
  const dusk = lighting(options);
  const dark = lighting({ ...options, sunIntensity: 0 });
  assert.ok(dusk.ambient[2] > dusk.ambient[0] * 1.3);
  assert.ok(dusk.fogColor[2] > dusk.fogColor[0]);
  assert.ok(dark.fogColor[2] < dusk.fogColor[2] * 0.1);
});

test("the thinnest allowed dust layer retains its authored optical depth at zenith", () => {
  for (const dustHeight of [250, 500, 1200, 8000]) {
    const air = lighting({
      sunIntensity: 1,
      sunTint: [1, 1, 1],
      sunDirection: [0, 1, 0],
      rayleigh: 0,
      mie: 0,
      ozone: 0,
      dustOpticalDepth: 1,
      dustHeight,
    });
    assert.ok(Math.abs(-Math.log(air.sunColor[1]) - 1) < 0.001);
  }
});

test("A cloud flash uses world coordinates and a radius in metres without invalidating the air table", () => {
  const data = new Float32Array(parameterBytes / 4);
  const options = { position: [1200, 2000, -100] as const, metersPerUnit: 0.5, clouds: true };
  pack(data, options);
  const flash = {
    position: [1000, 2600, -200] as const,
    radius: 500,
    color: [0.25, 1, 2] as const,
  };
  assert.equal(
    pack(data, { ...options, clouds: { flash, wind: [12, 8] }, time: 40 }, data.slice()),
    false,
  );
  assert.deepEqual(
    Array.from(data.slice(64, 71), (v) => Number(v.toFixed(3))),
    [-0.1, 0.3, -0.05, 2, 0.25, 1, 2],
  );
  for (const invalid of [
    { radius: 0 },
    { color: [1, 2, -1] as const },
    { position: [0, Number.NaN, 1] as const },
  ])
    assert.throws(() => pack(data, { clouds: { flash: { ...flash, ...invalid } } }), RangeError);
  pack(data, { clouds: { coverage: 0, flash } });
  assert.ok(data.slice(64).every((n) => n === 0));
});
