import assert from "node:assert/strict";
import { test } from "node:test";
import { build } from "esbuild";
import { withBrowser } from "../../../../scripts/browser.mjs";

async function play(run) {
  const source = await build({
    stdin: {
      contents: `
export {createEngine,operation,replayOperations,schema} from "@crystal/engine";
export {createWardHud} from "./hud/index.ts";
export {controls,wardCommand} from "./controls/index.ts";
`,
      resolveDir: "examples/veilward",
    },
    bundle: true,
    format: "esm",
    conditions: ["crystal"],
    write: false,
  });
  await withBrowser(async (context) => {
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.route("**/*", (route) =>
      route.request().url().endsWith("main.js")
        ? route.fulfill({ contentType: "text/javascript", body: source.outputFiles[0].text })
        : route.fulfill({
            contentType: "text/html",
            body: `<!doctype html><canvas style="position:fixed;left:40px;top:50px;width:778px;height:380px"></canvas>`,
          }),
    );
    await page.goto("http://127.0.0.1/");
    await page.evaluate(start);
    try {
      await run(page, context);
      assert.deepEqual(errors, []);
    } finally {
      await page.evaluate(() => window.engine.dispose());
    }
  });
}

async function start() {
  const {
    createEngine,
    operation,
    replayOperations,
    schema: s,
    createWardHud,
    controls,
    wardCommand,
  } = await import("/main.js");
  const canvas = document.querySelector("canvas");
  const engine = await createEngine(canvas);
  engine.resize(778, 380, 2);
  const hud = createWardHud(engine.surface.device, engine.surface.format, engine.resources);
  const menu = { paused: false, touch: false, phase: "play" };
  const inputs = [];
  engine.use({
    name: "scene",
    systems: [
      {
        phase: "input",
        run: (step) => {
          inputs.push(...step.inputs);
        },
      },
    ],
    operations: [
      ...replayOperations(engine, { scene: "ward", input: wardCommand }),
      operation({
        id: "ward.press",
        input: s.object({ command: wardCommand }),
        permission: "write",
        summary: "Test action.",
        run: ({ command }) => engine.send(command),
      }),
    ],
    draw({ encoder, view, width, height, time }) {
      encoder
        .beginRenderPass({ colorAttachments: [{ view, loadOp: "clear", storeOp: "store" }] })
        .end();
      hud.draw(encoder, view, width, height, {
        ...menu,
        time,
        stage: "court",
        hud: true,
        elapsed: 0,
        health: 1,
        stamina: 1,
        energy: 1,
        combo: 0,
        best: 0,
        kills: 0,
        deaths: 0,
        flasks: 3,
        damage: 0,
        parry: 0,
        flash: 0,
        message: "",
        targets: [],
      });
    },
    dispose: hud.destroy,
  });
  engine.use(controls(engine, canvas, hud, menu));
  const take = async (n = 1) => {
    await engine.step(n);
    return inputs.splice(0);
  };
  Object.assign(window, { engine, hud, menu, take, agent: engine.connect(["read", "write"]) });
  await engine.render();
}
const take = (page, count = 1) => page.evaluate((n) => window.take(n), count);
test("a tap, a sustained press and a drag do not trigger each other", () =>
  play(async (page) => {
    const mouse = page.mouse;
    await mouse.click(310, 232);
    assert.deepEqual(await take(page), [
      { type: "attack", down: true },
      { type: "attack", down: false },
    ]);
    await mouse.down();
    await mouse.move(405, 174);
    await mouse.up();
    const drag = await take(page);
    assert.equal(drag.length, 1);
    assert.ok(drag[0].type === "look" && drag[0].yaw < 0 && drag[0].pitch > 0);
    await mouse.down();
    await take(page, 7);
    assert.deepEqual(await take(page), [{ type: "attack", down: true }]);
    await mouse.up();
    assert.deepEqual(await take(page), [{ type: "attack", down: false }]);
    await mouse.down({ button: "right" });
    await page.keyboard.down("k");
    await mouse.up({ button: "right" });
    assert.deepEqual(await take(page), [{ type: "parry", down: true }]);
    await page.evaluate(() => window.dispatchEvent(new Event("blur")));
    assert.deepEqual(await take(page), [{ type: "parry", down: false }]);
  }));

test("touch can move, look and attack simultaneously at a scaled canvas offset", () =>
  play(async (page, context) => {
    const cdp = await context.newCDPSession(page);
    await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
    const touch = (type, ...points) =>
      cdp.send("Input.dispatchTouchEvent", {
        type,
        touchPoints: points.map(([x, y], i) => ({ id: i + 1, x: x + 40, y: y + 50 })),
      });
    await page.evaluate(async () => {
      window.menu.touch = true;
      await window.engine.render();
    });
    await touch("touchStart", [100, 288], [708, 302], [350, 85]);
    await touch("touchMove", [73, 261], [530, 175], [408, 57]);
    const first = await take(page);
    assert.ok(
      first.some(
        (i) =>
          i.type === "move" && Math.abs(i.forward - 0.5) < 0.01 && Math.abs(i.left - 0.5) < 0.01,
      ),
      JSON.stringify(first),
    );
    assert.ok(first.some((i) => i.type === "look" && i.yaw < 0 && i.pitch > 0));
    assert.deepEqual(
      first.filter((i) => i.type === "attack"),
      [{ type: "attack", down: true }],
    );
    const stick = await page.evaluate(() => window.menu.stick);
    assert.equal(stick.x, 200);
    assert.equal(stick.dy, -54);
    // CDP can return before the renderer dispatches all three pointer cancellations.
    await page.evaluate(() => {
      window.cancelled = 0;
      window.addEventListener("pointercancel", () => window.cancelled++);
    });
    await touch("touchCancel");
    await page.waitForFunction(() => window.cancelled === 3);
    const final = await take(page);
    assert.ok(final.some((i) => i.type === "attack" && !i.down));
    assert.ok(final.some((i) => i.type === "move" && i.left === 0 && i.forward === 0));
    assert.equal(await page.evaluate(() => window.menu.stick), undefined);
  }));

test("pausing releases held keys and pending clicks, and Enter resumes without starting over", () =>
  play(async (page) => {
    await page.keyboard.down("w");
    await page.mouse.move(410, 268);
    await page.mouse.down();
    await page.keyboard.press("Escape");
    await page.mouse.up();
    await page.keyboard.press("j");
    await page.keyboard.press("Space");
    assert.equal(await page.evaluate(() => window.menu.paused), true);
    await page.keyboard.press("Enter");
    assert.equal(await page.evaluate(() => window.menu.paused), false);
    assert.deepEqual(await take(page), [
      { type: "move", left: 0, forward: 1 },
      { type: "move", left: 0, forward: 0 },
    ]);
    await page.evaluate(() => window.engine.unuse("veilward.input"));
    await page.keyboard.press("j");
    await page.mouse.click(410, 268);
    assert.deepEqual(await take(page), []);
  }));

test("the command contract accepts bounded actions in operations and tape playback", () =>
  play(async (page) => {
    const result = await page.evaluate(async () => {
      const { agent, take } = window;
      const send = (command) => agent.invoke("ward.press", { command });
      const valid = [
        { type: "start" },
        { type: "move", left: -1, forward: 1 },
        { type: "look", yaw: -Math.PI, pitch: Math.PI },
        { type: "parry", down: true },
        { type: "parry", down: false },
      ];
      const bad = [
        { type: "attack" },
        { type: "move", left: 2, forward: 0 },
        { type: "look", yaw: 0, pitch: 4 },
        { type: "restart", arg: 0 },
        { type: "pause" },
      ];
      if (!(await agent.invoke("replay.start", {})).ok) throw Error("Could not record");
      for (const v of bad) if ((await send(v)).ok) throw Error("Accepted invalid input");
      for (const v of valid) if (!(await send(v)).ok) throw Error("Denied a game action");
      const received = await take();
      const saved = await agent.invoke("replay.finish", {});
      return { received, valid, saved };
    });
    assert.deepEqual(result.received, result.valid);
    assert.deepEqual(result.saved.value.events, [{ tick: 1, inputs: result.valid }]);
    await page.evaluate(() => window.engine.dispose());
    await page.evaluate(start);
    const replayed = await page.evaluate(async (tape) => {
      Object.defineProperty(navigator, "getGamepads", {
        value: () => [{ index: 0, buttons: [], axes: [1, 1, 1, 1] }],
      });
      const loaded = await window.agent.invoke("replay.play", { tape, mode: "load" });
      if (!loaded.ok) throw Error(loaded.error.message);
      const inputs = await window.take();
      return { inputs, pending: window.engine.inspect().pending };
    }, result.saved.value);
    assert.deepEqual(replayed, { inputs: result.valid, pending: 0 });
  }));

test("chorded mouse buttons release independently even when the other button stays down", () =>
  play(async (page) => {
    const { mouse } = page;
    await mouse.move(325, 262);
    for (const [a, b] of [
      ["left", "right"],
      ["right", "left"],
    ]) {
      const attack = { type: "attack", down: true };
      const parry = { type: "parry", down: true };
      const first = a === "left" ? attack : parry;
      const second = b === "left" ? attack : parry;
      await mouse.down({ button: a });
      const initial = [...(await take(page, 7)), ...(await take(page))];
      assert.deepEqual(initial, [first]);
      await mouse.down({ button: b });
      const extra = [...(await take(page, 7)), ...(await take(page))];
      assert.deepEqual(extra, [second]);
      await mouse.up({ button: a });
      assert.deepEqual(await take(page), [{ ...first, down: false }]);
      await mouse.up({ button: b });
      assert.deepEqual(await take(page), [{ ...second, down: false }]);
    }
  }));

test("gamepad pause remains operable while the simulation is stopped, then waits for neutral", () =>
  play(async (page) => {
    await page.evaluate(() => {
      window.pad = (...held) =>
        Object.defineProperty(navigator, "getGamepads", {
          configurable: true,
          value: () => [
            {
              index: 0,
              buttons: Array.from({ length: 16 }, (_, i) => ({ pressed: held.includes(i) })),
              axes: [0, 0, 0, 0],
            },
          ],
        });
      window.pad(2);
    });
    assert.deepEqual(await take(page), []);
    assert.deepEqual(await take(page), [{ type: "attack", down: true }]);
    await page.evaluate(() => {
      window.pad(2, 9);
    });
    await take(page);
    assert.equal(await page.evaluate(() => window.menu.paused), true);
    await page.evaluate(() => {
      window.pad(2, 0);
    });
    await page.waitForFunction(() => !window.menu.paused, undefined, { timeout: 1000 });
    assert.deepEqual(await take(page), [{ type: "attack", down: false }]);
    await page.evaluate(() => {
      window.pad();
    });
    await take(page);
    await page.evaluate(() => {
      window.pad(2);
    });
    await take(page);
    assert.deepEqual(await take(page), [{ type: "attack", down: true }]);
  }));

test("title and result buttons take precedence over mouse attacks at high density", () =>
  play(async (page) => {
    for (const [phase, type] of [
      ["title", "start"],
      ["down", "retry"],
      ["victory", "restart"],
    ]) {
      const button = await page.evaluate(
        async ({ phase, type }) => {
          window.menu.phase = phase;
          await window.engine.render();
          const canvas = document.querySelector("canvas");
          const rect = canvas.getBoundingClientRect();
          for (let y = 8; y < canvas.height; y += 16)
            for (let x = 8; x < canvas.width; x += 16)
              if (window.hud.hit(x, y) === type)
                return { x: rect.left + x / 2 + 7, y: rect.top + y / 2 + 7 };
        },
        { phase, type },
      );
      assert.ok(button);
      await page.mouse.click(button.x, button.y);
      assert.deepEqual(await take(page), [{ type }]);
    }
  }));
