import { shared } from "../materials/shaders.ts";
import { expandVisibility, orderedCamera, orderedVisibility } from "./ordered.ts";

export function cullSource(test = "") {
  return (
    shared() +
    /* wgsl */ `
struct Draw {
  indexCount: u32,
  count: atomic<u32>,
  firstIndex: u32,
  baseVertex: i32,
  firstInstance: u32,
}
struct Bounds {
  center: vec4f, // .w stores the number of active instances.
  extent: vec4f, // Both (0), camera (-1), ordered camera (-2), sun (1).
}
@group(0) @binding(2) var<storage, read_write> visible: array<u32>;
struct Commands {
  draw:array<Draw,2>,
  ${test ? "hidden:atomic<u32>," : ""}
}
@group(0) @binding(3) var<storage, read_write> commands: Commands;
@group(0) @binding(4) var<uniform> bounds: Bounds;

${test}
fn intersects(plane: vec4f) -> bool {
  let centerDistance = dot(plane.xyz, bounds.center.xyz) + plane.w;
  return centerDistance + dot(abs(plane.xyz), bounds.extent.xyz) >= 0.0;
}

fn inside(clip: mat4x4f) -> bool {
  let m = transpose(clip);
  return intersects(m[3]+m[0]) && intersects(m[3]-m[0])
    && intersects(m[3]+m[1]) && intersects(m[3]-m[1])
    && intersects(m[2]) && intersects(m[3]-m[2]);
}

fn cameraVisible(index:u32)->bool {
  let model=instances[index].model;
  return inside(instanceClip(frame.camera,model,true))${test ? " && survives(model)" : ""};
}
${orderedVisibility}
${test ? "" : expandVisibility}
@compute @workgroup_size(64)
fn cull(@builtin(global_invocation_id) id: vec3u) {
  let count=u32(bounds.center.w);
  if(bounds.extent.w == ${orderedCamera}.) {
    retain(id.x,count);
    return;
  }
  if(id.x>=count){return;}
  // Even slots feed the camera. Odd slots keep off-camera shadow casters.
  if (bounds.extent.w <= 0.0 && cameraVisible(id.x)) {
    visible[2u*atomicAdd(&commands.draw[0].count,1u)] = id.x;
  }
  if (frame.sun.w>0.0 && bounds.extent.w >= 0.0 && inside(frame.light*instances[id.x].model)) {
    visible[2u*atomicAdd(&commands.draw[1].count,1u)+1u] = id.x;
  }
}
`
  );
}

export const visibleBounds = /* wgsl */ `
@group(1) @binding(0) var hierarchy:texture_2d<f32>;
@group(1) @binding(1) var<uniform> screenSize:vec2u;

fn visibleBounds(model:mat4x4f,minimum:vec3f,maximum:vec3f)->bool {
  var lo=vec2f(1);
  var hi=vec2f(0);
  var nearest=0.0;
  for(var i=0u;i<8u;i++){
    let side=vec3u(i,i>>1u,i>>2u)&vec3u(1);
    let local=select(minimum,maximum,side!=vec3u(0));
    let clip=relativeClip(frame.camera,observer(),model,local);
    // Do not project clipped boxes, especially those crossing the eye or near plane.
    if(clip.w<=1e-5 || clip.z<=1e-5 || clip.z>=clip.w || any(abs(clip.xy)>=vec2f(clip.w))){
      return true;
    }
    let point=clip.xyz/clip.w;
    let uv=point.xy*vec2f(0.5,-0.5)+0.5;
    lo=min(lo,uv);
    hi=max(hi,uv);
    nearest=max(nearest,point.z);
  }
  let first=vec2i(floor(lo*vec2f(screenSize)))-1;
  let last=vec2i(floor(hi*vec2f(screenSize)))+1;
  if(any(first<vec2i(0))||any(last>=vec2i(screenSize))){return true;}

  // Level zero covers 2x2 pixels. The last cell absorbs any odd tail.
  let span=vec2u(last-first+1);
  let level=min(firstLeadingBit(max(2u,max(span.x,span.y)))-1u,textureNumLevels(hierarchy)-1u);
  let shifts=vec2u(level+1u);
  let edge=textureDimensions(hierarchy,level)-1u;
  let begin=min(vec2u(first)>>shifts,edge);
  let end=min(vec2u(last)>>shifts,edge);
  for(var y=begin.y;y<=end.y;y++){
    for(var x=begin.x;x<=end.x;x++){
      let farthest=textureLoad(hierarchy,vec2u(x,y),level).r;
      if(nearest>=farthest*(1.0-0.0001)){return true;}
    }
  }
  return false;
}
`;

export const testBounds =
  visibleBounds +
  /* wgsl */ `
fn survives(model:mat4x4f)->bool {
  let c=bounds.center.xyz;
  let r=bounds.extent.xyz;
  if(visibleBounds(model,c-r,c+r)){return true;}
  atomicAdd(&commands.hidden,1u);
  return false;
}
`;

export function reduceSource(input: "single" | "msaa" | "level") {
  const source = {
    single: "texture_depth_2d",
    msaa: "texture_depth_multisampled_2d",
    level: "texture_2d<f32>",
  };
  const read =
    input === "msaa"
      ? `for(var s=0;s<4;s++){farthest=min(farthest,textureLoad(source,coord,s));}`
      : `farthest=min(farthest,textureLoad(source,coord,0)${input === "level" ? ".r" : ""});`;
  return /* wgsl */ `
@group(0) @binding(0) var source:${source[input]};
@group(0) @binding(1) var destination:texture_storage_2d<r32float,write>;

@compute @workgroup_size(8,8)
fn reduce(@builtin(global_invocation_id) id:vec3u){
  let size=textureDimensions(destination);
  if(any(id.xy>=size)){return;}
  let begin=id.xy*2u;
  // The first level rounds up. Native mips round down, so their last row/column
  // can contain a third source texel. Include every sample from both cases.
  let end=select(begin+2u,textureDimensions(source),id.xy+1u==size);
  var farthest=1.0;
  for(var y=begin.y;y<end.y;y++){
    for(var x=begin.x;x<end.x;x++){
      let coord=vec2u(x,y);
      ${read}
    }
  }
  textureStore(destination,id.xy,vec4f(farthest));
}
`;
}
