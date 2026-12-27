import type { Draw, Surface } from "@crystal/gpu";
import type { Memory } from "@crystal/resources";

const shader = /* wgsl */ `
struct Vertex {
  @builtin(position) pos: vec4f,
  @location(0) uv: vec2f
}
@vertex fn vs(@builtin(vertex_index) i: u32) -> Vertex {
  let uv=vec2f(f32((i<<1u)&2u), f32(i&2u));
  return Vertex(vec4f(uv*vec2f(2,-2)+vec2f(-1,1),0,1),uv);
}

@group(0) @binding(0) var source: texture_2d<f32>;
@group(0) @binding(1) var linear: sampler;

@fragment fn fs(f: Vertex) -> @location(0) vec4f {
  let pixel = fwidth(f.uv);
  let scale = pixel * vec2f(textureDimensions(source));
  let count = clamp(i32(ceil(max(scale.x,scale.y)*0.5-0.0001)), 1, 4);
  var color = vec3f(0);
  for(var y=0;y<count;y++){
    for(var x=0;x<count;x++){
      let delta=(vec2f(f32(x),f32(y))+0.5)/f32(count)-0.5;
      color+=textureSampleLevel(source,linear,f.uv+delta*pixel,0).rgb;
    }
  }
  return vec4f(color/f32(count*count),1);
}`;

function build(device: GPUDevice, format: GPUTextureFormat) {
  const module = device.createShaderModule({ label: "Preview", code: shader });
  const pipeline = device.createRenderPipeline({
    label: "Preview",
    layout: "auto",
    vertex: { module, entryPoint: "vs" },
    fragment: { module, entryPoint: "fs", targets: [{ format }] },
  });
  const sampler = device.createSampler({ minFilter: "linear", magFilter: "linear" });
  return (source: GPUTexture, target: GPUTexture) => {
    const group = device.createBindGroup({
      layout: pipeline.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: source.createView() },
        { binding: 1, resource: sampler },
      ],
    });
    const encoder = device.createCommandEncoder();
    const pass = encoder.beginRenderPass({
      label: "Preview",
      colorAttachments: [
        {
          view: target.createView(),
          loadOp: "clear",
          storeOp: "store",
          clearValue: [0, 0, 0, 1],
        },
      ],
    });
    pass.setPipeline(pipeline);
    pass.setBindGroup(0, group);
    pass.draw(3);
    pass.end();
    device.queue.submit([encoder.finish()]);
  };
}

const pipelines = new WeakMap<GPUDevice, ReturnType<typeof build>>();

function base64(blob: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1]);
    reader.onerror = () => reject(reader.error);
    reader.onabort = () => reject(Error("Preview encoding was cancelled"));
    reader.readAsDataURL(blob);
  });
}

function extent(width: number, height: number, maxWidth: number, maxHeight: number) {
  for (const n of [maxWidth, maxHeight])
    if (!Number.isInteger(n) || n < 1 || n > 1024) throw RangeError("Invalid preview bounds");
  if (width < 1 || height < 1) throw RangeError("Empty surface");
  const scale = Math.min(1, maxWidth / width, maxHeight / height);
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

export async function preview(
  surface: Surface,
  draw: Draw,
  memory: Memory,
  maxWidth = 640,
  maxHeight = 640,
  advance?: () => Promise<void>,
) {
  const size = surface.inspect();
  const { width, height } = extent(size.width, size.height, maxWidth, maxHeight);
  const { device, format } = surface;
  const bytes = width * height * 4;
  // The encoder, PNG blob and base64 string may coexist while the reader resolves.
  const cost = memory.reserve("PNG preview", { vram: bytes, ram: (bytes + height + 2048) * 6 });
  try {
    const canvas = new OffscreenCanvas(width, height);
    const context = canvas.getContext("webgpu");
    if (!context) throw Error("Cannot create preview surface");
    context.configure({ device, format });
    try {
      const resize = pipelines.get(device) ?? build(device, format);
      pipelines.set(device, resize);
      if (advance) await advance();
      resize(surface.frame(draw), context.getCurrentTexture());
      const mimeType = "image/png";
      const data = await base64(await canvas.convertToBlob({ type: mimeType }));
      return { type: "image", mimeType, width, height, data };
    } finally {
      context.unconfigure();
    }
  } finally {
    cost.release();
  }
}
