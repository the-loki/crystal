import type { Renderer } from "@crystal/renderer";
import type { Memory } from "@crystal/resources";
import type { ParseOptions, prepare } from "../decode/index.ts";
import type { SkinBackend } from "../skinning/backend.ts";

export interface LoadOptions extends ParseOptions {
  device: GPUDevice;
  renderer: Pick<Renderer, "createMesh"> &
    Partial<Pick<Renderer, "createMaterial" | "createDynamicMesh">>;
  skinning?: SkinBackend;
  memory: Memory;
}

export type Parsed = ReturnType<typeof prepare>;
