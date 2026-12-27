import assert from "node:assert/strict";
import { test } from "node:test";
import { UI } from "@crystal/2d/ui";
import { uiOperations } from "@crystal/2d/ui/agent";
import { Catalog } from "@crystal/agent";

test("A bounded UI projection allows only selected enabled controls to queue inputs", async () => {
  const ui = new UI();
  const root = {
    id: "pilot",
    children: [
      { id: "brake", label: "Do not expose", interactive: true },
      { id: "launch", interactive: true },
      { id: "locked", interactive: true, disabled: true },
      { id: "decoration" },
      { id: "far", x: 900, interactive: true },
    ],
  };
  const bounds = { x: 0, y: 0, width: 240, height: 500 };
  ui.layout(root, bounds);
  ui.focus("launch");
  const sent: string[] = [];
  const send = () => {
    sent.push("launch");
    return { queued: true };
  };
  const catalog = new Catalog();
  const remove = catalog.install(
    uiOperations(ui, { actions: { launch: send, locked: send, decoration: send, far: send } }),
  );
  const read = catalog.connect(["read"]),
    write = catalog.connect(["write"]);
  assert.ok(!read.describe("ui.activate").ok && !write.describe("ui.tree").ok);
  const page = await read.invoke("ui.tree", { limit: 2 });
  assert.ok(page.ok);
  assert.doesNotMatch(JSON.stringify(page), /Do not expose/);
  const { items, nextOffset } = page.value as {
    items: { id: string; parent: string }[];
    nextOffset: number;
  };
  assert.equal(items.length, 2);
  assert.equal(items[1].parent, "pilot");
  assert.equal(nextOffset, 2);
  const rest = await read.invoke("ui.tree", { offset: nextOffset });
  assert.match(JSON.stringify(rest), /"focused":true/);
  assert.doesNotMatch(JSON.stringify(rest), /"far"/);
  assert.ok(!(await read.invoke("ui.tree", { limit: 65 })).ok);
  for (const id of ["locked", "brake", "decoration", "far", "other"]) {
    assert.deepEqual(await write.invoke("ui.activate", { id }), {
      ok: true,
      value: { activated: false },
    });
  }
  assert.deepEqual(await write.invoke("ui.activate", { id: "launch" }), {
    ok: true,
    value: { activated: true },
  });
  ui.layout({ ...root, disabled: true }, bounds);
  assert.deepEqual(await write.invoke("ui.activate", { id: "launch" }), {
    ok: true,
    value: { activated: false },
  });
  assert.deepEqual(sent, ["launch"]);
  remove();
  assert.ok(!read.describe("ui.tree").ok);
  catalog.install(uiOperations(ui, { labels: true }));
  assert.match(JSON.stringify(await read.invoke("ui.tree")), /Do not expose/);
  assert.ok(!write.describe("ui.activate").ok);
});

test("A replay can reject actions without leaking unbounded labels", async () => {
  const ui = new UI();
  const id = "f".repeat(128);
  ui.layout(
    {
      id: "root",
      children: [
        { id: `over-limit-${id}`, label: "oversized" },
        { id, interactive: true, label: "a".repeat(5000) },
      ],
    },
    { x: 0, y: 0, width: 248, height: 132 },
  );
  const catalog = new Catalog();
  catalog.install(
    uiOperations(ui, { labels: true, actions: { [id]: async () => ({ queued: false }) } }),
  );
  const agent = catalog.connect(["read", "write"]);
  const page = await agent.invoke("ui.tree", { offset: 1, limit: 1 });
  assert.ok(page.ok);
  const { items, nextOffset } = page.value as {
    items: { id: string; label: string }[];
    nextOffset?: number;
  };
  assert.equal(items[0].id, id);
  assert.equal(items[0].label, "a".repeat(128));
  assert.equal(nextOffset, undefined);
  assert.deepEqual(await agent.invoke("ui.activate", { id }), {
    ok: true,
    value: { activated: false },
  });
  assert.ok(!(await agent.invoke("ui.activate", { id: `${id}f` })).ok);
});
