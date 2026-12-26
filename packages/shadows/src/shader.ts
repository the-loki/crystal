export const guard = 2;

export function shader(pageSize: number, maxLevel: number) {
  return /* wgsl */ `
@group(1) @binding(0) var shadowPages:texture_depth_2d_array;
@group(1) @binding(1) var pageSampler:sampler_comparison;
@group(1) @binding(2) var<storage,read> pageTable:array<u32>;
@group(1) @binding(3) var<storage,read_write> pageRequests:array<atomic<u32>>;
@group(1) @binding(4) var<uniform> pageProjection:vec4f;

fn shadowPosition(pos:vec4f)->vec4f {
  return vec4f(pos.xy*pageProjection.x+pageProjection.yz*pos.w,pos.zw);
}

fn pageIndex(side:u32,uv:vec2f)->u32 {
  let cell=min(vec2u(uv*f32(side)),vec2u(side-1u));
  return (side*side-1u)/3u+cell.y*side+cell.x;
}

fn filterShadow(uv:vec2f,depth:f32)->f32 {
  var side=${2 ** maxLevel}u;
  var id=pageIndex(side,uv);
  atomicOr(&pageRequests[id>>5u],1u<<(id&31u));
  loop {
    if(pageTable[id]!=0u || side==1u){break;}
    side=side>>1u;
    id=pageIndex(side,uv);
  }
  let slot=pageTable[id]-1u;
  let pixels=fract(uv*f32(side))*${pageSize}.0+${guard}.0;
  var sum=0.0;
  for(var y=-1;y<=1;y++){
    for(var x=-1;x<=1;x++){
      let coord=(pixels+vec2f(f32(x),f32(y)))/${pageSize + 2 * guard}.0;
      sum+=textureSampleCompareLevel(shadowPages,pageSampler,coord,slot,depth);
    }
  }
  return sum/9.0;
}
`;
}
