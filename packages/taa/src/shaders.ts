export const vertex = /* wgsl */ `
@vertex fn triangle(@builtin(vertex_index) i:u32)->@builtin(position) vec4f {
  return vec4f(vec2f(f32((i<<1u)&2u),f32(i&2u))*2.0-1.0,0,1);
}
`;

export const copy = /* wgsl */ `
@group(0) @binding(0) var source:texture_2d<f32>;
@fragment fn restore(@builtin(position) p:vec4f)->@location(0) vec4f {
  return vec4f(textureLoad(source,vec2i(p.xy),0).rgb,1);
}
`;

export const temporal = /* wgsl */ `
@group(0) @binding(0) var scene:texture_2d<f32>;
@group(0) @binding(1) var depth:texture_depth_2d;
@group(0) @binding(2) var velocity:texture_2d<f32>;
@group(0) @binding(3) var history:texture_2d<f32>;
@group(0) @binding(4) var historyDepth:texture_2d<f32>;
// controls.xy: exposure ratio, flags (bit 0: reversed depth, bit 1: reactive mask).
fn inverted()->bool {
  return (u32(controls.y)&1u)!=0u;
}

// Smaller is closer. Negating instead of subtracting from one keeps distant layers distinct.
fn order(z:f32)->f32 {
  return select(z,-z,inverted());
}

fn tolerance(z:f32)->f32 {
  return select(max(0.000002,0.02*(1.0-z)),0.02*z,inverted());
}

fn compatible(z:f32,previous:f32)->bool {
  return abs(z-previous)<=tolerance(z);
}

// History lives on an unjittered pixel grid. Reject each tap before interpolation.
fn lookup(at:vec2f,z:f32,limit:vec2i)->vec4f {
  if(any(at<vec2f(-0.5))||any(at>vec2f(limit)+0.5)){return vec4f(0);}
  let base=vec2i(floor(at));
  let f=fract(at);
  var value=vec4f(0);
  var weight=0.0;
  for(var y=0;y<2;y++){
    for(var x=0;x<2;x++){
      let q=base+vec2i(x,y);
      let w=select(1.0-f.x,f.x,x==1)*select(1.0-f.y,f.y,y==1);
      if(w>0 && all(q>=vec2i(0)) && all(q<=limit) && compatible(z,textureLoad(historyDepth,q,0).x)){
        value+=w*textureLoad(history,q,0);
        weight+=w;
      }
    }
  }
  if(weight<0.5){return vec4f(0);}
  return value/weight;
}

`;

export const resolve =
  temporal +
  /* wgsl */ `
@group(0) @binding(5) var<uniform> controls:vec2f;

struct Result {
  @location(0) color:vec4f,
  @location(1) depth:f32,
}

@fragment fn accumulate(@builtin(position) position:vec4f)->Result {
  let p=vec2i(position.xy);
  let limit=vec2i(textureDimensions(scene))-1;
  let current=textureLoad(scene,p,0).rgb;
  let center=textureLoad(depth,p,0);
  var nearest=p;
  var z=center;
  var lo=current;
  var hi=current;
  for(var y=-1;y<=1;y++){
    for(var x=-1;x<=1;x++){
      if(x==0 && y==0){continue;}
      let q=clamp(p+vec2i(x,y),vec2i(0),limit);
      let sample=textureLoad(scene,q,0).rgb;
      lo=min(lo,sample);
      hi=max(hi,sample);
      let d=textureLoad(depth,q,0);
      if(order(d)<order(z)){nearest=q; z=d;}
    }
  }
  let fresh=Result(vec4f(current,1),z);
  if(controls.x==0){return fresh;}
  let motion=textureLoad(velocity,p,0).xy;
  let speed=length(motion);
  // Adjacent moving layers can lie within the same depth tolerance.
  if(any(nearest!=p)){
    let neighbor=textureLoad(velocity,nearest,0).xy;
    if(length(neighbor-motion)>0.125){return fresh;}
  }
  let previous=lookup(vec2f(p)+motion,z,limit);
  if(previous.a<0.5){return fresh;}
  let clipped=clamp(previous.rgb*controls.x,lo,hi);
  let cap=mix(8.0,2.0,smoothstep(0.125,4.0,speed));
  let age=min(previous.a+1.0,cap);
  let result=mix(clipped,current,1.0/age);
  return Result(vec4f(result,age),z);
}
`;
