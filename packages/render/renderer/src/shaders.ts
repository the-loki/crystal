import { expandVisibility, orderedCamera, orderedVisibility } from "./ordered.ts";
import { mappedSurface, mappedVertex, type Variant } from "./pbr.ts";
import { surfaces } from "./surfaces.ts";
import type { ShadowMap } from "./types.ts";

export function shared(motion = false) {
  return /* wgsl */ `
struct Frame {
  camera: mat4x4f,
  eye: vec4f,
  sun: vec4f,
  radiance: vec4f,
  ambient: vec4f,
  zenith: vec4f,
  horizon: vec4f, // w stores clip-space depth at the eye for relative projection
  fog: vec4f,
  light: mat4x4f,
  clipPlane:vec4f,
  ${motion ? "previousCamera:mat4x4f, pixels:vec4f, previousEye:vec4f," : ""}
  surfaceParams:vec4f,
}
struct Instance {
  model: mat4x4f,
  tint: vec4f,
  material: vec4f,
}
@group(0) @binding(0) var<uniform> frame: Frame;
@group(0) @binding(1) var<storage, read> instances: array<Instance>;
fn relativeClip(vp:mat4x4f, anchor:vec4f, model:mat4x4f, point:vec3f)->vec4f{
  // New instances have a zero history matrix and must keep w=0.
  if (anchor.w==0. || model[3].w!=1.) {return vp*(model*vec4f(point,1.));}
  let local=(model*vec4f(point,0.)).xyz+(model[3].xyz-anchor.xyz);
  return vp*vec4f(local,0.)+vec4f(0.,0.,anchor.w,0.);
}
fn observer()->vec4f{
  return vec4f(frame.eye.xyz,frame.horizon.w);
}
fn instanceClip(vp:mat4x4f,model:mat4x4f,camera:bool)->mat4x4f{
  var clip=vp*model;
  if(camera&&frame.horizon.w!=0.){clip[3]=relativeClip(vp,observer(),model,vec3f(0.));}
  return clip;
}
`;
}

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

const velocity = /* wgsl */ `
struct TemporalOutput{
  @location(0) color:vec4f,
  @location(1) motion:vec2f,
}
fn displacement(pixel:vec2f,previous:vec4f)->vec2f{
  if(previous.w<=1e-6){return vec2f(0);}
  let previousUV=previous.xy/previous.w*vec2f(0.5,-0.5)+0.5;
  let unjittered=pixel-frame.pixels.zw;
  return clamp(previousUV*frame.pixels.xy-unjittered,vec2f(-65504),vec2f(65504));
}
`;
function output(motion: boolean) {
  return motion ? "TemporalOutput" : "@location(0) vec4f";
}

function lighting(motion: boolean) {
  return (
    shared(motion) +
    (motion ? velocity : "") +
    /* wgsl */ `
override srgb:bool;
override linearHDR:bool;
fn display(rgb:vec3f)->vec3f {
  let x = max(rgb * frame.radiance.a, vec3f(0));
  if(linearHDR){return min(x,vec3f(65504.0));}
  let mapped = saturate((x * (2.51*x+0.03))/(x * (2.43*x+0.59)+0.14));
  if(srgb) {return mapped;}
  return select(1.055*pow(mapped,vec3f(1.0/2.4))-0.055,12.92*mapped,mapped<=vec3f(0.0031308));
}

fn skyColor(direction:vec3f) -> vec3f {
  let height = sqrt(saturate(direction.y));
  let sky = mix(frame.horizon.rgb, frame.zenith.rgb, height);
  let cosine = saturate(dot(direction,normalize(frame.sun.xyz)));
  let disk = smoothstep(0.99977,0.99987,cosine);
  let halo = 0.1*pow(cosine,12.0)+0.3*pow(cosine,160.0);
  return sky + frame.radiance.rgb * (disk*4.0 + halo);
}

`
  );
}

export function skySource(custom = "return sky;", motion = false, provider?: string) {
  return (
    lighting(motion) +
    /* wgsl */ `
${provider ?? ""}
fn atmosphere(direction:vec3f,sky:vec3f)->vec3f {
  ${custom}
}
struct Sky {
  @builtin(position) position:vec4f,
  @location(0) clip:vec2f,
}
@vertex fn skyVertex(@builtin(vertex_index) id:u32)->Sky{
  let corner = vec2f(f32((id << 1u)&2u),f32(id&2u))*2.0-1.0;
  return Sky(vec4f(corner,0,1),corner);
}
@fragment fn skyFragment(s: Sky)->${output(motion)}{
  let rows=transpose(frame.camera);
  let axisX=rows[0].xyz-s.clip.x*rows[3].xyz;
  let axisY=rows[1].xyz-s.clip.y*rows[3].xyz;
  let d=normalize(cross(axisX,axisY));
  let forward=select(rows[3].xyz,-rows[2].xyz,dot(rows[3].xyz,rows[3].xyz)<0.000001);
  let dir=select(-d,d,dot(d,forward)>0.0);
  let color=vec4f(display(atmosphere(dir,${provider ? "skyRadiance" : "skyColor"}(dir))),1);
  return ${motion ? "TemporalOutput(color,displacement(s.position.xy,frame.previousCamera*vec4f(dir,0)))" : "color"};
}
`
  );
}

function vertexSource(motion: boolean, attributes: boolean, pull: string) {
  const input = pull ? "@builtin(vertex_index) j:u32" : "v:Vertex";
  const index = (slot: string) => (pull ? `pullInstance(${slot})` : `visible[${slot}]`);
  return /* wgsl */ `
${motion ? "@group(0) @binding(3) var<storage, read> previous:array<mat4x4f>;" : ""}
@group(0) @binding(2) var<storage, read> visible: array<u32>;

@group(2) @binding(0) var lightmap:texture_2d<f32>;
@group(2) @binding(1) var mapSampler:sampler;
@group(2) @binding(2) var albedoMap:texture_2d<f32>;

struct Vertex {
  @location(0) position: vec3f,
  @location(1) normal: vec3f,
  @location(2) uv: vec2f,
  @location(3) color: vec4f,
  ${attributes ? "@location(4) tangent:vec4f, @location(5) opacity:f32," : ""}
}
struct Fragment {
  @builtin(position) position: vec4f,
  @location(0) world: vec3f,
  @location(1) normal: vec3f,
  @location(2) uv: vec2f,
  @location(3) color: vec4f,
  @location(4) @interpolate(flat) material: vec4f,
  @location(8) @interpolate(flat) parameter: f32,
  ${attributes ? "@location(6) tangent:vec4f, @location(7) opacity:f32," : ""}
  ${motion ? "@location(5) previousClip:vec4f," : ""}
}

fn unit(v:vec3f)->vec3f {
  return v*inverseSqrt(max(dot(v,v),1e-16));
}
fn normalWorld(model:mat4x4f,n:vec3f)->vec3f {
  let x=model[0].xyz;
  let y=model[1].xyz;
  let z=model[2].xyz;
  // Normalize the cofactor result to handle non-uniform scale and reflections.
  let adj=mat3x3f(cross(y,z),cross(z,x),cross(x,y));
  return unit(adj*n)*select(1.0,-1.0,dot(x,adj[0])<0.0);
}

${pull}
fn casterPosition(v:Vertex,i:u32)->vec4f{
  return shadowPosition(frame.light*instances[${index("i*2u+1u")}].model*vec4f(v.position,1.0));
}
@vertex fn caster(${input},@builtin(instance_index) i:u32)->@builtin(position) vec4f {
  ${pull ? "let v=pullVertex(i*2u+1u,j);" : ""}
  return casterPosition(v,i);
}

@vertex fn forward(${input},@builtin(instance_index) i:u32) -> Fragment {
  ${pull ? "let v=pullVertex(i*2u,j);" : ""}
  let index=${index("i*2u")};
  let instance=instances[index];
  let world=instance.model*vec4f(v.position,1);
  let color=vec4f(v.color.rgb*instance.tint.rgb,v.color.a);
  let material=vec4f(instance.material.xy,instance.tint.a,instance.material.z);
  ${mappedVertex(attributes)}
  return Fragment(relativeClip(frame.camera,observer(),instance.model,v.position),world.xyz,normalWorld(instance.model,v.normal),v.uv,color,material,instance.material.w
    ${attributes ? ",tangent,v.opacity" : ""}
    ${motion ? ",relativeClip(frame.previousCamera,frame.previousEye,previous[index],v.position)" : ""});
}

struct Surface {
  albedo: vec3f,
  normal: vec3f,
  roughness: f32,
  metallic: f32,
  emission: vec3f,
  occlusion: f32,
  opacity: f32,
  coat: f32,
  coatRoughness: f32,
}
`;
}

const brdf = /* wgsl */ `
const INV_PI=0.318309886;
fn fresnel(f0:vec3f,cosine:f32)->vec3f{
  let x=1.0-cosine;
  return f0+(1.0-f0)*(x*x*x*x*x);
}
fn directLight(s:Surface,v:vec3f,f0:vec3f,nv:f32,l:vec3f,radiance:vec3f) -> vec3f {
  let h=unit(l+v);
  let nl=saturate(dot(s.normal,l));
  let nh=saturate(dot(s.normal,h));
  let a=s.roughness*s.roughness;
  let a2=a*a;
  let denom=nh*nh*(a2-1.0)+1.0;
  let distribution=INV_PI*a2/(denom*denom);
  let smithV=nl*sqrt(nv*nv*(1.0-a2)+a2);
  let smithL=nv*sqrt(nl*nl*(1.0-a2)+a2);
  let visibility=0.5/max(smithV+smithL,0.00001);
  let F=fresnel(f0,saturate(dot(v,h)));
  let diffuse=(1.0-F)*(1.0-s.metallic)*s.albedo*INV_PI;
  return (diffuse+F*distribution*visibility)*radiance*nl;
}
`;
const ambient = /* wgsl */ `
fn bounce(f:Fragment,s:Surface,v:vec3f,f0:vec3f,nv:f32,baked:vec3f)->vec3f {
  let hemisphere=mix(0.48,1.0,s.normal.y*0.5+0.5);
  let diffuse=(frame.ambient.rgb*hemisphere+baked*INV_PI)*s.albedo*(1.0-s.metallic);
  let reflected=reflect(-v,s.normal);
  let sky=mix(frame.horizon.rgb,frame.zenith.rgb,sqrt(saturate(reflected.y)));
  let radiance=mix(frame.ambient.rgb*0.5,sky,smoothstep(-0.25,0.16,reflected.y));
  let smoothness=1.0-s.roughness;
  let edge=max(vec3f(smoothness*smoothness),f0);
  let factor=f0+(edge-f0)*pow(1.0-nv,5.);
  let specular=mix(radiance,frame.ambient.rgb,s.roughness)*factor;
  return (diffuse+specular)*s.occlusion;
}
`;

const standardShadow = /* wgsl */ `
@group(1) @binding(0) var shadowMap:texture_depth_2d;
@group(1) @binding(1) var shadowSampler:sampler_comparison;

fn shadowPosition(position:vec4f)->vec4f{return position;}

fn filterShadow(uv:vec2f,depth:f32)->f32 {
  let texel=1.0/vec2f(textureDimensions(shadowMap));
  var light=0.0;
  for(var y=-1; y<=1; y++) {
    for(var x=-1; x<=1; x++) {
      let offset=texel*vec2f(f32(x),f32(y));
      light+=textureSampleCompareLevel(shadowMap,shadowSampler,uv+offset,depth);
    }
  }
  return light/9.0;
}
`;

function extraOutputs(motion: boolean) {
  return /* wgsl */ `
struct SurfaceOutput {
  @location(0) color:vec4f,
  ${motion ? "@location(1) motion:vec2f," : ""}
  @location(${motion ? 2 : 1}) indirect:vec4f,
  @location(${motion ? 3 : 2}) normalRoughness:vec4f,
}
fn packedNormal(n:vec3f)->vec2f{
  let q=n.xy/max(1e-8,dot(abs(n),vec3f(1.)));
  let folded=(1.-abs(q.yx))*select(vec2f(-1.),vec2f(1.),q>=vec2f(0.));
  return select(q,folded,n.z<0.)*.5+.5;
}
`;
}

function result(motion: boolean, extra: boolean) {
  const velocity = "displacement(f.position.xy,f.previousClip)";
  if (!extra) return motion ? `TemporalOutput(color,${velocity})` : "color";
  return `SurfaceOutput(color, ${motion ? `${velocity},` : ""}
    vec4f(display(indirect*transmittance),saturate(dot(f0,vec3f(.2126,.7152,.0722)))),
    vec4f(packedNormal(s.normal),s.roughness,1.))`;
}

function shadeSource(
  local: string,
  motion: boolean,
  extra: boolean,
  irradiance: string,
  receiverNormal = false,
  sunFilter = "",
) {
  return /* wgsl */ `
${irradiance}
${sunFilter}
override translucent:bool=false;
fn shadow(world:vec3f,n:vec3f)->f32 {
  if(frame.sun.w==0.0){return 1.0;}
  let pos=frame.light * vec4f(world,1.0);
  let uv=pos.xy*vec2f(0.5,-0.5)+0.5;
  let edge=max(max(abs(pos.x),abs(pos.y)),abs(2.0*pos.z-1.0));
  if(edge>=1.0){return 1.0;}
  let slope=1.0-saturate(dot(n,normalize(frame.sun.xyz)));
  let depth=pos.z+frame.ambient.w*(1.0+3.0*slope);
  return mix(filterShadow(uv,depth${receiverNormal ? ",n" : ""}),1.0,smoothstep(0.92,1.0,edge));
}
${extra ? extraOutputs(motion) : ""}
@fragment fn shade(f:Fragment) -> ${extra ? "SurfaceOutput" : output(motion)} {
  var s=material(f);
  s.roughness=clamp(s.roughness,0.065,1.0);
  s.metallic=saturate(s.metallic);
  let toCamera=frame.eye.xyz-f.world;
  let v=unit(toCamera);
  let nv=clamp(dot(v,s.normal),0.001,1.0);
  let f0=mix(vec3f(0.04),s.albedo,s.metallic);
  ${
    irradiance
      ? `let atlas=textureSample(lightmap,mapSampler,f.uv);
  var baked=atlas.rgb;
  if(atlas.a<1. && s.metallic<1.){
    baked+=(1.-saturate(atlas.a))*worldIrradiance(f.world,s.normal);
  }`
      : "let baked=textureSample(lightmap,mapSampler,f.uv).rgb;"
  }
  if(dot(vec4f(f.world,1.0),frame.clipPlane)<0.0){discard;}
  let visibility=shadow(f.world,${receiverNormal ? "unit(f.normal)" : "s.normal"})${sunFilter ? "*saturate(sunTransmission(f.world))" : ""};
  let l=normalize(frame.sun.xyz);
  let sun=directLight(s,v,f0,nv,l,frame.radiance.rgb);
  var indirect=bounce(f,s,v,f0,nv,baked*frame.zenith.w);
  var light=sun*visibility+indirect+s.emission${local ? "+localLights(f,s,v,f0,nv)" : ""};
  if(s.coat>0.){
    var layer=s;
    layer.metallic=1.;
    layer.roughness=clamp(s.coatRoughness,.065,1.);
    let weight=saturate(s.coat)*fresnel(vec3f(.04),nv).x;
    // Fresnel is already in the layer weight. Evaluate a unit reflector here.
    let secondary=bounce(f,layer,v,vec3f(1.),nv,vec3f(0.));
    let highlight=directLight(layer,v,vec3f(1.),nv,l,frame.radiance.rgb)*visibility;
    let surfaceLight=highlight+secondary${local ? "+localLights(f,layer,v,vec3f(1.),nv)" : ""};
    light=mix(light,surfaceLight,weight);
    indirect=mix(indirect,secondary,weight);
  }
  let density=length(toCamera)*frame.fog.a;
  let transmittance=exp(-density*density);
  let fogged=mix(light,frame.fog.rgb,1.0-transmittance);
  let color=vec4f(display(fogged),select(1.,saturate(s.opacity),translucent));
  return ${result(motion, extra)};
}
`;
}

export function meshSource(
  custom: string,
  shadow?: ShadowMap,
  local = "",
  motion = false,
  variant: Variant = "plain",
  indirect = ambient,
  extra = false,
  pull = "",
  irradiance = "",
  sunFilter = "",
) {
  const attributes = variant === "attributes";
  return (
    lighting(motion) +
    (shadow?.wgsl ?? standardShadow) +
    vertexSource(motion, attributes, pull) +
    (variant === "plain" ? "" : mappedSurface(attributes, !!pull)) +
    surfaces(custom, variant) +
    brdf +
    indirect +
    local +
    shadeSource(local, motion, extra, irradiance, shadow?.receiverNormal, sunFilter)
  );
}
