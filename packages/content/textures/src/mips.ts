import { timedPass } from "@crystal/graph";

const shader = /* wgsl */ `
@group(0) @binding(0) var image:texture_2d<f32>;
override normal:bool;
@vertex fn cover(@builtin(vertex_index)i:u32)->@builtin(position) vec4f{
  return vec4f(vec2f(f32((i<<1u)&2u),f32(i&2u))*2.-1.,0.,1.);
}
@fragment fn shrink(@builtin(position)p:vec4f)->@location(0) vec4f{
  let src=textureDimensions(image,0);
  let extent=max(vec2u(1),src/2u);
  let left=vec2u(p.xy)*src;
  let right=left+src;
  var value=vec4f(0.);
  for(var y=left.y/extent.y;y*extent.y<right.y;y++){
    for(var x=left.x/extent.x;x*extent.x<right.x;x++){
      let pixel=vec2u(x,y);
      let overlap=min(right,(pixel+1u)*extent)-max(left,pixel*extent);
      let weight=vec2f(overlap)/vec2f(src);
      value+=textureLoad(image,pixel,0)*(weight.x*weight.y);
    }
  }
  if(normal){
    let v=value.xyz*2.-1.;
    let unit=select(vec3f(0.,0.,1.),v*inverseSqrt(max(1e-7,dot(v,v))),dot(v,v)>.0001);
    return vec4f(unit*.5+.5,value.a);
  }
  return value;
}
`;

export type TextureKind = "color" | "data" | "normal";

export function downsample(device: GPUDevice, kind: TextureKind, format: GPUTextureFormat) {
  const module = device.createShaderModule({ label: `Mip ${kind}`, code: shader });
  const pipeline = device.createRenderPipeline({
    label: `Mip ${kind}`,
    layout: "auto",
    vertex: { module, entryPoint: "cover" },
    fragment: {
      module,
      entryPoint: "shrink",
      constants: { normal: Number(kind === "normal") },
      targets: [{ format }],
    },
  });
  const layout = pipeline.getBindGroupLayout(0);
  return (texture: GPUTexture) => {
    const level = (baseMipLevel: number) => texture.createView({ baseMipLevel, mipLevelCount: 1 });
    const targets: { view: GPUTextureView; group: GPUBindGroup }[] = [];
    let src = level(0);
    for (let i = 1; i < texture.mipLevelCount; i++) {
      const view = level(i);
      const group = device.createBindGroup({ layout, entries: [{ binding: 0, resource: src }] });
      targets.push({ view, group });
      src = view;
    }
    return (encoder: GPUCommandEncoder) => {
      for (const { view, group } of targets) {
        const pass = encoder.beginRenderPass(
          timedPass(encoder, {
            label: pipeline.label,
            colorAttachments: [{ view, loadOp: "clear", storeOp: "store" }],
          }),
        );
        try {
          pass.setPipeline(pipeline);
          pass.setBindGroup(0, group);
          pass.draw(3);
        } finally {
          pass.end();
        }
      }
    };
  };
}

/** Build once, record after each write to the base level in the same command encoder. */
export function prepareMipmaps(device: GPUDevice, texture: GPUTexture, kind: TextureKind = "data") {
  const required = GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.RENDER_ATTACHMENT;
  const formats = [
    "rgba8unorm",
    "rgba8unorm-srgb",
    "bgra8unorm",
    "bgra8unorm-srgb",
    "rgba16float",
    "r8unorm",
    "rg8unorm",
    "r16float",
    "rg16float",
  ];
  if (
    texture.dimension !== "2d" ||
    texture.depthOrArrayLayers !== 1 ||
    texture.sampleCount !== 1 ||
    (texture.usage & required) !== required ||
    !formats.includes(texture.format) ||
    !["data", "normal", "color"].includes(kind)
  )
    throw RangeError("Expected a sampled, renderable 2D texture with a supported mip format");
  return downsample(device, kind, texture.format)(texture);
}
