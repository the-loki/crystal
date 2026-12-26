import type { Nullable, Optional } from "@crystal/core";
import { type Agent, searchSchema } from "./catalog.ts";
import { failure, type Result, success } from "./result.ts";
import { isRecord, schema as s, validate } from "./schema.ts";

export type McpAgent = {
  [K in keyof Agent]: (
    ...args: Parameters<Agent[K]>
  ) => ReturnType<Agent[K]> | Promise<Awaited<ReturnType<Agent[K]>>>;
};

const idSchema = s.string({ minLength: 1, maxLength: 128 });
const describeSchema = s.object({ id: idSchema });
const invokeSchema = s.object({ id: idSchema, revision: s.optional(s.integer({ minimum: 0 })) });
const tools = [
  {
    name: "crystal.search",
    description:
      "Find permitted operations by id or summary. Repeat the query with nextCursor as cursor for more.",
    inputSchema: searchSchema,
  },
  {
    name: "crystal.describe",
    description: "Read an operation's input schema, permission and catalog revision.",
    inputSchema: describeSchema,
  },
  {
    name: "crystal.invoke",
    description:
      "Run a permitted operation by id using the args from its description. May modify state. Supply revision to reject stale calls.",
    inputSchema: {
      ...invokeSchema,
      properties: { ...invokeSchema.properties, args: { type: "object" } },
    },
  },
];

type Id = string | number;
export function rpcError(id: Nullable<Id>, code: number, message: string) {
  return { jsonrpc: "2.0", id, error: { code, message } };
}
function reply<T extends object>(id: Id, result: T) {
  return { jsonrpc: "2.0", id, result };
}

function toolOutput(result: Result<unknown>) {
  const value = result.ok ? result.value : undefined;
  const text = (body: Result<unknown>) => ({ type: "text", text: JSON.stringify(body) });
  if (
    isRecord(value) &&
    value.type === "image" &&
    value.mimeType === "image/png" &&
    typeof value.data === "string" &&
    value.data.startsWith("iVBORw0KGgo") &&
    Number.isSafeInteger(value.width) &&
    Number.isSafeInteger(value.height)
  ) {
    const { data, ...metadata } = value;
    const summary = success(metadata);
    return {
      content: [{ type: "image", mimeType: value.mimeType, data }, text(summary)],
      structuredContent: summary,
      isError: false,
    };
  }
  return { content: [text(result)], structuredContent: result, isError: !result.ok };
}

async function callTool(agent: McpAgent, id: Id, params: unknown) {
  if (!isRecord(params) || typeof params.name !== "string")
    return rpcError(id, -32602, "Expected tool name");
  const input = params.arguments === undefined ? {} : params.arguments;
  if (!isRecord(input)) return rpcError(id, -32602, "Expected tool arguments");
  let result: Result<unknown>;
  switch (params.name) {
    case "crystal.search":
      result = validate(searchSchema, input) ?? (await agent.search(input));
      break;
    case "crystal.describe":
      result = validate(describeSchema, input) ?? (await agent.describe(input.id as string));
      break;
    case "crystal.invoke": {
      const { args, ...header } = input;
      result =
        validate(invokeSchema, header) ??
        (await agent.invoke(header.id as string, args, header.revision as Optional<number>));
      break;
    }
    default:
      return rpcError(id, -32602, "Unknown tool");
  }
  return reply(id, toolOutput(result));
}

function validClient(params: unknown) {
  return (
    isRecord(params) &&
    typeof params.protocolVersion === "string" &&
    isRecord(params.capabilities) &&
    isRecord(params.clientInfo) &&
    typeof params.clientInfo.name === "string" &&
    typeof params.clientInfo.version === "string"
  );
}

export function createMcpHandler(agent: McpAgent) {
  let state: "new" | "waiting" | "ready" = "new";
  return async (message: unknown) => {
    if (!isRecord(message) || message.jsonrpc !== "2.0" || typeof message.method !== "string")
      return rpcError(null, -32600, "Invalid request");
    const { id, method } = message;
    if (id === undefined) {
      if (method === "notifications/initialized" && state === "waiting") state = "ready";
      return;
    }
    if (typeof id !== "string" && typeof id !== "number")
      return rpcError(null, -32600, "Invalid id");
    if (message.params !== undefined && !isRecord(message.params))
      return rpcError(id, -32602, "Expected request parameters");
    if (method === "ping") return reply(id, {});
    if (method === "initialize" && state === "new") {
      if (!validClient(message.params))
        return rpcError(
          id,
          -32602,
          "Expected protocol version, capabilities and client information",
        );
      state = "waiting";
      return reply(id, {
        protocolVersion: "2025-11-25",
        capabilities: { tools: {} },
        serverInfo: { name: "crystal", version: "0.1.0" },
      });
    }
    if (state !== "ready") return rpcError(id, -32002, "Server not initialized");
    if (method === "tools/list") {
      if (message.params?.cursor !== undefined) return rpcError(id, -32602, "Invalid cursor");
      return reply(id, { tools: structuredClone(tools) });
    }
    if (method === "tools/call") {
      try {
        return await callTool(agent, id, message.params);
      } catch {
        return reply(
          id,
          toolOutput(
            failure("EXECUTION_FAILED", "Agent call failed. Inspect the state before retrying."),
          ),
        );
      }
    }
    return rpcError(id, -32601, "Method not found");
  };
}
