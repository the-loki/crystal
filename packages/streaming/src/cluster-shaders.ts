import { instanceWGSL } from "@crystal/renderer";
import { counters, groupTriangles } from "./cluster-table.ts";

export function selectSource(occlusion = "") {
  return (
    instanceWGSL() +
    occlusion +
    /* wgsl */ `
struct Page {
  lo:vec3f, error:f32,
  hi:vec3f, parent:u32,
  child:u32, vertices:u32, triangles:u32, capacity:u32,
}
@group(0) @binding(2) var<storage,read> visible:array<u32>;
@group(0) @binding(3) var<storage,read> pages:array<Page>;
@group(0) @binding(4) var<storage,read> address:array<i32>;
@group(0) @binding(5) var<storage,read_write> records:array<vec4u>;
@group(0) @binding(6) var<storage,read_write> output:array<atomic<u32>>;
@group(0) @binding(7) var<uniform> limits:vec4f;
const NONE=0xffffffffu;
const GROUP=${groupTriangles}u;
const COUNTERS=${counters}u;

fn above(p:Page, plane:vec4f)->bool{
  let corner=select(p.lo,p.hi,plane.xyz>=vec3f(0));
  return dot(plane,vec4f(corner,1))>=-0.00001;
}
fn inside(p:Page, m:mat4x4f)->bool{
  return above(p,m[3]+m[0])&&above(p,m[3]-m[0])&&above(p,m[3]+m[1])
    &&above(p,m[3]-m[1])&&above(p,m[2])&&above(p,m[3]-m[2]);
}
fn priority(p:Page,w:vec4f,scale:f32)->f32 {
  let corner=select(p.hi,p.lo,w.xyz>=vec3f(0));
  let near=max(dot(w,vec4f(corner,1)),0.00001);
  return p.error*scale/near;
}
fn displayCode(id:u32,group:u32,missing:bool,leaf:bool)->u32{
  switch(u32(limits.w)){
    case 1u:{return 4u+id%65532u;}
    case 2u:{return 4u+(id*257u+group)%65532u;}
    case 3u:{return select(select(3u,2u,leaf),1u,missing);}
    default:{return 0u;}
  }
}
fn emit(p:Page,id:u32,instance:u32,side:u32,base:u32,missing:bool){
  let groups=(p.triangles+GROUP-1u)/GROUP;
  let first=atomicAdd(&output[side*4u+1u],groups);
  for(var i=0u;i<groups;i++){
    let n=min(GROUP,p.triangles-i*GROUP);
    let color=displayCode(id,i,missing,p.child==NONE);
    records[(first+i)*2u+side]=vec4u(instance|(color<<16u),base,p.vertices,(i<<8u)|n);
  }
  atomicAdd(&output[8u+side],1u);
  atomicAdd(&output[10u+side],p.triangles);
  if(missing){atomicAdd(&output[12u+side],1u);}
  atomicAdd(&output[COUNTERS+(side+1u)*arrayLength(&pages)+id],1u);
}

fn cut(id:vec3u,side:u32,projection:mat4x4f,pixels:vec2f){
  if(id.x>=arrayLength(&pages)){return;}
  let item=visible[id.y*2u+side];
  let m=transpose(instanceClip(projection,instances[item].model,side==0u));
  let p=pages[id.x];
  if(!inside(p,m)){return;}
  let scale=max(length(m[0].xyz)*pixels.x,length(m[1].xyz)*pixels.y);
  let error=priority(p,m[3],scale);
  let refine=p.child!=NONE&&error>1.;
  let draw=address[id.x]>=0&&(!refine||address[p.child]<0);
  if(!refine&&!draw){return;}
  // Error never increases down a path. Resident siblings always have a resident parent.
  if(p.parent!=NONE&&priority(pages[p.parent],m[3],scale)<=1.){return;}
  ${
    occlusion
      ? `if(!visibleBounds(instances[item].model,p.lo,p.hi)){
    if(draw){atomicAdd(&output[14u],1u);}
    return;
  }`
      : ""
  }
  if(refine){
    let value=clamp(error*1024.,1.,4294967040.);
    atomicMax(&output[COUNTERS+id.x],u32(value));
  }
  if(!draw){return;}
  emit(p,id.x,item,side,u32(address[id.x])>>2u,refine);
}
@compute @workgroup_size(64)
fn cameraCut(@builtin(global_invocation_id) id:vec3u){cut(id,0u,frame.camera,limits.xy);}
@compute @workgroup_size(64)
fn shadowCut(@builtin(global_invocation_id) id:vec3u){cut(id,1u,frame.light,limits.zz);}
`
  );
}

function source(tangents: boolean, alpha: boolean) {
  const stride = tangents ? 16 : 12;
  return (extra: boolean) => /* wgsl */ `
@group(0) @binding(4) var<storage,read> heap:array<u32>;
fn pullInstance(slot:u32)->u32{return visible[slot*4u]&65535u;}
fn pageColor(code:u32,color:vec4f)->vec4f{
  if(code==0u){return color;}
  if(code==1u){return vec4f(2.4,.32,.0,color.w);}
  if(code==2u){return vec4f(.0,1.9,.14,color.w);}
  if(code==3u){return vec4f(.03,.47,2.5,color.w);}
  let hue=fract(f32(code)*vec3f(.7498,.5698,.4383));
  return vec4f(hue*hue*hue*2.5,color.w);
}
fn heap4(i:u32)->vec4f {
  return bitcast<vec4f>(vec4u(heap[i],heap[i+1u],heap[i+2u],heap[i+3u]));
}
fn pullVertex(slot:u32,index:u32)->Vertex{
  let r=slot*4u;
  let range=visible[r+3u];
  if(index>=(range&255u)*3u){return Vertex();}
  let base=visible[r+1u];
  let count=visible[r+2u];
  let first=base+count*${stride + (alpha ? 1 : 0)}u+(range>>8u)*${groupTriangles * 3}u;
  let id=heap[first+index];
  let at=base+id*12u;
  let a=heap4(at);
  let b=heap4(at+4u);
  return Vertex(a.xyz,vec3f(a.w,b.xy),b.zw,pageColor(visible[r]>>16u,heap4(at+8u))
  ${extra ? `,${tangents ? "heap4(base+count*12u+id*4u)" : "vec4f(0,0,0,1)"},${alpha ? `bitcast<f32>(heap[base+count*${stride}u+id])` : "1.0"}` : ""});
}`;
}
export const pullSources = [
  source(false, false),
  source(true, false),
  source(false, true),
  source(true, true),
];
