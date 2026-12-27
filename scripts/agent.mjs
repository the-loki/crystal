import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { restrict } from "../packages/runtime/agent/src/restrict.ts";
import { serveStdio } from "../packages/runtime/agent/src/stdio.ts";
import { withBrowser } from "./browser.mjs";
import { buildExamples, scenes } from "./examples.mjs";
import { serve } from "./server.mjs";

export function options([name, ...flags], names) {
  const valid = typeof name === "string" && /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}$/.test(name);
  const gpuTiming = flags.includes("--gpu-timing");
  const taa = flags.includes("--taa");
  const tsr = flags.includes("--tsr");
  const permissions = flags.filter((f) => !["--gpu-timing", "--taa", "--tsr"].includes(f));
  if (
    !valid ||
    !names.includes(name) ||
    (gpuTiming && !flags.includes("--debug")) ||
    ((taa || tsr) && name !== "momiji") ||
    (taa && tsr) ||
    permissions.some((f) => f !== "--write" && f !== "--debug")
  )
    throw Error(
      "Usage: node --conditions=crystal scripts/agent.mjs <scene> [--write] [--debug [--gpu-timing]] [--taa | --tsr]",
    );
  return {
    name,
    grants: ["read", ...permissions.map((f) => f.slice(2))],
    ...(gpuTiming && { gpuTiming }),
    ...(taa && { taa }),
    ...(tsr && { tsr }),
  };
}

export function allowedRequest(origin, name, href, method) {
  const url = new URL(href);
  return (
    url.origin === origin &&
    url.pathname.startsWith(`/${name}/`) &&
    (method === "GET" || method === "HEAD")
  );
}

export { restrict };

function browserAgent(page) {
  return {
    search: (opts) => page.evaluate((q) => window.crystal.search(q), opts),
    describe: (id) => page.evaluate((id) => window.crystal.describe(id), id),
    invoke: (id, args, revision) =>
      page.evaluate((input) => window.crystal.invoke(input.id, input.args, input.revision), {
        id,
        args,
        revision,
      }),
  };
}

async function connect(context, origin, { name, grants, gpuTiming, taa, tsr }) {
  await context.route("**/*", (route) => {
    const req = route.request();
    if (!allowedRequest(origin, name, req.url(), req.method()))
      return route.abort("blockedbyclient");
    return route.continue();
  });
  await context.routeWebSocket("**/*", (socket) => socket.close());
  const page = await context.newPage();
  page.on("pageerror", (error) => console.error(error.message));
  await page.goto(
    `${origin}/${name}/?paused${gpuTiming ? "&gpuTiming" : ""}${taa ? "&taa=1" : ""}${tsr ? "&tsr=1" : ""}`,
    {
      waitUntil: "networkidle",
    },
  );
  await page.waitForFunction(
    () => document.documentElement.dataset.ready === "true" && !!window.crystal,
  );
  await serveStdio(restrict(browserAgent(page), grants));
}

async function main(argv) {
  const root = fileURLToPath(new URL("../", import.meta.url));
  const settings = options(argv, scenes(root));
  const dir = await mkdtemp(join(tmpdir(), "crystal-agent-"));
  try {
    await buildExamples(dir, { root, names: [settings.name] });
    const host = await serve(dir, 0);
    try {
      await withBrowser((context) => connect(context, host.url, settings));
    } finally {
      await host.close();
    }
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

if (import.meta.main) {
  try {
    await main(process.argv.slice(2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
