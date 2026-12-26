import assert from "node:assert/strict";
import { test } from "node:test";
import { cast } from "../cast.ts";
import { trial } from "../combat/test/trial.ts";
import { conditions, lanterns } from "../lighting.ts";

test("blade contact throws a brief light onto the shield face nearest the knight", async () => {
  const { game, s } = await trial();
  const actors = cast(game.world, 3, 1);
  const guard = actors.foes[0];
  actors.hero.position = [-1, 0, 4];
  guard.position = [1, 0, 4];
  const sample = (hit: number) => {
    guard.hit = hit;
    return lanterns(s, actors, [0, 1, 3]);
  };
  const resting = sample(0);
  const lit = sample(0.37);
  assert.equal(lit.length, resting.length + 1);
  const light = lit.find(
    ({ position: [x, y, z] }) => x > -1 && x < 1 && y > 0.6 && y < 1.5 && z === 4,
  );
  assert.ok(light && light.intensity > 1);
  assert.deepEqual(sample(0), resting);
  guard.visible = false;
  assert.deepEqual(sample(0.37), sample(0));
});

test("sunlit paving gives way to blue shade on the crossing without a cut at either seal", async () => {
  const { game, s } = await trial();
  const actors = cast(game.world, 3, 1);
  function sample(z: number) {
    actors.hero.position = [0, 0, z];
    return conditions(s, actors);
  }
  const court = sample(0),
    span = sample(24),
    shrine = sample(52);
  assert.ok(court.environment.sunColor[0] > span.environment.sunColor[0] * 1.48);
  assert.ok(shrine.environment.sunColor[0] > span.environment.sunColor[0]);
  assert.ok(span.fog.color[2] > court.fog.color[2] * 1.1);
  let last = sample(-26);
  for (let z = -25.89; z < 56; z += 0.11) {
    const now = sample(z);
    for (let i = 0; i < 3; i++)
      assert.ok(Math.abs(now.environment.sunColor[i] - last.environment.sunColor[i]) < 0.075);
    last = now;
  }
});

test("the shrine darkens with the unfolding wings and clears after the final blow", async () => {
  const { game, s } = await trial();
  s.stage = "warden";
  const actors = cast(game.world, 3, 1);
  actors.hero.position = [0, 0, 52];
  const sky = () => conditions(s, actors);
  const bright = sky();
  const guardian = actors.foes[5];
  Object.assign(guardian, { action: "awaken", stage: 2, phase: 0 });
  assert.deepEqual(sky(), bright);
  guardian.phase = 0.47;
  const dusk = sky();
  guardian.phase = 1;
  const storm = sky();
  assert.ok(storm.environment.sunColor[2] > storm.environment.sunColor[0] * 1.85);
  assert.ok(bright.environment.sunColor[0] > dusk.environment.sunColor[0]);
  assert.ok(storm.environment.sunColor[0] < dusk.environment.sunColor[0]);
  s.phase = "victory";
  s.ended = 90;
  s.tick = 180;
  assert.deepEqual(sky().environment.sunColor, bright.environment.sunColor);
});

test("the court and shrine post lights sit at the glass, flicker in place and rewind", async () => {
  const { game, s } = await trial();
  const sample = (time: number) => {
    const actors = cast(game.world, time, 1);
    const lights = lanterns(s, actors, [0, 0, 0]);
    return lights.filter(
      (l) => Math.abs(l.position[0]) > 6 && l.position[1] < 2.4 && l.position[1] > 1.58,
    );
  };
  const start = sample(1.2),
    later = sample(1.52);
  assert.equal(start.length, 24);
  assert.deepEqual(start, sample(1.2));
  for (const [i, lamp] of start.entries()) {
    const [x, y, z] = lamp.position;
    const height = Math.abs(x) < 7 ? (z < 0 ? 1.128 : 0.974) : 0.906;
    assert.ok(Math.abs(y - 1.817 * height) < 0.01);
    assert.deepEqual(lamp.position, later[i].position);
    assert.notEqual(lamp.intensity, later[i].intensity);
    assert.ok(lamp.intensity > 5 && lamp.radius > y * 2);
  }
});

test("the meridian flare meets the lifted sword and fades to a steady glow", async () => {
  const { game, s } = await trial();
  s.phase = "victory";
  s.ended = 0;
  s.stage = "warden";
  s.tick = 190;
  const actors = cast(game.world, 3.17, 1);
  const tip = [4.91, 3.08, 51.84] as const;
  function sample(phase: number) {
    actors.hero.phase = phase;
    const lights = lanterns(s, actors, tip);
    assert.equal(lights.length, 27);
    const beam = lights.find((l) => l.position === tip);
    assert.ok(beam);
    return beam.intensity;
  }
  const low = sample(0),
    peak = sample(0.67),
    held = sample(1);
  assert.ok(peak > held * 1.34 && held > low * 2);
  assert.equal(low, sample(0));
});

test("a blow casts a red rim that recedes before retry and leaves the blade dim", async () => {
  const { s, game } = await trial();
  s.phase = "down";
  s.ended = s.tick;
  const tip = [0, 0.03, 0] as const;
  const sample = (age: number) => {
    s.tick = s.ended + age;
    const actors = cast(game.world, s.tick / 60, 1);
    const lights = lanterns(s, actors, tip);
    const rim = lights.find((l) => l.color[0] > l.color[1] * 4);
    const blade = lights.find((l) => l.position === tip);
    assert.ok(blade && rim);
    return { rim: rim.intensity, blade: blade.intensity, sky: conditions(s, actors).post };
  };
  const start = sample(0),
    end = sample(92);
  assert.ok(start.rim > end.rim * 2 && start.blade > end.blade * 2);
  assert.ok(start.sky.saturation > end.sky.saturation);
  assert.deepEqual(sample(0), start);
});
