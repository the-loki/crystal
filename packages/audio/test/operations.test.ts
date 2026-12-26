import assert from "node:assert/strict";
import { test } from "node:test";
import { Catalog } from "@crystal/agent";
import { audioPlugin, Mixer } from "../src/index.ts";

test("Audio operations are opt-in and a remote writer cannot open a live context or supply media", async () => {
  const mixer = new Mixer({ groups: { effects: 0.5 } });
  const catalog = new Catalog();
  const detach = catalog.install(audioPlugin(mixer).operations);
  const reader = catalog.connect(["read"]);
  const writer = catalog.connect(["write"]);
  const list = reader.search({ query: "audio" });
  assert.ok(list.ok);
  assert.deepEqual(
    list.value.items.map((entry) => entry.id),
    ["audio.status"],
  );
  const change = { group: "effects", volume: 0.25 };
  assert.equal((await reader.invoke("audio.mix", change)).ok, false);
  assert.equal((await writer.invoke("audio.mix", change)).ok, true);
  for (const [id, args] of [
    ["audio.mix", { ...change, volume: 2 }],
    ["audio.play", { clip: "click", url: "https://example.org/input" }],
    ["audio.play", { clip: "click", at: 4 }],
    ["audio.play", { clip: "click", position: [1, 2] }],
    ["audio.unlock", {}],
  ] as const)
    assert.equal((await writer.invoke(id, args)).ok, false);
  assert.equal(mixer.context, undefined);
  assert.equal(mixer.inspect().state, "locked");
  assert.equal(mixer.inspect().groups.effects, 0.25);
  detach();
  assert.equal((await reader.invoke("audio.status", {})).ok, false);
  await mixer.dispose();
});
