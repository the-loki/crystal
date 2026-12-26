import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { failure, success } from "../packages/agent/src/result.ts";
import { serveStdio } from "../packages/agent/src/stdio.ts";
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

export function restrict(agent, grants) {
  const allowed = new Set(grants);
  const permitted = (entry) => allowed.has(entry.permission);
  async function describe(id) {
    const result = await agent.describe(id);
    return result.ok && permitted(result.value)
      ? result
      : failure("NOT_FOUND", "Operation unavailable.");
  }
  async function invoke(id, args, revision) {
    const detail = await describe(id);
    if (!detail.ok) return detail;
    if (revision !== undefined && revision !== detail.value.revision)
      return failure("STALE_REVISION", "Describe this operation again.");
    // The page may replace a module while the bridge is checking its permission.
    return agent.invoke(id, args, detail.value.revision);
  }
  async function search(input = {}) {
    const limit = input.limit ?? 10;
    const items = [];
    let options = input;
    while (true) {
      const result = await agent.search(options);
      if (!result.ok) return result;
      const { revision, nextCursor } = result.value;
      const visible = result.value.items.filter(permitted);
      // A page of hidden operations must not leave an empty final page.
      if (items.length === limit && visible.length)
        return success({ revision, items, nextCursor: options.cursor });
      items.push(...visible);
      if (!nextCursor) return success({ revision, items });
      options = { ...input, cursor: nextCursor, limit: limit - items.length || 50 };
    }
  }
  return { search, describe, invoke };
}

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
