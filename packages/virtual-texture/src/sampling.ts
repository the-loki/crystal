import type { PageTable } from "@crystal/pages";

function sampling(level: number, tileSize: number) {
  return /* wgsl */ `
@group(3) @binding(0) var virtualTiles:texture_2d_array<f32>;
@group(3) @binding(1) var virtualFilter:sampler;
@group(3) @binding(2) var<storage,read> virtualPages:array<u32>;
@group(3) @binding(3) var<storage,read_write> virtualRequests:array<atomic<u32>>;

fn virtualPageID(side:u32,cell:vec2u)->u32{
  return (side*side-1u)/3u+cell.y*side+cell.x;
}

fn virtualSample(coord:vec2f,detail:u32)->vec4f{
  let uv=saturate(coord);
  var side=1u<<min(detail,${level}u);
  var cell=min(vec2u(uv*f32(side)),vec2u(side-1u));
  var id=virtualPageID(side,cell);
  atomicOr(&virtualRequests[id>>5u],1u<<(id&31u));
  loop{
    if(virtualPages[id]!=0u||side==1u){break;}
    side>>=1u;
    cell=cell>>vec2u(1u);
    id=virtualPageID(side,cell);
  }
  let local=uv*f32(side)-vec2f(cell);
  let bordered=(1.0+local*${tileSize}.0)/${tileSize + 2}.0;
  return textureSampleLevel(virtualTiles,virtualFilter,bordered,i32(virtualPages[id]-1u),0.0);
}

fn virtualSampleGrad(uv:vec2f,dx:vec2f,dy:vec2f)->vec4f{
  let footprint=max(max(length(dx),length(dy))*${tileSize}.0,1e-8);
  let detail=clamp(round(-log2(footprint)),0.0,${level}.0);
  return virtualSample(uv,u32(detail));
}
`;
}

export function binding(device: GPUDevice, texture: GPUTexture, pages: PageTable) {
  const visibility = GPUShaderStage.FRAGMENT;
  const layout = device.createBindGroupLayout({
    entries: [
      { binding: 0, visibility, texture: { viewDimension: "2d-array" } },
      { binding: 1, visibility, sampler: { type: "filtering" } },
      { binding: 2, visibility, buffer: { type: "read-only-storage" } },
      { binding: 3, visibility, buffer: { type: "storage" } },
    ],
  });
  const group = device.createBindGroup({
    layout,
    entries: [
      { binding: 0, resource: texture.createView({ dimension: "2d-array" }) },
      { binding: 1, resource: device.createSampler({ magFilter: "linear", minFilter: "linear" }) },
      { binding: 2, resource: { buffer: pages.table } },
      { binding: 3, resource: { buffer: pages.feedback } },
    ],
  });
  return { layout, group, code: sampling(pages.pool.maxLevel, texture.width - 2) };
}
