import { verifyPhysicsWorker } from "../packages/physics/test/browser.mjs";
import { withBrowser } from "./browser.mjs";

await import("./test-gpu.mjs");
await withBrowser(verifyPhysicsWorker);
console.log("PASS Jolt Workers");
