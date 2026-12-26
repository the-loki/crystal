import assert from "node:assert/strict";
import { test } from "node:test";
import { Game } from "@crystal/core";
import { createPhysics, physicsSystem, pose } from "@crystal/physics";
import { Memory } from "@crystal/resources";
import { createFlight, flight } from "../../flight/index.ts";
import { type SurveyInput, startSurvey, survey } from "../../survey/index.ts";
import { itinerary } from "../../survey/route.ts";
import { ergColliders, ergSite } from "../index.ts";
import { heightAt } from "./dunes.ts";

const [x, y, z] = ergSite;
test("the named E17 scan point and its northern approach stay open", () => {
  const station = itinerary.find((s) => s.key === "erg");
  assert.ok(station);
  assert.deepEqual(station.target, ergSite);
  const boxes = ergColliders();
  assert.ok(boxes.length >= 35 && boxes.length < 175);
  function hit(u: number, h: number, v: number) {
    return boxes.some(({ center: [a, b, c], size: [w, l, d], yaw = 0 }) => {
      const dx = x + u - a,
        dz = z + v - c;
      return (
        Math.abs(y + h - b) < l / 2 &&
        Math.abs(dx * Math.cos(yaw) - dz * Math.sin(yaw)) < w / 2 &&
        Math.abs(dx * Math.sin(yaw) + dz * Math.cos(yaw)) < d / 2
      );
    });
  }
  for (let u = -55; u <= 55; u += 5)
    for (let v = -865; v <= 55; v += 8) {
      assert.ok(!hit(u, 1, v) && !hit(u, 80, v));
    }
  for (const [u, h, v] of [
    [0, 75, 242],
    [110, 0, 137],
    [-112, 11, 193],
    [0, -3, 0],
  ])
    assert.ok(hit(u, h, v));
});
test("a Jolt flight follows the mission path into the scan and departs for the ridge", async (t) => {
  const memory = new Memory();
  const game = new Game<SurveyInput>();
  const { world } = game;
  const { id, physics, plugin, canWarp } = createFlight<SurveyInput>(world, {
    heightAt,
    colliders: ergColliders(),
    memory,
    spawn: [x, 151, 11690],
  });
  const solver = await createPhysics({ ...physics, memory });
  const mission = startSurvey(world, id, { heightAt, canWarp, colliders: ergColliders() });
  game.use(physicsSystem(solver)).use(plugin).use(mission);
  t.after(async () => {
    await game.dispose();
    assert.equal(memory.status().count, 0);
  });
  const s = world.singleton(survey);
  s.phase = "flight";
  s.director = true;
  s.leg = itinerary.findIndex((t) => t.key === "erg");
  s.node = itinerary[s.leg].path.length;
  const now = s.leg;
  const f = world.require(id, flight);
  let crossed = false;
  for (let i = 0; i < 1800; i++) {
    if (s.locked !== s.scanning) game.send({ type: "scan", down: s.locked });
    await game.step();
    const here = world.require(id, pose).position;
    assert.ok(!f.crashed, `Impact at ${here.join()} on frame ${i}`);
    if (s.leg !== now && here[2] < z - 220 && here[1] > y + 40) {
      crossed = true;
      break;
    }
  }
  assert.ok(
    crossed,
    JSON.stringify({ leg: s.leg, phase: s.phase, at: world.require(id, pose).position }),
  );
});
