import { once } from "node:events";
import { createInterface } from "node:readline";
import type { Agent } from "./catalog.ts";
import { createMcpHandler, rpcError } from "./mcp.ts";

async function respond(handle: ReturnType<typeof createMcpHandler>, line: string) {
  let input: unknown;
  try {
    input = JSON.parse(line);
  } catch {
    return rpcError(null, -32700, "Parse error");
  }
  return handle(input);
}

export async function serveStdio(agent: Agent) {
  const handle = createMcpHandler(agent);
  const lines = createInterface({ input: process.stdin, crlfDelay: Infinity });
  for await (const line of lines) {
    const response = await respond(handle, line);
    if (response && !process.stdout.write(`${JSON.stringify(response)}\n`))
      await once(process.stdout, "drain");
  }
}
