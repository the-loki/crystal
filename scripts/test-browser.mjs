import { verifyBasin } from "../examples/heliograph/test/basin.browser.mjs";
import { verifyPhysicsWorker } from "../packages/gameplay/physics/test/browser.mjs";
import { verifyJobs } from "../packages/runtime/jobs/test/browser.mjs";
import { withBrowser } from "./browser.mjs";
import { verifyScenery } from "./scenery.browser.mjs";

await import("./test-gpu.mjs");
await withBrowser(verifyJobs);
await withBrowser(verifyPhysicsWorker);
console.log("PASS Jolt Workers");
await withBrowser(verifyScenery);
await withBrowser(verifyBasin);
