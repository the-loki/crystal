import assert from "node:assert/strict";
import { test } from "node:test";
import { Game, World } from "@crystal/core";
import { BudgetError, Memory } from "@crystal/resources";
import { crossing, probe, volume } from "@crystal/volumes";
import { itinerary, stand } from "../../survey/route.ts";
import { createClimate } from "../climate.ts";
import { forecast, surfaceWeather, waveWind } from "../sky.ts";

test("The aircraft samples weather in ECS and enters and leaves a bank without leaking its footprint", async () => {
  const game = new Game(),
    memory = new Memory();
  const { world } = game;
  const events: string[] = [];
  const sky = createClimate(world, memory);
  game.use({
    name: "weather",
    systems: [
      ...sky.systems,
      {
        phase: "late",
        run({ events: stream }) {
          for (const { value } of stream.read(crossing)) events.push(value.type);
        },
      },
    ],
  });
  assert.ok(sky.zones.stats().volumes >= 8);
  assert.equal(world.query(probe).size, 1);
  assert.ok(memory.status().ram.used > 0);
  const places = itinerary.map((s) => s.target);
  for (const position of [stand, ...places]) {
    sky.follow(position);
    await game.step();
  }
  assert.ok(events.includes("enter") && events.includes("leave"));
  const [lake, erg, ridge, gorge, pit, solar] = places.map((p) => sky.sample(p));
  assert.ok(
    lake.salt > 0.5 && erg.sand > 0.8 && ridge.rain > 0.8 && gorge.mist > 0.6 && pit.mineral > 0.68,
  );
  assert.ok(solar.rain === 0 && solar.sand === 0);
  assert.ok(erg.rain === 0 && lake.mineral === 0);
  assert.deepEqual(ridge, sky.sample(places[2]));
  assert.equal(sky.sample([12804, 9000, -1552]).rain, 0);
  await game.dispose();
  sky.destroy();
  assert.equal(world.query(probe).size + world.query(volume).size, 0);
  assert.equal(memory.status().ram.used, 0);
});

test("Weather rolls back all entities on a failed memory reservation", () => {
  const world = new World(),
    memory = new Memory({ ram: 16 });
  assert.throws(() => createClimate(world, memory), BudgetError);
  assert.equal(world.query(volume).size + world.query(probe).size, 0);
  assert.equal(memory.status().ram.used, 0);
});
test("Regional weather is continuous at cruise speed, permits clear air and respects a total solar transit", () => {
  const sky = createClimate(new World(), new Memory());
  const station = (i: number) => sky.sample(itinerary[i].target);
  const clear = sky.sample(stand),
    erg = station(1),
    ridge = station(2);
  const sun = forecast(clear, 0);
  const dust = forecast(erg, 0);
  const storm = forecast(ridge, 0);
  const totality = forecast(station(5), 1, 0.5);
  const wet = surfaceWeather(ridge, 0.93, 18);
  assert.deepEqual(wet, [ridge.rain, 0.93, 0, waveWind(ridge, 18)]);
  assert.equal(surfaceWeather(erg, 0, 18)[2], erg.sand);
  assert.deepEqual(surfaceWeather(clear, 0, 18).slice(0, 3), [0, 0, 0]);
  assert.ok(dust.sky.dustOpticalDepth > sun.sky.dustOpticalDepth * 4);
  assert.ok(storm.sky.clouds.coverage > sun.sky.clouds.coverage + 0.22);
  assert.ok(storm.sky.clouds.coverage < 0.53);
  assert.ok(storm.sky.clouds.storm > 0.75);
  assert.equal(storm.sky.clouds.thickness, 4200);
  assert.equal(sun.sky.clouds.storm, 0);
  assert.ok(waveWind(ridge) > waveWind(erg) && waveWind(erg) > waveWind(clear));
  assert.ok(waveWind(clear) > 0 && waveWind({ sand: 1, rain: 1 }) <= 1);
  assert.ok(totality.sky.clouds.coverage < 0.03);
  assert.equal(totality.sky.eclipse?.progress, 0.5);
  assert.ok(totality.post.exposure > sun.post.exposure);
  assert.ok(storm.fog.volumes.some((v) => v.shape.type === "capsule"));
  assert.ok(storm.fog.layers.length >= 2);
  const mine = forecast(station(4), 0).fog.volumes.filter(
    (v) => v.shape.type === "capsule" && v.shape.a[2] < -3000,
  );
  assert.equal(mine.length, 8);
  assert.ok(
    mine.every(
      (v) => v.shape.type === "capsule" && v.shape.b[1] > v.shape.a[1] && v.shape.radius < 70,
    ),
  );
  assert.ok(
    storm.fog.volumes.every((v) => v.noise?.velocity && Math.hypot(...v.noise.velocity) > 0),
  );
  assert.ok(dust.sky.dustOpticalDepth < 0.21);
  assert.ok(forecast(station(4), 0).fog.layers[0].density < 0.00009);
  let last = sky.sample([12000, 1600, 12600]);
  for (let i = 12600; i >= -12200; i -= 5) {
    const next = sky.sample([12000, 1600, i]);
    for (const key of ["rain", "sand", "salt", "mist", "mineral"] as const) {
      assert.ok(next[key] >= 0 && next[key] <= 1);
      assert.ok(Math.abs(next[key] - last[key]) < 0.012, `${key} ${i}`);
    }
    last = next;
  }
  sky.destroy();
});
