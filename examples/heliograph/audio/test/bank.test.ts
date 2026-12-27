import assert from "node:assert/strict";
import { test } from "node:test";
import { Memory } from "@crystal/resources";
import { bank } from "../acoustics.ts";

test("A denied synthesis scratch allocation leaves existing voices alone and backs off before retrying", () => {
  const memory = new Memory({ ram: 100 });
  const samples = bank(memory);
  const bus = {
    add() {
      assert.fail("Cannot register unbudgeted audio");
    },
  };
  assert.equal(samples.ready("plunge"), false);
  assert.equal(samples.ensure(bus, "plunge", 1), false);
  assert.equal(samples.ensure(bus, "wash", 4), false);
  assert.deepEqual(samples.stats(), { bytes: 0, clips: 0, denied: 1 });
  assert.equal(samples.ensure(bus, "plunge", 151), false);
  assert.deepEqual(samples.stats(), { bytes: 0, clips: 0, denied: 2 });
});
