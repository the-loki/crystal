import assert from "node:assert/strict";
import { test } from "node:test";
import { damp, UI } from "@crystal/2d/ui";
import { InputMap } from "@crystal/input";

test("A held pad direction moves once and a keyboard can confirm that selection", () => {
  const ui = new UI();
  ui.layout(
    {
      id: "hud",
      direction: "row",
      children: ["drive", "pit", "exit"].map((id) => ({ id, interactive: true })),
    },
    { x: 0, y: 0, width: 180, height: 50 },
  );
  ui.focus("drive");
  const actions: string[] = [];
  const input = new InputMap<string>(({ action, down }) => {
    const id = down && ui.key(action);
    if (id) actions.push(id);
  }).add({
    name: "menu",
    bindings: [
      { control: "button:15", action: "ArrowRight" },
      { control: "axis:0+", action: "ArrowRight", threshold: 0.5 },
      { control: "key:Enter", action: "Enter" },
    ],
  });
  const pad = {
    index: 1,
    axes: [0],
    buttons: Array.from({ length: 16 }, (_, i) => ({ pressed: i === 15 })),
  };
  input.sample(0, [pad]);
  input.sample(1, [pad]);
  assert.equal(ui.focused, "pit");
  input.press("key:Enter");
  assert.deepEqual(actions, ["pit"]);
  input.disconnect(pad.index);
  input.sample(2, [{ ...pad, axes: [0.82], buttons: [] }]);
  input.sample(3, [{ ...pad, axes: [0.91], buttons: [] }]);
  assert.equal(ui.focused, "exit");
});

test("An instrument decays by the same amount across different frame intervals", () => {
  assert.equal(damp(0, 400, 0.25, 0.25), 200);
  assert.equal(damp(200, 400, 0.25, 0.25), damp(0, 400, 0.5, 0.25));
  assert.equal(damp(319, 21, 0, 0.18), 319);
  assert.throws(() => damp(0, 100, 1, 0));
});

test("Arrow and d-pad directions use visible layout positions and skip disabled controls", () => {
  const ui = new UI();
  const button = (id: string, x: number, y: number) => ({
    id,
    interactive: true,
    x,
    y,
    width: 24,
    height: 24,
  });
  ui.layout(
    {
      id: "hud",
      direction: "overlay",
      children: [
        button("left", 5, 10),
        button("down", 5, 55),
        { ...button("locked", 33, 10), disabled: true },
        button("right", 65, 10),
        button("gone", 185, 0),
      ],
    },
    { x: 0, y: 0, width: 100, height: 90 },
  );
  ui.key("ArrowDown");
  assert.equal(ui.key("Enter"), "left");
  ui.key("ArrowRight");
  assert.equal(ui.key("Enter"), "right");
  ui.key("ArrowRight");
  assert.equal(ui.key("Enter"), "right");
  ui.key("ArrowLeft");
  ui.key("ArrowDown");
  assert.equal(ui.key("Enter"), "down");
  ui.key("ArrowUp");
  assert.equal(ui.key("Enter"), "left");
});

test("Two contacts activate independently and retain the other control after cancellation", () => {
  const ui = new UI();
  const button = (id: string) => ({
    id,
    interactive: true,
    fill: [1, 1, 1, 1] as const,
    pressed: { opacity: 0.4 },
  });
  const viewport = { x: 0, y: 0, width: 120, height: 60 };
  const root = {
    id: "controls",
    direction: "row" as const,
    children: [button("brake"), button("throttle")],
  };
  ui.layout(root, viewport);
  ui.pointer("down", 20, 5, 2);
  ui.pointer("down", 80, 5, 7);
  assert.deepEqual(
    ui.sprites().map((s) => s.opacity),
    [0.4, 0.4],
  );
  ui.pointer("cancel", 0, 0, 7);
  assert.deepEqual(
    ui.sprites().map((s) => s.opacity),
    [0.4, 1],
  );
  assert.equal(ui.pointer("up", 20, 5, 2), "brake");
  assert.equal(ui.pointer("up", 80, 5, 7), undefined);
  ui.pointer("down", 80, 5, 7);
  ui.layout({ id: "empty" }, viewport);
  ui.layout(root, viewport);
  assert.equal(ui.pointer("up", 80, 5, 7), undefined);
});

test("Nested row and column layouts divide remaining space after padding and gaps", () => {
  const ui = new UI();
  ui.layout(
    {
      id: "root",
      direction: "row",
      gap: 10,
      padding: 10,
      children: [
        { id: "nav", width: 40 },
        {
          id: "content",
          grow: 2,
          align: "center",
          justify: "between",
          children: [
            { id: "header", width: 80, height: 15 },
            { id: "action", width: 60, height: 20 },
          ],
        },
        { id: "side", grow: 1 },
      ],
    },
    { x: 5, y: 10, width: 320, height: 100 },
  );
  assert.deepEqual(ui.bounds("nav"), { x: 15, y: 20, width: 40, height: 80 });
  assert.deepEqual(ui.bounds("content"), { x: 65, y: 20, width: 160, height: 80 });
  assert.deepEqual(ui.bounds("header"), { x: 105, y: 20, width: 80, height: 15 });
  assert.deepEqual(ui.bounds("action"), { x: 115, y: 80, width: 60, height: 20 });
  assert.deepEqual(ui.bounds("side"), { x: 235, y: 20, width: 80, height: 80 });
  assert.throws(() =>
    ui.layout({ id: "same", children: [{ id: "same" }] }, { x: 0, y: 0, width: 20, height: 20 }),
  );
  assert.equal(ui.bounds("nav")?.x, 15);
});

test("Hit testing respects clipping, rounded corners and topmost paint order", () => {
  const ui = new UI();
  ui.layout(
    {
      id: "root",
      direction: "overlay",
      children: [
        { id: "under", interactive: true },
        {
          id: "container",
          x: 10,
          y: 10,
          width: 60,
          height: 40,
          clip: true,
          children: [
            { id: "upper", x: 20, y: 5, width: 60, height: 20, radius: 8, interactive: true },
          ],
        },
      ],
    },
    { x: 0, y: 0, width: 100, height: 100 },
  );
  assert.equal(ui.hit(30, 15), "under");
  assert.equal(ui.hit(38, 20), "upper");
  assert.equal(ui.hit(69, 20), "upper");
  assert.equal(ui.hit(70, 20), "under");
  assert.equal(ui.hit(112, 25), undefined);
});

test("Focus, disabled ancestors and pointer capture govern activation across relayouts", () => {
  const ui = new UI();
  const actions = {
    id: "actions",
    children: [
      { id: "start", interactive: true },
      { id: "locked", disabled: true, children: [{ id: "hidden", interactive: true }] },
      { id: "settings", interactive: true },
    ],
  };
  const viewport = { x: 0, y: 0, width: 100, height: 90 };
  ui.layout(actions, viewport);
  assert.equal(ui.hit(40, 40), undefined);
  ui.key("Tab");
  assert.equal(ui.focused, "start");
  ui.key("Tab", true);
  assert.equal(ui.focused, "settings");
  assert.equal(ui.key("Enter"), "settings");
  ui.key("Tab");
  assert.equal(ui.key(" "), "start");
  ui.pointer("down", 30, 70);
  assert.equal(ui.pressed, "settings");
  assert.equal(ui.focused, "settings");
  ui.pointer("move", 30, 5);
  assert.equal(ui.hovered, "start");
  assert.equal(ui.pointer("up", 30, 5), undefined);
  assert.equal(ui.pressed, undefined);
  ui.pointer("down", 30, 5);
  assert.equal(ui.pointer("up", 30, 5), "start");
  ui.pointer("down", 30, 5);
  ui.pointer("cancel", 0, 0);
  assert.equal(ui.pointer("up", 30, 5), undefined);
  ui.pointer("down", 30, 70);
  ui.layout({ id: "empty" }, viewport);
  assert.equal(ui.focused, undefined);
  assert.equal(ui.pressed, undefined);
  assert.equal(ui.key("Enter"), undefined);
});

test("Paint mirrors focus, hover, press and disabled styles on the shared sprite layer", () => {
  const ui = new UI();
  const primary = [0.1, 0.4, 0.8, 1] as const;
  const hover = [0.2, 0.5, 0.9, 1] as const;
  const ring = [1, 1, 1, 1] as const;
  const control = {
    id: "control",
    interactive: true,
    fill: primary,
    radius: 8,
    hover: { fill: hover },
    focus: { stroke: ring, strokeWidth: 2 },
    pressed: { opacity: 0.6 },
    inactive: { opacity: 0.25 },
  };
  const viewport = { x: 5, y: 10, width: 80, height: 30 };
  ui.layout(control, viewport);
  const normal = ui.sprites(undefined, 7);
  assert.equal(normal[0].layer, 7);
  assert.deepEqual(normal[0].color, primary);
  ui.pointer("down", 40, 18);
  const current = ui.sprites()[0];
  assert.equal(current.opacity, 0.6);
  assert.deepEqual(current.stroke, ring);
  assert.deepEqual(current.color, hover);
  assert.equal(current.radius, 8);
  assert.deepEqual(current.clip, viewport);
  ui.layout({ ...control, disabled: true }, viewport);
  assert.equal(ui.sprites()[0].opacity, 0.25);
  assert.equal(ui.focused, undefined);
});

test("Invalid coordinates cannot activate a control or corrupt a layout", () => {
  const ui = new UI();
  const viewport = { x: 0, y: 0, width: 80, height: 32 };
  ui.layout({ id: "button", interactive: true }, viewport);
  assert.equal(ui.hit(NaN, 12), undefined);
  assert.throws(() => ui.layout({ id: "bad", gap: -1 }, viewport));
  assert.throws(() => ui.layout({ id: "bad", children: [{ id: "child", grow: NaN }] }, viewport));
  assert.throws(() => ui.layout({ id: "bad" }, { ...viewport, width: Infinity }));
  assert.equal(ui.hit(12, 12), "button");
});
