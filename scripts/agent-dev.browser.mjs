import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { test } from "node:test";
import { build } from "esbuild";
import { call, connect } from "./agent-session.mjs";
import { withBrowser } from "./browser.mjs";
import { serve } from "./server.mjs";

const app = `
import {createEngine,component,operation,schema as s} from "@crystal/engine";
import {connectLive} from "@crystal/agent/dev";
const engine=await createEngine(document.querySelector('canvas'));
const count=component("fruit");
engine.world.set(engine.world.create(),count,{pears:0});
const display=document.querySelector("output");
engine.use({
  name:"market",systems:[{phase:"update",run({world,inputs}){
    const fruit=world.singleton(count);
    for(const n of inputs)fruit.pears+=n;
    display.value=String(fruit.pears);
  }}],
  draw({encoder,view}){encoder.beginRenderPass({colorAttachments:[{view,loadOp:"clear",storeOp:"store",clearValue:[.32,.26,.6,1]}]}).end()},
  operations:[
    operation({id:"debug.wait",permission:"read",summary:"Await pending work",input:s.object({}),run:()=>new Promise(()=>{})}),
    operation({id:"fruit.count",permission:"read",summary:"Count fruit",input:s.object({}),run:()=>engine.world.singleton(count)}),
    operation({id:"fruit.add",permission:"write",summary:"Add pears",input:s.object({number:s.integer({minimum:1,maximum:8})}),run:({number})=>engine.send(number)}),
    operation({id:"fruit.export",permission:"external",summary:"Export",input:s.object({}),run:()=>true})
  ]
});
engine.start();
document.querySelector("#collect").onclick=()=>engine.send(1);
document.querySelector("#pair").onclick=async()=>{
  const grants=document.querySelector("#readonly").checked?["read"]:["read","write","debug","external"];
  const link=await connectLive(engine.connect(grants),document.querySelector("#code").value);
  document.querySelector("#code").value="";
  document.body.dataset.connected="yes";
  document.querySelector("#stop").onclick=()=>link.close();
  await link.closed;
  document.body.dataset.connected="no";
};
`;

async function externalProject(dir) {
  const modules = join(dir, "node_modules/@crystal");
  const site = join(dir, "public");
  await mkdir(modules, { recursive: true });
  await mkdir(site);
  for (const id of ["engine", "agent"])
    await symlink(resolve("packages/runtime", id), join(modules, id), "junction");
  await writeFile(join(dir, "app.js"), app);
  await writeFile(
    join(dir, "mcp.mjs"),
    `
    import {serveLive} from "@crystal/agent/dev/stdio";
    const grants=process.argv.slice(3);
    await serveLive({origin:process.argv[2],...(grants.length&&{grants}),timeoutMs:700,onPairing:code=>console.error(code)});
  `,
  );
  await writeFile(
    join(site, "index.html"),
    `<title>Market</title><canvas width=256 height=144></canvas>
    <button id=collect>Collect</button><input id=code><input id=readonly type=checkbox><button id=pair>Pair</button><button id=stop>Stop</button>
    <output></output><script type=module src="./main.js"></script>`,
  );
  await build({
    entryPoints: [join(dir, "app.js")],
    outfile: join(site, "main.js"),
    bundle: true,
    format: "esm",
    conditions: ["crystal"],
  });
  return serve(site, 0);
}

async function session(dir, page, grants, run) {
  const child = spawn(
    process.execPath,
    ["--conditions=crystal", "mcp.mjs", new URL(page.url()).origin, ...grants],
    { cwd: dir, timeout: 30000 },
  );
  const closed = once(child, "close");
  const code = once(child.stderr, "data");
  try {
    await connect(child, async ({ send, tools }) => {
      let seq = 0;
      const ask = async (tool, args) => (await send(call(++seq, tool, args))).structuredContent;
      assert.equal(tools.length, 3);
      assert.equal((await ask("search", {})).error.code, "EXECUTION_FAILED");
      await page.fill("#code", String((await code)[0]).trim());
      await page.click("#pair");
      await page.waitForSelector("body[data-connected=yes]", { timeout: 3000 });
      await run(ask, send);
    });
  } finally {
    if (!child.stdin.writableEnded) child.stdin.end();
    assert.equal((await closed)[0], 0);
  }
}

test("A developer pairs a running local game without exporting the engine or opening a second browser", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "crystal-market-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const server = await externalProject(dir);
  t.after(() => server.close());
  await withBrowser(async (context) => {
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto(server.url, { waitUntil: "networkidle" });
    await page.waitForFunction(() => document.querySelector("output").value === "0");
    assert.equal(await page.evaluate(() => "crystal" in window), false);
    await page.click("#collect");
    await page.waitForFunction(() => document.querySelector("output").value === "1");
    const query = { query: "fruit." };
    await session(dir, page, [], async (ask) => {
      const list = await ask("search", query);
      assert.deepEqual(
        list.value.items.map((i) => i.id),
        ["fruit.count"],
      );
      assert.equal((await ask("invoke", { id: "fruit.count" })).value.pears, 1);
      assert.equal(
        (await ask("invoke", { id: "fruit.add", args: { number: 8 } })).error.code,
        "NOT_FOUND",
      );
      assert.equal((await ask("describe", { id: "gpu.preview" })).error.code, "NOT_FOUND");
      await page.click("#stop");
      await page.waitForSelector("body[data-connected=no]");
      assert.equal((await ask("search", query)).error.code, "EXECUTION_FAILED");
    });
    await session(dir, page, ["read", "write", "debug"], async (ask, send) => {
      const list = await ask("search", query);
      assert.deepEqual(
        list.value.items.map((i) => i.id),
        ["fruit.add", "fruit.count"],
      );
      const id = "fruit.add";
      const { revision, input } = (await ask("describe", { id })).value;
      assert.equal(input.properties.number.maximum, 8);
      const oversize = await ask("invoke", { id, args: { number: "x".repeat(300000) } });
      assert.equal(oversize.error.code, "INVALID_ARGUMENT");
      assert.match(oversize.error.message, /bridge limit/);
      assert.equal(
        (await ask("invoke", { id, args: { number: 9 } })).error.code,
        "INVALID_ARGUMENT",
      );
      assert.equal((await ask("invoke", { id, args: { number: 5 }, revision })).value.queued, true);
      await page.waitForFunction(() => document.querySelector("output").value === "6");
      const preview = await send(
        call("png", "invoke", { id: "gpu.preview", args: { maxWidth: 32, maxHeight: 32 } }),
      );
      assert.equal(preview.content[0].type, "image");
      assert.ok(preview.structuredContent.value.width <= 32);
      assert.equal((await ask("invoke", { id: "game.status" })).value.paused, false);
    });
    await page.waitForSelector("body[data-connected=no]", { timeout: 3000 });
    await page.check("#readonly");
    await session(dir, page, ["read", "write", "debug"], async (ask) => {
      assert.equal(
        (await ask("invoke", { id: "fruit.add", args: { number: 1 } })).error.code,
        "NOT_FOUND",
      );
      assert.equal((await ask("describe", { id: "gpu.preview" })).error.code, "NOT_FOUND");
      assert.equal((await ask("invoke", { id: "fruit.count" })).value.pears, 6);
      const lost = await ask("invoke", { id: "debug.wait" });
      assert.equal(lost.error.code, "EXECUTION_FAILED");
      await page.waitForSelector("body[data-connected=no]", { timeout: 1500 });
    });
    await page.click("#collect");
    await page.waitForFunction(() => document.querySelector("output").value === "7");
    assert.deepEqual(errors, []);
  });
});
