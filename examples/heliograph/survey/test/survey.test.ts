import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { after, type TestContext, test } from "node:test";
import { gunzipSync } from "node:zlib";
import { Game } from "@crystal/core";
import { createPhysics, physicsSystem, pose } from "@crystal/physics";
import { Memory } from "@crystal/resources";
import { heightmap } from "@crystal/streaming/clipmap";
import { createFlight, flight, pilot } from "../../flight/index.ts";
import { createWetland } from "../../oasis/placement.ts";
import { railTraffic } from "../../rail/traffic.ts";
import { stationHulls } from "../../stations.ts";
import { decodeRelief } from "../../terrain/codec.ts";
import { plateau, side } from "../../terrain/layout.ts";
import { outcrops } from "../../terrain/rocks.ts";
import { ids } from "../../tour/views.ts";
import { progress, type SurveyInput, startSurvey, station, survey, surveyEvent } from "../index.ts";
import { itinerary } from "../route.ts";
import { rest } from "../state.ts";
import { contracts } from "../trials.ts";

const source = readFileSync(new URL("../../assets/basin.bin.gz", import.meta.url));
const { heightAt: terrain } = heightmap({
  ...plateau,
  values: decodeRelief(gunzipSync(source), side),
});
const wetland = createWetland(terrain);
after(() => wetland.destroy());
const { heightAt, levelAt } = wetland;
const colliders = [...stationHulls(terrain, wetland), ...outcrops(terrain, wetland.allowsPlant)];

async function launch(t: TestContext) {
  const memory = new Memory();
  const game = new Game<SurveyInput>();
  const { world } = game;
  const { id, physics, plugin, canWarp } = createFlight<SurveyInput>(world, {
    heightAt,
    levelAt,
    moving: railTraffic,
    colliders,
    memory,
  });
  const solver = await createPhysics({ ...physics, memory });
  const mission = startSurvey(world, id, { heightAt, canWarp, colliders });
  const log: string[] = [];
  game
    .use(physicsSystem(solver))
    .use(plugin)
    .use(mission)
    .use({
      name: "survey-recorder",
      systems: [
        {
          phase: "late",
          run({ events }) {
            for (const { value } of events.read(surveyEvent)) log.push(value.type);
          },
        },
      ],
    });
  t.after(async () => {
    await game.dispose();
    assert.equal(memory.status().count, 0);
  });
  const s = world.singleton(survey);
  const aircraft = world.require(id, flight);
  const position = () => world.require(id, pose).position;
  const commands = world.require(id, pilot);
  const contacts = s.stations.map((entity) => world.require(entity, station));
  return { s, aircraft, position, commands, contacts, game, log };
}

test("The radio channels use the flight ECS world and an analog input hands back the controls", async (t) => {
  const { s, game, aircraft, commands, position, contacts } = await launch(t);
  assert.equal(contacts.length, 6);
  assert.equal(aircraft.grounded, true, "No landing pad underneath the gear");
  await game.step(10);
  assert.equal(s.phase, "dock");
  assert.equal(s.elapsed, 0);
  game.send({ type: "launch" });
  await game.step(240);
  assert.equal(s.director, true);
  assert.ok(aircraft.speed > 90);
  assert.ok(position()[2] < 8350);
  game.send({
    type: "axes",
    thrust: 0.46,
    turn: 0.5,
    boost: false,
    lift: -0.7,
    pitch: 0,
    brake: false,
  });
  await game.step(6);
  assert.equal(commands.throttle, 0.46);
  assert.equal(commands.turn, 0.5);
  assert.equal(s.director, false);
  game.send({ type: "restart" });
  await game.step(5);
  assert.ok(aircraft.grounded);
  assert.equal(s.elapsed, 0);
  assert.equal(s.director, false);
});

test("Flying the route without transmitting never claims the first contact", async (t) => {
  const { game, s, aircraft, contacts, log } = await launch(t);
  game.send({ type: "launch" });
  await game.step(2800);
  assert.equal(aircraft.crashed, false);
  assert.ok(s.locked);
  assert.equal(contacts[0].signal, 0);
  game.send({ type: "scan", down: true });
  await game.step(60);
  assert.ok(contacts[0].signal > 0 && contacts[0].signal < 1);
  game.send({ type: "scan", down: false });
  await game.step(300);
  assert.equal(contacts[0].signal, 0);
  game.send({ type: "scan", down: true });
  await game.step(300);
  assert.equal(contacts[0].signal, 1);
  assert.equal(log.filter((type) => type === "link").length, 1);
  assert.equal(s.cut, 2, "Entering and leaving the instrument view each reset temporal history");
  assert.equal(s.leg, 1);
  game.send({ type: "recover" });
  await game.step(2);
  assert.equal(s.leg, 1);
  assert.equal(s.recoveries, 1);
  assert.equal(contacts[0].signal, 1);
});

test("Six station approaches complete the eclipse without teleporting or ignoring collision", async (t) => {
  const { s, game, aircraft, position, contacts, log } = await launch(t);
  let underBridge = false;
  game.send({ type: "launch" });
  for (let i = 0; i < 60 * 480 && s.phase !== "report"; i++) {
    if (s.locked !== s.scanning) game.send({ type: "scan", down: s.locked });
    await game.step();
    if (s.leg === 3 && Math.abs(position()[2] - 6392) < 7 && position()[1] < 320)
      underBridge = true;
    if (aircraft.crashed)
      assert.fail(JSON.stringify({ at: position(), state: progress(game.world, heightAt), i }));
  }
  assert.equal(s.phase, "report", JSON.stringify({ at: position(), s, aircraft }));
  assert.ok(s.distance > 80000);
  assert.ok(underBridge);
  assert.equal(s.recoveries, 0);
  assert.equal(log.filter((type) => type === "link").length, 6);
  assert.equal(log.filter((type) => type === "totality").length, 1);
  assert.ok(contacts.every((c) => c.signal === 1));
  assert.ok(s.peak > 305);
  assert.equal(itinerary[s.leg].key, "solar");
});

test("The director threads the river below the viaduct and rises over the weather station", () => {
  const crossing = itinerary.find((t) => t.key === "gorge");
  assert.ok(crossing);
  const low = crossing.path.filter(
    ([x, y, z]) => Math.abs(x + 7790) < 48 && y < 350 && Math.abs(z - 6392) < 220,
  );
  assert.ok(low.length >= 2);
  assert.ok(crossing.target[1] > 528);
});
test("One continuous key hold cannot collect remote channels or unlock the top flight grade", async (t) => {
  const { game, s, contacts } = await launch(t);
  game.send({ type: "launch" });
  game.send({ type: "scan", down: true });
  await game.step(2000);
  assert.ok(s.locked);
  assert.equal(contacts[0].signal, 0);
  game.send({ type: "scan", down: false });
  game.send({ type: "scan", down: true });
  await game.step(300);
  assert.equal(s.leg, 1);
  await game.step(3300);
  assert.ok(s.locked);
  assert.equal(contacts[1].signal, 0);
});

test("The grade rewards taking the stick while low and resets after a new expedition", async (t) => {
  const { s, game, contacts } = await launch(t);
  s.contacts = 45;
  s.manual = 0;
  s.peak = 309;
  s.low = 4200;
  assert.notEqual(progress(game.world, heightAt).score.grade, "S");
  s.manual = 12600;
  assert.equal(progress(game.world, heightAt).score.grade, "S");
  game.send({ type: "restart" });
  await game.step();
  assert.equal(s.manual, 0);
  assert.ok(contacts.every((c) => c.hits === 0 && c.linkedAt === 0));
});

test("Every scheduled checkpoint recovers with a clear approach and a continuous departure", async (t) => {
  const { s, game, aircraft, position } = await launch(t);
  game.send({ type: "launch" });
  await game.step();
  for (const [leg, row] of itinerary.entries())
    for (let node = 0; node <= row.path.length; node++) {
      s.leg = leg;
      s.node = node;
      const expected = s.recoveries;
      game.send({ type: "recover" });
      await game.step(2);
      assert.equal(s.recoveries, expected + 1);
      assert.ok(
        !aircraft.crashed && aircraft.clearance > 1,
        JSON.stringify({ leg, node, position: position(), aircraft }),
      );
      await game.step(146);
      assert.ok(!aircraft.crashed, JSON.stringify({ leg, node, position: position(), aircraft }));
    }
});

test("The flight desk offers water surveying, braking, train tracking and waterfall exposures", () => {
  assert.deepEqual(
    contracts.slice(4).map((c) => c.id),
    ["transect", "spillway", "convoy", "prism"],
  );
});

async function fieldwork(
  id: string,
  { game, s, aircraft }: Pick<Awaited<ReturnType<typeof launch>>, "game" | "s" | "aircraft">,
) {
  const push = async (ticks: number, axes: Partial<ReturnType<typeof rest>> = {}) => {
    game.send({ type: "axes", ...rest(), ...axes });
    await game.step(ticks);
  };
  const expose = async (count: number) => {
    assert.ok(s.locked, JSON.stringify({ state: s.journal, flight: aircraft }));
    game.send({ type: "scan", down: true });
    await game.step(count);
    game.send({ type: "scan", down: false });
    await game.step();
  };
  if (id === "transect") await push(307, { thrust: 1, boost: true });
  if (id === "spillway") {
    await push(489, { thrust: 1 });
    await push(198, { brake: true });
  }
  if (id === "convoy") {
    for (let i = 0; i < 125 && !s.locked; i++) {
      const point = s.journal.subject;
      assert.ok(point);
      const goal = Math.atan2(point[0] - s.last[0], s.last[2] - point[2]);
      await push(1, { turn: Math.sign(Math.sin(goal - aircraft.heading)) });
    }
    await push(2);
    await expose(112);
  }
  if (id === "prism") {
    await expose(49);
    for (let i = 0; i < 2; i++) {
      await push(90, { lift: -1 });
      await push(62);
      await expose(49);
    }
  }
}

for (const c of contracts)
  test(`The ${c.id} approach flies from the apron without a warp and hands the task to the pilot`, async (t) => {
    const { game, s, log, position, aircraft } = await launch(t);
    game.send({ type: "track", site: c.id });
    await game.step(1);
    assert.equal(s.phase, "roam");
    assert.ok(s.director);
    assert.equal(contracts[s.journal.selected].id, c.id);
    let settle = 0;
    for (let step = 0; step < 7600 && s.journal.stage !== "hold" && !aircraft.crashed; step += 10) {
      if (s.journal.stage === "align") settle += 10;
      await game.step(10);
    }
    assert.ok(
      settle <= (c.id === "prism" ? 565 : c.id === "spillway" ? 435 : 340),
      `${c.id} spent ${settle} ticks hovering before handoff`,
    );
    const debug = () =>
      JSON.stringify({
        id: c.id,
        position: position(),
        age: s.age,
        f: aircraft,
        j: s.journal,
        log,
      });
    assert.ok(!aircraft.crashed && s.journal.stage === "hold", debug());
    assert.ok(s.age > 650 && s.age < 7200 && s.recoveries === 0 && !s.practice, debug());
    assert.ok(Math.hypot(...position().map((x, i) => x - c.approach[i])) < 8, debug());
    assert.ok(Math.cos(c.heading - aircraft.heading) > 0.99998, debug());
    assert.equal(s.journal.seals.filter(Boolean).length, 0);
    if (c.id === "eastport") {
      game.send({ type: "axes", ...rest(), lift: -1 });
      await game.step(318);
    } else if (c.id === "beacon") {
      assert.ok(s.locked, debug());
      game.send({ type: "scan", down: true });
      await game.step(180);
    } else if (c.id === "windgate") {
      game.send({ type: "axes", ...rest(), thrust: 1, boost: true });
      await game.step(286);
    } else if (c.id !== "leviathan") {
      await fieldwork(c.id, { game, s, aircraft });
    } else {
      game.send({ type: "axes", ...rest(), thrust: 0.8 });
      await game.step(125);
      game.send({ type: "axes", ...rest(), thrust: 0.8, turn: -0.301 });
      await game.step(672);
    }
    assert.ok(s.journal.seals[s.journal.selected] && !aircraft.crashed, debug());
    assert.equal(log.filter((x) => x === "trial").length, 1);
    game.send({ type: "recover" });
    await game.step(1);
    assert.equal(s.journal.seals.filter(Boolean).length, 1);
    game.send({ type: "restart" });
    await game.step(1);
    assert.equal(s.journal.seals.filter(Boolean).length, 0);
    assert.equal(s.phase, "dock");
  });
test("A train can be acquired with digital steering on both headings and during each stop", async (t) => {
  const run = await launch(t);
  const { game, s, aircraft } = run;
  for (const delay of [0, 3564, 7230, 11680]) {
    game.send({ type: "restart" });
    await game.step(delay + 1);
    game.send({ type: "track", site: "convoy" });
    await game.step();
    for (let i = 0; i < 600 && s.journal.stage !== "hold" && !aircraft.crashed; i++)
      await game.step(10);
    assert.equal(s.journal.stage, "hold");
    await fieldwork("convoy", run);
    assert.ok(s.journal.seals[6] && !aircraft.crashed, JSON.stringify(s.journal));
  }
});

test("All field contracts connect by actual flight, leaving the lake at speed and clearing the dam on departure", async (t) => {
  const run = await launch(t);
  const { game, s, position, aircraft, log } = run;
  for (const c of contracts.slice(4)) {
    game.send({ type: "track", site: c.id });
    await game.step();
    const debug = () =>
      JSON.stringify({ id: c.id, at: position(), j: s.journal, f: aircraft, age: s.age });
    for (let i = 0; i < 740 && s.journal.stage !== "hold" && !aircraft.crashed; i++)
      await game.step(10);
    assert.ok(!aircraft.crashed && s.journal.stage === "hold", debug());
    await fieldwork(c.id, run);
    assert.ok(s.journal.seals[s.journal.selected] && !aircraft.crashed, debug());
  }
  assert.equal(s.recoveries, 0);
  assert.ok(!s.practice && s.journal.seals.slice(4).every(Boolean));
  assert.equal(log.filter((x) => x === "trial").length, 4);
});

test("The first four assignments remain flyable in one expedition using buttons only, including a departure from a moving aircraft", async (t) => {
  const { game, s, log, position, aircraft } = await launch(t);
  const debug = () =>
    JSON.stringify({ f: aircraft, at: position(), stage: s.journal, age: s.age, log });
  game.send({ type: "roam" });
  for (const id of ["beacon", "eastport", "windgate", "leviathan"] as const) {
    game.send({ type: "track", site: id });
    await game.step(1);
    for (let i = 0; i < 640 && s.journal.stage !== "hold" && !aircraft.crashed; i++)
      await game.step(10);
    assert.ok(s.journal.stage === "hold" && !aircraft.crashed, debug());
    if (id === "windgate" || id === "eastport") {
      const push = id === "windgate";
      game.send({
        type: "axes",
        ...rest(),
        thrust: push ? 1 : 0,
        boost: push,
        lift: push ? 0 : -1,
      });
      await game.step(push ? 290 : 344);
      game.send({ type: "axes", ...rest() });
    } else {
      assert.equal(s.locked, true, debug());
      game.send({ type: "scan", down: true });
      for (let i = 0; i < 112 && !s.journal.seals[s.journal.selected]; i++) await game.step(10);
      game.send({ type: "scan", down: false });
    }
    assert.ok(s.journal.seals[s.journal.selected], debug());
  }
  assert.equal(s.journal.seals.filter(Boolean).length, 4);
  assert.equal(s.recoveries, 0);
  assert.equal(s.practice, false);
  assert.equal(log.filter((x) => x === "ready").length, 4);
  assert.equal(log.filter((x) => x === "trial").length, 4);
});

test("Closing the surface scope leaves the flight director untouched and restores map control", async (t) => {
  const { s, game } = await launch(t);
  game.send({ type: "launch" });
  game.send({ type: "scope" });
  await game.step(3);
  assert.ok(s.director && s.scope && !s.map);
  game.send({ type: "next" });
  game.send({ type: "map" });
  await game.step();
  assert.ok(s.map && !s.scope && s.director);
  game.send({ type: "scope" });
  await game.step();
  assert.ok(!s.map && s.scope && s.director);
  game.send({ type: "restart" });
  await game.step();
  assert.ok(!s.map && !s.scope && s.phase === "dock");
});

test("Tour cameras only move the observer and cut temporal history on camera changes", async (t) => {
  const { s, game, position } = await launch(t);
  await game.step(12);
  const a = position(),
    before = s.cut;
  game.send({ type: "tour" });
  await game.step();
  assert.equal(s.tour?.id, "harbour");
  assert.ok(s.cut > before);
  assert.equal(s.phase, "dock");
  game.send({ type: "scan", down: true });
  await game.step();
  assert.equal(s.tour?.playing, false);
  const held = s.tour?.frame;
  await game.step(22);
  assert.equal(s.tour?.frame, held);
  game.send({ type: "nextView" });
  await game.step();
  assert.notEqual(s.tour?.id, "harbour");
  game.send({ type: "lastView" });
  await game.step();
  assert.equal(s.tour?.id, "harbour");
  game.send({ type: "hud" });
  await game.step();
  assert.equal(s.hud, false);
  game.send({ type: "view", id: "freight", progress: 1, playing: true });
  await game.step();
  assert.equal(s.tour?.id, "freight");
  const cut = s.cut;
  await game.step();
  assert.equal(s.cut, cut + 1);
  assert.notEqual(s.tour?.id, "freight");
  assert.equal(s.hud, false);
  assert.ok(!s.practice && !s.distance && !s.scanning);
  const b = position();
  assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < 1);
  game.send({ type: "scope" });
  game.send({ type: "view", id: "scree", progress: 0.5, playing: false });
  await game.step(3);
  assert.ok(s.scope && !s.map);
  assert.equal(s.tour?.id, "scree");
  game.send({ type: "map" });
  await game.step();
  assert.ok(s.hud && s.map && !s.scope && !s.tour);
  game.send({ type: "tour" });
  game.send({ type: "launch" });
  await game.step(3);
  assert.ok(!s.tour && s.director);
  game.send({ type: "view", id: "scree" });
  await game.step();
  assert.ok(!s.tour);
});

test("The published eight-assignment replay flies the entire route under pilot inputs", async (t) => {
  const { game, s, aircraft, log } = await launch(t);
  const tape = JSON.parse(readFileSync(new URL("../assignments.json", import.meta.url), "utf8"));
  assert.equal(tape.scene, "heliograph/v1");
  assert.equal(tape.hz, 60);
  for (const entry of tape.events) {
    if (entry.tick > game.tick + 1) await game.step(entry.tick - game.tick - 1);
    assert.equal(entry.tick, game.tick + 1);
    for (const input of entry.inputs) game.send(input);
    await game.step();
    assert.ok(!aircraft.crashed && !s.practice, JSON.stringify(entry));
  }
  await game.step(tape.endTick - game.tick);
  assert.equal(game.tick, 27424);
  assert.equal(s.recoveries, 0);
  assert.ok(s.map && s.journal.page === 0);
  assert.equal(log.filter((x) => x === "trial").length, 8);
  assert.deepEqual(s.journal.seals, Array(8).fill(true));
});

test("The agent fix follows the active assignment, moving car or custom marker instead of the last main leg", async (t) => {
  const { game, s } = await launch(t);
  const fix = () => progress(game.world, heightAt);
  game.send({ type: "roam" });
  await game.step();
  assert.equal(fix().waypoint, undefined);
  assert.equal(fix().target, undefined);
  game.send({ type: "pin", x: 4912, z: 11104 });
  await game.step();
  assert.equal(fix().target?.code, "PIN");
  assert.deepEqual(fix().waypoint?.position, [4912, 100, 11104]);
  game.send({ type: "track", site: "convoy" });
  await game.step(100);
  assert.equal(fix().target?.station, "convoy");
  assert.equal(fix().target?.code, "F07");
  assert.deepEqual(fix().waypoint?.position, contracts[6].approach);
  assert.equal(fix().target?.remaining, fix().waypoint?.range);
  await game.step(4060);
  assert.equal(s.journal.stage, "hold");
  assert.ok(s.journal.subject);
  assert.deepEqual(fix().waypoint?.position, s.journal.subject);
  assert.deepEqual(fix().target?.position, s.journal.subject);
});
test("Recovery leaves the lake approach and suppresses unrelated boost cues until the pilot re-enters", async (t) => {
  const { game, s } = await launch(t);
  game.send({ type: "track", site: "transect" });
  await game.step(2100);
  assert.equal(progress(game.world, heightAt).field?.cue, "boost");
  game.send({ type: "recover" });
  await game.step(2);
  assert.notEqual(s.journal.stage, "hold");
  assert.equal(progress(game.world, heightAt).field, undefined);
  assert.deepEqual(progress(game.world, heightAt).waypoint?.position, contracts[4].approach);
  assert.equal(s.director, false);
  game.send({ type: "guide" });
  await game.step(1900);
  assert.equal(progress(game.world, heightAt).field?.cue, "boost");
});

test("A debug jump cannot keep the scanner, prior exposure or a remote go signal", async (t) => {
  const { game, s } = await launch(t);
  game.send({ type: "track", site: "prism" });
  await game.step(5600);
  assert.ok(s.locked);
  game.send({ type: "scan", down: true });
  await game.step(10);
  assert.ok(s.scanning && s.journal.progress > 0);
  game.send({ type: "jump", warp: { position: [2164.5, 523.58, 8409.16], heading: 0.7025 } });
  await game.step(2);
  const snapshot = progress(game.world, heightAt);
  assert.ok(s.practice && !s.scanning && !s.locked && !snapshot.field);
  assert.equal(s.journal.progress, 0);
  assert.deepEqual(snapshot.waypoint?.position, contracts[7].approach);
});

test("The short film visits each real camera exactly once, without revealing the HUD between cuts", async (t) => {
  const { game, s } = await launch(t);
  const tape = JSON.parse(readFileSync(new URL("../../tour/reel.json", import.meta.url), "utf8"));
  assert.equal(tape.scene, "heliograph/v1");
  assert.equal(tape.hz, 60);
  const stops = new Set();
  for (const [i, entry] of tape.events.entries()) {
    assert.equal(entry.tick, game.tick + 1);
    for (const input of entry.inputs) game.send(input);
    const last = (tape.events[i + 1]?.tick ?? tape.endTick + 1) - 1;
    await game.step(last - game.tick);
    assert.equal(s.tour?.id, entry.inputs[0].id);
    stops.add(s.tour?.id);
    assert.ok(!s.hud && !s.map && !s.scope);
  }
  assert.deepEqual(stops, new Set(ids));
  assert.equal(s.phase, "dock");
  assert.equal(game.tick, tape.endTick);
  assert.equal(s.distance, 0);
  assert.ok(!s.practice && s.recoveries === 0);
});
