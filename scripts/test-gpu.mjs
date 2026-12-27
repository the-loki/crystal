import { globSync } from "node:fs";
import { build } from "esbuild";
import { withBrowser } from "./browser.mjs";
import { workspacePackages } from "./workspace.mjs";

const files = workspacePackages()
  .flatMap(({ dir }) => globSync(`${dir.replaceAll("\\", "/")}/test/**/browser.ts`))
  .map((file) => file.replaceAll("\\", "/"))
  .sort();
const code = files.map((file, i) => `import * as test${i} from "./${file}";`).join("\n");
const groups = files.map((_, i) => `test${i}`).join(",");
const contents = `import { openGPU } from "./packages/render/gpu/src/index.ts";
${code}
export async function run(){
  const surface=await openGPU(new OffscreenCanvas(1,1));
  const {device}=surface;
  const {vendor,architecture,isFallbackAdapter}=device.adapterInfo;
  console.log("WebGPU",vendor,architecture,isFallbackAdapter?"fallback":"hardware");
  const errors=[];
  device.addEventListener("uncapturederror",e=>errors.push(e.error.message));
  let count=0;
  try{
    for(const group of [${groups}]){
      for(const [name,check] of Object.entries(group)){
        device.pushErrorScope("validation");
        await check(device);
        await device.queue.onSubmittedWorkDone();
        const failure=await device.popErrorScope();
        if(failure)throw Error(name+" "+failure.message);
        console.log("PASS",name);
        count++;
      }
    }
    if(!count||errors.length) throw Error("WebGPU checks failed "+errors.join("\\n"));
  } finally{surface.destroy();}
}`;
const result = await build({
  stdin: { contents, resolveDir: process.cwd(), loader: "ts" },
  format: "esm",
  bundle: true,
  conditions: ["crystal"],
  write: false,
});
await withBrowser(async (context) => {
  const page = await context.newPage();
  page.on("console", (message) => console.log(message.text()));
  await page.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== "http://127.0.0.1") return route.abort();
    if (url.pathname === "/test.js")
      return route.fulfill({ contentType: "text/javascript", body: result.outputFiles[0].text });
    return route.fulfill({
      contentType: "text/html",
      body: "<!doctype html><title>Crystal GPU tests</title>",
    });
  });
  await page.goto("http://127.0.0.1/", { waitUntil: "networkidle" });
  await page.evaluate(async () => {
    const suite = await import("/test.js");
    await Promise.race([
      suite.run(),
      new Promise((_, reject) =>
        setTimeout(() => reject(Error("Timed out waiting for GPU tests")), 90000),
      ),
    ]);
  });
});
