export const guard = 2;

export function request(maxLevel: number, eye: string) {
  if (maxLevel <= 4) return "let demand=id;";
  return /* wgsl */ `
  let eye=${eye};
  let delta=abs(uv-(eye.xy*vec2f(.5,-.5)+.5));
  let extent=max(max(delta.x,delta.y),max(abs(z-eye.z)*2.,1./f32(side)));
  let level=u32(clamp(floor(log2(4./extent)),4.,${maxLevel}.));
  let demand=pageIndex(1u<<level,uv);
`;
}

export const indexing = /*wgsl*/ `
fn pageIndex(side:u32,uv:vec2f)->u32 {
  let cell=min(vec2u(uv*f32(side)),vec2u(side-1u));
  return (side*side-1u)/3u+cell.y*side+cell.x;
}
`;
function pageLookup(pageSize: number, maxLevel: number, feedback: boolean) {
  return /* wgsl */ `
@group(1) @binding(0) var shadowPages:texture_depth_2d_array;
@group(1) @binding(2) var<storage,read> pageTable:array<u32>;
${indexing}
fn lookupPage(uv:vec2f,z:f32)->vec4f {
  var side=${2 ** maxLevel}u;
  var id=pageIndex(side,uv);
  ${feedback ? `${request(maxLevel, "frame.light*vec4f(frame.eye.xyz,1.)")}atomicOr(&pageRequests[demand>>5u],1u<<(demand&31u));` : ""}
  loop {
    if(pageTable[id]!=0u || side==1u){break;}
    side=side>>1u;
    id=pageIndex(side,uv);
  }
  let slot=pageTable[id]-1u;
  let pixels=fract(uv*f32(side))*${pageSize}.0+${guard}.0;
  return vec4f(pixels,f32(slot),1./(f32(side)*${pageSize}.));
}
`;
}

export function screenShader(pageSize: number, maxLevel: number) {
  return (
    pageLookup(pageSize, maxLevel, false) +
    /* wgsl */ `
@group(1) @binding(1) var pageSampler:sampler_comparison;
fn sunVisibility(uv:vec2f,z:f32)->f32 {
  let page=lookupPage(uv,z);
  return textureSampleCompareLevel(shadowPages,pageSampler,page.xy/${pageSize + 2 * guard}.0,u32(page.z),z);
}
`
  );
}

export function shader(pageSize: number, maxLevel: number, feedback: boolean) {
  return (
    pageLookup(pageSize, maxLevel, feedback) +
    /* wgsl */ `
${feedback ? "@group(1) @binding(3) var<storage,read_write> pageRequests:array<atomic<u32>>;" : ""}
@group(1) @binding(4) var<uniform> pageProjection:vec4f;

fn shadowPosition(pos:vec4f)->vec4f {
  return vec4f(pos.xy*pageProjection.x+pageProjection.yz*pos.w,pos.zw);
}

fn filterShadow(uv:vec2f,depth:f32,n:vec3f)->f32 {
  let page=lookupPage(uv,depth);
  let slot=u32(page.z);
  let pixels=page.xy;
  // One page texel spans 2r/resolution in world space. The sun depth spans 4r.
  // Compare at actual texel centers. One shared comparison depth for a
  // bilinear footprint can erase contact shadows in grazing light.
  let plane=frame.light*vec4f(n,0.);
  let face=select(-1.,1.,plane.z>=0.);
  let dz=face*vec2f(-1.,1.)*plane.xy*(page.w/max(8.*abs(plane.z),1e-20));
  // Cover raster snap error without a full-texel displacement.
  let bias=dot(abs(dz),vec2f(1./128.));
  // Quadratic B-spline weights change continuously when the center
  // moves to the next texel. Equal or nearer reverse Z is fully lit.
  let sub=fract(pixels)-.5;
  let lower=.5*(.5-sub)*(.5-sub);
  let middle=.75-sub*sub;
  let higher=.5*(.5+sub)*(.5+sub);
  let wx=vec3f(lower.x,middle.x,higher.x);
  let wy=vec3f(lower.y,middle.y,higher.y);
  var sum=0.;
  for(var y=-1;y<=1;y++){
    for(var x=-1;x<=1;x++){
      let tap=vec2i(x,y);
      let reference=max(0.,depth+bias+dot(vec2f(tap)-sub,dz));
      let caster=textureLoad(shadowPages,vec2i(pixels)+tap,slot,0);
      sum+=step(caster,reference)*wx[x+1]*wy[y+1];
    }
  }
  return sum;
}
`
  );
}
