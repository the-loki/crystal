export {
  type EmbeddedImage,
  type ParsedGLB,
  type ParseOptions,
  parseGLB,
  type Source,
} from "./decode/index.ts";
export type { Rig, SkinData } from "./decode/skin.ts";
export type { Deformation, SkinBackend, SkinTarget } from "./skinning/backend.ts";
export { type LoadedGLB, loadGLB } from "./upload/index.ts";
export type { LoadOptions } from "./upload/options.ts";
