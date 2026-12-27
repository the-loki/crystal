import type { Optional } from "@crystal/core";
import type { PhysicsWorld } from "./types.ts";
import type { Message, Request } from "./worker/messages.ts";
import { createWorld } from "./world/index.ts";

let world: Optional<PhysicsWorld>;

async function dispatch(request: Request) {
  if (request.type === "open") {
    if (world) throw new Error("Physics worker already initialized");
    world = await createWorld(request.options, request.options.threads ?? 0, true);
    return;
  }
  if (!world) throw new Error("Physics worker is not initialized");
  switch (request.type) {
    case "statics":
      return world.updateStatics(request.changes);
    case "step":
      return world.step(request.count, request.commands);
    case "raycast":
      return world.raycast(request.ray.origin, request.ray.direction, request.ray);
    case "rays":
      return world.raycasts(request.rays);
    case "inspect":
      return world.inspect();
    case "dispose":
      world.dispose();
      world = undefined;
      return;
    default:
      throw new Error("Unknown physics request");
  }
}

globalThis.onmessage = async ({ data: { id, request } }: MessageEvent<Message>) => {
  try {
    const result = await dispatch(request);
    const transfer =
      result && "transforms" in result ? [result.ids.buffer, result.transforms.buffer] : [];
    globalThis.postMessage({ id, result }, { transfer });
  } catch (error) {
    globalThis.postMessage({ id, error: error instanceof Error ? error.message : String(error) });
  }
};
