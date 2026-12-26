const common = /*wgsl*/ `
struct Options {
  size:vec4f,      // display pixels, then velocity pixels
  ratio:vec4f,     // display to velocity, then velocity to display
  exposure:vec4f,  // jitter, shutter scale, max radius
  kernel:vec4f,    // work step, pair limit, mask present, inverted depth
}
@group(0) @binding(0) var<uniform> opt:Options;
@group(0) @binding(1) var depth:texture_depth_2d;
fn pixel(q:vec2f)->vec2i{
  return clamp(vec2i(floor(q*opt.ratio.xy+opt.exposure.xy)),vec2i(0),vec2i(opt.size.zw)-1);
}
fn center(p:vec2i)->vec2f{
  return min((vec2f(p)+.5)*opt.kernel.x,opt.size.xy-.5);
}
fn proximity(p:vec2i)->f32{
  let d=textureLoad(depth,p,0);
  if(opt.kernel.w>0.){return d;}
  return 1.-d;
}
fn depthFloor()->f32{
  return select(.00001,1e-30,opt.kernel.w>0.);
}
fn separation(a:f32,b:f32)->f32{
  return abs(a-b)/max(max(a,b),depthFloor());
}
`;
const vectors =
  common +
  /*wgsl*/ `
@group(0) @binding(2) var velocity:texture_2d<f32>;
fn radius(p:vec2i)->vec2f{
  let v=textureLoad(velocity,p,0).xy*opt.ratio.zw*opt.exposure.z;
  return v*min(1.,opt.exposure.w/max(.001,length(v)));
}
`;

// Only moving foreground needs to spread over a stationary background.
// A 16 x 16 reduction finds candidates without stepping along every stationary pixel.
export const tiles =
  vectors +
  /*wgsl*/ `
@group(0) @binding(3) var output:texture_storage_2d<rgba16float,write>;
var<workgroup> largest:atomic<u32>;
@compute @workgroup_size(8,8) fn reduce(
 @builtin(workgroup_id) group:vec3u,@builtin(local_invocation_id) id:vec3u){
  let corner=group.xy*16u;
  var choice=0u;
  for(var i=0u;i<4u;i++){
    let offset=id.xy*2u+vec2u(i%2u,i/2u);
    let p=corner+offset;
    if(any(p>=vec2u(opt.size.zw))){continue;}
    let size=length(radius(vec2i(p)));
    let encoded=(u32(size*1024.)<<8u)|(offset.y<<4u)|offset.x;
    choice=max(choice,encoded);
  }
  atomicMax(&largest,choice);
  workgroupBarrier();
  if(any(id.xy!=vec2u(0))){return;}
  let n=atomicLoad(&largest);
  let p=vec2i(corner+vec2u(n&15u,(n>>4u)&15u));
  let v=radius(p);
  // The fourth root keeps distant reverse-Z candidates representable in the tile hint.
  textureStore(output,group.xy,vec4f(v,length(v),sqrt(sqrt(proximity(p)))));
}
`;

const gatherStart =
  vectors +
  /*wgsl*/ `
@group(0) @binding(3) var tiles:texture_2d<f32>;
@group(0) @binding(4) var image:texture_2d<f32>;
@group(0) @binding(5) var mask:texture_2d<f32>;
@group(0) @binding(6) var result:texture_storage_2d<rgba16float,write>;
@group(0) @binding(7) var linear:sampler;
@group(0) @binding(8) var point:sampler;
var<workgroup> dominant:vec4f;

fn neighbors(at:vec2i)->vec4f{
  let tile=pixel(center(at))/16;
  let last=vec2i(textureDimensions(tiles))-1;
  var best=vec4f(0.);
  for(var y=-1;y<=1;y++){
    for(var x=-1;x<=1;x++){
      let v=textureLoad(tiles,clamp(tile+vec2i(x,y),vec2i(0),last),0);
      let closer=v.w>best.w;
      if(v.z>best.z+.01||(closer && v.z+.01>=best.z)){best=v;}
    }
  }
  let sq=best.w*best.w;
  return vec4f(best.xyz,sq*sq);
}

fn open(p:vec2i)->f32{
  if(opt.kernel.z>0.){return 1.-textureLoad(mask,p,0).r;}
  return 1.;
}

fn radiance(q:vec2f,t:f32)->vec3f{
  // Bilinear RGB is safe only where its footprint stays on the sampled surface.
  let uv=(q*opt.ratio.xy+opt.exposure.xy)/opt.size.zw;
  var near=textureGather(depth,point,uv);
  if(opt.kernel.w==0.){near=1.-near;}
  if(any(abs(near-t)>vec4f(max(depthFloor()*.2,t*.08)))){
    return textureLoad(image,vec2i(q),0).rgb;
  }
  return textureSampleLevel(image,linear,q/opt.size.xy,0.).rgb;
}

fn filterTap(q:vec2f,local:vec2f,axis:vec2f,d:f32,z:f32,spill:bool)->vec4f{
  if(any(q<vec2f(0.))||any(q>=opt.size.xy)){return vec4f(0.);}
  let p=pixel(q);
  let t=proximity(p);
  let weight=open(p);
  var amount=0.;
  if(spill){
    if(t<=z){return vec4f(0.);}
    let v=radius(p);
    let projection=abs(dot(v,axis));
    let crossTrack=abs(dot(v,vec2f(-axis.y,axis.x)));
    let onPath=1.-smoothstep(.4,1.6,crossTrack*abs(d)/max(projection,.01));
    let reachable=smoothstep(-.65,.65,projection-abs(d));
    amount=onPath*reachable*smoothstep(.02,.16,separation(t,z));
  }else{
    let v=radius(p);
    let own=length(local);
    let speed=length(v);
    let agreement=1.-smoothstep(.4,1.,length(v-local)/max(1.,own));
    // At a depth break, only a nearer moving surface can cover the farther side.
    let signedSpeed=dot(v,axis);
    let reach=smoothstep(-.55,.55,signedSpeed-abs(d))*smoothstep(.7,2.,signedSpeed);
    let aligned=smoothstep(.35,.9,signedSpeed/max(.01,speed));
    let exposed=smoothstep(1.,2.8,own)*mix(1.,aligned,smoothstep(.35,2.,speed));
    let edge=select(exposed,reach*aligned,t>z);
    amount=mix(agreement,edge,smoothstep(.05,.25,separation(t,z)));
  }
  let color=radiance(q,t);
  return vec4f(color,1.)*(amount*weight);
}
`;

export const gather =
  gatherStart +
  /*wgsl*/ `
fn convolve(at:vec2i)->vec4f{
  let q=center(at);
  let p=pixel(q);
  let z=proximity(p);
  let v=radius(p);
  let own=length(v);
  let spill=own<.55;
  if(spill && (dominant.z<1. || dominant.w<=z)){return vec4f(0.);}
  let r=select(own,dominant.z,spill);
  let dir=select(v,dominant.xy,spill)/r;
  let pairs=min(i32(opt.kernel.y),i32(ceil(r)));
  let step=r/(f32(pairs)+.5);
  // A fixed phase breaks up banding without introducing frame-to-frame shimmer.
  let phase=fract(52.982*fract(dot(q,vec2f(.06711056,.00583715))))-.5;
  var sum=vec4f(0.);
  if(!spill){sum=vec4f(radiance(q,z),1.);}
  for(var i=1;i<=pairs;i++){
    let d=step*(f32(i)+phase*.78);
    let weight=1.-.33*pow(d/r,2.);
    sum+=filterTap(q+dir*d,v,dir,d,z,spill)*weight;
    sum+=filterTap(q-dir*d,v,dir,-d,z,spill)*weight;
  }
  if(sum.a<.001){return vec4f(0.);}
  let opacity=select(smoothstep(.55,2.,r),min(.78,sum.a/(f32(pairs)*2.+1.)),spill);
  let a=opacity*open(p);
  return vec4f(sum.rgb*(a/sum.a),a);
}

@compute @workgroup_size(8,8) fn gather(
 @builtin(global_invocation_id) id:vec3u,@builtin(local_invocation_index) lane:u32){
  let p=vec2i(id.xy);
  if(lane==0u){dominant=neighbors(p+4);}
  workgroupBarrier();
  if(any(id.xy>=textureDimensions(result))){return;}
  var value=vec4f(0.);
  if(dominant.z>=.54){value=convolve(p);}
  textureStore(result,id.xy,value);
}
`;

export const composite =
  common +
  /*wgsl*/ `
@group(0) @binding(2) var layer:texture_2d<f32>;
@group(0) @binding(3) var mask:texture_2d<f32>;
@vertex fn tri(@builtin(vertex_index) i:u32)->@builtin(position) vec4f{
  return vec4f(vec2f(f32((i<<1)&2),f32(i&2))*2.-1.,0.,1.);
}
fn upsample(q:vec2f)->vec4f{
  let pos=q*.5-.5;
  let p=pixel(q);
  let z=proximity(p);
  let base=vec2i(floor(pos));
  let limit=vec2i(textureDimensions(layer))-1;
  var sum=vec4f(0.);
  var total=0.;
  for(var i=0;i<4;i++){
    let tap=base+vec2i(i%2,i/2);
    let a=clamp(tap,vec2i(0),limit);
    let near=proximity(pixel(center(a)));
    let bilinear=1.-abs(pos-vec2f(tap));
    let k=bilinear.x*bilinear.y*(1.-smoothstep(.03,.18,separation(z,near)));
    total+=k;
    sum+=textureLoad(layer,a,0)*k;
  }
  if(opt.kernel.z>0.){sum*=1.-textureLoad(mask,p,0).r;}
  return sum/max(total,.36);
}
@fragment fn blend(@builtin(position) pos:vec4f)->@location(0) vec4f{
  if(opt.kernel.x<1.5){return textureLoad(layer,vec2i(pos.xy),0);}
  return upsample(pos.xy);
}
`;
