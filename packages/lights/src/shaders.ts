import type { LightOptions } from "./lights.ts";

const structures = /* wgsl */ `
struct LampGrid {
  camera: mat4x4f,
  size: vec2u,
  columns: u32,
  count: u32,
}
struct LocalLamp {
  centerRadius: vec4f,
  powerInner: vec4f,
  axisOuter: vec4f,
}
`;

export function compute({ tileSize, maxPerTile }: Required<LightOptions>) {
  return (
    structures +
    /* wgsl */ `
struct Counts {
  activeTiles:atomic<u32>,
  references:atomic<u32>,
  maxCandidates:atomic<u32>,
  overflowTiles:atomic<u32>,
  dropped:atomic<u32>,
}
@group(0) @binding(0) var<uniform> grid:LampGrid;
@group(0) @binding(1) var<storage,read> lamps:array<LocalLamp>;
@group(0) @binding(2) var<storage,read_write> tiles:array<u32>;
@group(0) @binding(3) var<storage,read_write> counts:Counts;
var<workgroup> votes:array<atomic<u32>,2>;

fn sphere(lamp:LocalLamp)->vec4f {
  let outer=lamp.axisOuter.w;
  let p=lamp.centerRadius;
  if(outer<0.0){return p;}
  let narrow=outer>0.70710678;
  let offset=select(outer,0.5/max(outer,0.5),narrow);
  let extent=select(sqrt(max(0.0,1.0-outer*outer)),offset,narrow);
  return vec4f(p.xyz+lamp.axisOuter.xyz*(p.w*offset),p.w*(extent+0.000001));
}

fn reaches(plane:vec4f,bound:vec4f)->bool {
  return dot(plane,vec4f(bound.xyz,1.0))>=-bound.w*length(plane.xyz);
}

fn touches(lamp:LocalLamp,planes:array<vec4f,6>)->bool {
  if(all(lamp.powerInner.xyz==vec3f(0.0))){return false;}
  let bound=sphere(lamp);
  for(var p=0u;p<6u;p++){
    if(!reaches(planes[p],bound)){return false;}
  }
  return true;
}

@compute @workgroup_size(64)
fn assign(@builtin(workgroup_id) tile:vec3u,@builtin(local_invocation_index) lane:u32){
  let scale=vec2f(2.0,-2.0)/vec2f(grid.size);
  let start=tile.xy*${tileSize}u;
  let lo=vec2f(start)*scale+vec2f(-1.0,1.0);
  let hi=vec2f(min(start+${tileSize}u,grid.size))*scale+vec2f(-1.0,1.0);
  let m=transpose(grid.camera);
  let planes=array<vec4f,6>(m[0]-m[3]*lo.x,m[3]*hi.x-m[0],
    m[1]-m[3]*hi.y,m[3]*lo.y-m[1],m[2],m[3]-m[2]);
  let base=(tile.y*grid.columns+tile.x)*${maxPerTile + 1}u;
  var total=0u;
  let word=lane>>5u;
  let flag=1u<<(lane&31u);
  for(var chunk=0u;chunk<grid.count;chunk+=64u){
    if(lane<2u){atomicStore(&votes[lane],0u);}
    workgroupBarrier();
    let id=chunk+lane;
    let hit=id<grid.count && touches(lamps[id],planes);
    if(hit){atomicOr(&votes[word],flag);}
    workgroupBarrier();
    let first=atomicLoad(&votes[0]);
    let second=atomicLoad(&votes[1]);
    let low=countOneBits(first);
    // Lower bit positions win, independent of workgroup execution order.
    let rank=select(countOneBits(first&(flag-1u)),low+countOneBits(second&(flag-1u)),word!=0u);
    if(hit && total+rank<${maxPerTile}u){tiles[base+1u+total+rank]=id;}
    total+=low+countOneBits(second);
    workgroupBarrier();
  }
  if(lane==0u){
    let kept=min(total,${maxPerTile}u);
    tiles[base]=kept;
    if(total>0u){
      atomicAdd(&counts.activeTiles,1u);
      atomicAdd(&counts.references,kept);
      atomicMax(&counts.maxCandidates,total);
    }
    if(total>kept){
      atomicAdd(&counts.overflowTiles,1u);
      atomicAdd(&counts.dropped,total-kept);
    }
  }
}
`
  );
}

export function fragment({ tileSize, maxPerTile }: Required<LightOptions>) {
  return (
    structures +
    /* wgsl */ `
@group(2) @binding(3) var<uniform> lampGrid:LampGrid;
@group(2) @binding(4) var<storage,read> localLamps:array<LocalLamp>;
@group(2) @binding(5) var<storage,read> lampTiles:array<u32>;

fn coneFalloff(lamp:LocalLamp,l:vec3f)->f32{
  let outer=lamp.axisOuter.w;
  if(outer<0.0){return 1.0;}
  let cosine=dot(lamp.axisOuter.xyz,-l);
  let inner=lamp.powerInner.w;
  if(inner<=outer){return select(0.0,1.0,cosine>=inner);}
  let weight=saturate((cosine-outer)/(inner-outer));
  return weight*weight;
}

fn localLights(f:Fragment,s:Surface,v:vec3f,f0:vec3f,nv:f32)->vec3f{
  if(lampGrid.count==0u){return vec3f(0.0);}
  let tile=vec2u(f.position.xy)/${tileSize}u;
  let base=(tile.x+tile.y*lampGrid.columns)*${maxPerTile + 1}u;
  let count=lampTiles[base];
  var sum=vec3f(0.0);
  for(var i=0u;i<count;i++){
    let lamp=localLamps[lampTiles[base+1u+i]];
    let delta=lamp.centerRadius.xyz-f.world;
    let rr=lamp.centerRadius.w*lamp.centerRadius.w;
    let dd=dot(delta,delta);
    if(dd>=rr||dot(s.normal,delta)<=0.0){continue;}
    let l=unit(delta);
    let radial=dd/rr;
    let fade=1.0-radial*radial;
    let attenuation=coneFalloff(lamp,l)*fade*fade/max(dd,0.0001);
    sum+=directLight(s,v,f0,nv,l,lamp.powerInner.xyz*attenuation);
  }
  return sum;
}
`
  );
}
