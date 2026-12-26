import { worldNoiseWGSL } from "@crystal/renderer";
import { waterWGSL } from "@crystal/water";

function check(ok: boolean, message: string) {
  if (!ok) throw Error(message);
}

const points = 2048;
async function sample(device: GPUDevice, lines: string[]) {
  const size = points * lines.length * 16;
  const source = /* wgsl */ `
 ${worldNoiseWGSL}
 ${waterWGSL}
 @group(0) @binding(0) var<storage, read_write> field:array<vec4f>;
 @compute @workgroup_size(64) fn inspect(@builtin(global_invocation_id) id:vec3u){
   let i=id.x;
   let p=vec2f(12410.5,-15680.25)+vec2f(f32(i%64u),f32(i/64u))*vec2f(.327,1.75);
   let x=vec2f(.012,0.);
   let y=x.yx;
   let wind=vec2f(.62,0.);
   let t=36.;
   ${lines.map((line, index) => `field[i+${index * points}u]=${line};`).join("\n")}
 }`;
  const module = device.createShaderModule({ code: source });
  const report = await module.getCompilationInfo();
  const errors = report.messages.filter((m) => m.type === "error");
  check(errors.length === 0, errors.map((e) => e.message).join("\n"));
  const program = await device.createComputePipelineAsync({ layout: "auto", compute: { module } });
  const output = device.createBuffer({
    size,
    usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC,
  });
  const read = device.createBuffer({
    size,
    usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
  });
  try {
    const group = device.createBindGroup({
      layout: program.getBindGroupLayout(0),
      entries: [{ binding: 0, resource: { buffer: output } }],
    });
    const encoder = device.createCommandEncoder();
    const pass = encoder.beginComputePass();
    pass.setPipeline(program);
    pass.setBindGroup(0, group);
    pass.dispatchWorkgroups(points / 64);
    pass.end();
    encoder.copyBufferToBuffer(output, 0, read, 0, size);
    device.queue.submit([encoder.finish()]);
    await read.mapAsync(GPUMapMode.READ);
    const values = new Float32Array(read.getMappedRange().slice(0));
    check(values.every(Number.isFinite), "Invalid surface sample");
    return lines.map((_, i) => values.subarray(i * points * 4, (i + 1) * points * 4));
  } finally {
    read.destroy();
    output.destroy();
  }
}

function rms(values: Float32Array, component: number) {
  let total = 0;
  for (let i = component; i < values.length; i += 4) total += values[i] ** 2;
  return Math.sqrt(total / points);
}

export async function checkWaterSlopeFiltering(device: GPUDevice) {
  const pack = (args: string) => `waterWaves(p,${args})`;
  const [east, north, wide, stripe, calm] = await sample(device, [
    pack("x,y,t,wind"),
    pack("x,y,t,wind.yx"),
    pack("x*4800.,y*4800.,t,wind"),
    pack("x*4800.,y,t,wind"),
    pack("x,y,t,vec2f(0.)"),
  ]);
  check(
    rms(east, 0) > 0.018 && rms(east, 0) > 1.55 * rms(east, 1),
    "Wind did not orient the wave train",
  );
  check(rms(north, 1) > 1.55 * rms(north, 0), "Turning the wind left the waves behind");
  check(
    rms(wide, 0) < 0.0001 && rms(wide, 1) < 0.0001,
    "Minified ripples still perturb the normal",
  );
  check(rms(wide, 3) > rms(east, 3) + 0.025, "Unresolved slopes did not broaden the highlight");
  check(rms(stripe, 0) < rms(east, 0) * 0.1, "An elongated footprint undersampled crossing waves");
  check(rms(calm, 0) < rms(east, 0) * 0.4, "A calm surface has wind-driven chop");
}

export async function checkWaterTravel(device: GPUDevice) {
  const [height] = await sample(device, [
    `vec4f(waterWaves(p,x,y,t,wind).z,
   waterWaves(p+vec2f(.38,0.),x,y,t+.1,wind).z,
   waterWaves(p-vec2f(.38,0.),x,y,t+.1,wind).z,
   waterWaves(p,x,y,t,wind).z)`,
  ]);
  let downwind = 0,
    upwind = 0;
  for (let i = 0; i < height.length; i += 4) {
    check(height[i] === height[i + 3], "Wave phase changed at fixed coordinates and time");
    downwind += (height[i] - height[i + 1]) ** 2;
    upwind += (height[i] - height[i + 2]) ** 2;
  }
  check(downwind > 0 && downwind < 0.35 * upwind, "The long waves did not travel with the wind");
}

export async function checkWaterCrestNormals(device: GPUDevice) {
  const band = (offset: number) => `waterBand(p-vec2f(12410.5,-15680.25)+vec2f(${offset},0.),x,y,t,
  vec4f(.37,.61,.89,1.4),vec4f(.1,-.2,.13,-.6),vec4f(.024),vec4f(.14))`;
  const [samples] = await sample(device, [
    `vec4f(${band(0)}.x,${band(0.005)}.z,${band(-0.005)}.z,0.)`,
  ]);
  let error = 0,
    power = 0;
  for (let i = 0; i < samples.length; i += 4) {
    const exact = (samples[i + 1] - samples[i + 2]) / 0.01;
    error += (samples[i] - exact) ** 2;
    power += exact ** 2;
  }
  check(Math.sqrt(error / power) < 0.04, "Crest normals do not follow the wave height");
}

export async function checkWaterSmallRipples(device: GPUDevice) {
  const [sharp, reduced] = await sample(device, [
    "waterWaves(p,x,y,t,wind)-waterWaves(p+2.*x,x,y,t,wind)",
    "waterWaves(p,x*7.,y*7.,t,wind)-waterWaves(p+2.*x,x*7.,y*7.,t,wind)",
  ]);
  check(rms(sharp, 0) > 1.2 * rms(reduced, 0), "Sub-decimetre ripples survived minification");
  check(rms(sharp, 0) < 0.018, "Fine ripples became discontinuous at large coordinates");
}
