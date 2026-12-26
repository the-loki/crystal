import { temporal } from "./shaders.ts";

export const reconstruct =
  temporal +
  /* wgsl */ `
@group(0) @binding(5) var<uniform> controls:vec4f;
@group(0) @binding(6) var reactive:texture_2d<f32>;

struct Result {
  @location(0) accumulated:vec4f,
  @location(1) depth:f32,
  @location(2) display:vec4f,
}

fn result(color:vec3f,age:f32,z:f32)->Result{
  return Result(vec4f(color,age),z,vec4f(color,1));
}

struct Neighborhood {
  spatial: vec3f,
  low: vec3f,
  high: vec3f,
  nearest: vec2i,
  z: f32,
  thin:vec2<bool>,
  diagonal:f32,
}

fn neighborhood(p:vec2i,at:vec2f,limit:vec2i)->Neighborhood{
  let center=textureLoad(depth,p,0);
  var z=center;
  var sides=vec2f(0.);
  var ends=vec2f(1.);
  var corners=vec2f(1.);
  var nearest=p;
  var lo=vec3f(65504.);
  var hi=vec3f(0.);
  var spatial=vec3f(0.);
  var sum=0.;
  for(var y=-1;y<=1;y++){
    for(var x=-1;x<=1;x++){
      let tap=p+vec2i(x,y);
      let q=clamp(tap,vec2i(0),limit);
      let sample=textureLoad(scene,q,0).rgb;
      lo=min(lo,sample);
      hi=max(hi,sample);
      let d=textureLoad(depth,q,0);
      if(d>z){nearest=q;z=d;}
      if(x!=0&&y==0){sides.x=max(sides.x,d);ends.x=min(ends.x,d);}
      if(x==0&&y!=0){sides.y=max(sides.y,d);ends.y=min(ends.y,d);}
      if(x*y==1){corners.x=min(corners.x,d);}
      if(x*y == -1){corners.y=min(corners.y,d);}
      let k=1.-smoothstep(vec2f(0.),vec2f(1.),abs(vec2f(tap)-at));
      spatial+=sample*k.x*k.y;
      sum+=k.x*k.y;
    }
  }
  let threshold=vec2f(center-tolerance(center));
  let thin=(sides<threshold)&(ends.yx>=threshold);
  // Require two opposite ends of just one diagonal. Reject checkerboards and solid edges.
  let along=corners>=threshold;
  let diagonal=select(0.,select(1.,-1.,along.x),all(sides<threshold)&&(along.x!=along.y));
  return Neighborhood(clamp(spatial/max(sum,.00001),lo,hi),lo,hi,nearest,z,thin,diagonal);
}

// For an isolated diagonal, approximate coverage along its normal in output pixels.
// Include the background side of the line in the estimate to keep it one pixel wide.
fn diagonalSample(n:Neighborhood,p:vec2i,delta:vec2f,pixel:vec2i)->Result{
  let offset=delta.x+delta.y*n.diagonal;
  let distance=abs(offset)*.70710678;
  // Both horizontal neighbors exist, or the clamped center would have failed the depth test.
  let q=p+vec2i(select(-1,1,offset>0.),0);
  let bg=textureLoad(scene,q,0).rgb;
  let fg=textureLoad(scene,p,0).rgb;
  let current=mix(fg,bg,smoothstep(.40,.60,distance));
  let old=textureLoad(historyDepth,pixel,0).x;
  let prior=textureLoad(history,pixel,0);
  let age=select(1.,min(8.,prior.a+1.),compatible(n.z,abs(old)));
  let color=mix(clamp(prior.rgb*controls.x,n.low,n.high),current,1./age);
  return result(color,age,-n.z);
}

@fragment fn reconstruct(@builtin(position) position:vec4f)->Result{
  let size=textureDimensions(scene);
  let output=textureDimensions(history);
  let scale=vec2f(output)/vec2f(size);
  let limit=vec2i(size)-1;
  // The projected scene is shifted by +jitter. History is unjittered.
  let at=position.xy/scale+controls.zw-.5;
  let p=clamp(vec2i(floor(at+.5)),vec2i(0),limit);
  let n=neighborhood(p,at,limit);
  let fresh=result(n.spatial,1.,n.z);
  if(controls.x==0.){return fresh;}
  let native=all(size==output);
  var motion=textureLoad(velocity,p,0).xy*scale;
  if(any(n.nearest!=p)){
    let other=textureLoad(velocity,n.nearest,0).xy*scale;
    let gap=length(motion-other);
    // A foreground edge can cover either neighbor under jitter. Follow its
    // motion only within one texel plus the quarter-pixel matching tolerance.
    if(native && gap<1.25 && length(other-round(other))<.25 && !compatible(n.z,textureLoad(depth,p,0))){
      motion=other;
    }else if(gap>.25){return fresh;}
  }
  var response=0.;
  if(controls.y>0.){response=textureLoad(reactive,p,0).x;}
  if(response>=1.){return fresh;}
  let delta=(at-vec2f(p))*scale;
  let distance=abs(delta);
  let stationary=length(motion)<.01&&response==0.;
  // A native pixel always receives a real sample, including background misses.
  let isolated=!native&&stationary&&all(n.nearest==p);
  if(isolated && n.diagonal!=0.){
    return diagonalSample(n,p,delta,vec2i(position.xy));
  }
  let thin=isolated && any(n.thin);
  let outside=n.thin&(distance>vec2f(.5));
  if(thin && !any(outside)){
    // Mark isolated, stationary foreground only when this texel sampled the output footprint.
    return result(textureLoad(scene,p,0).rgb,1.,-n.z);
  }
  var last=lookup(position.xy-.5+motion,n.z,vec2i(output)-1);
  // Jitter can move an adjacent foreground texel into the depth footprint.
  if(last.a<.5&&any(n.nearest!=p)){
    last=lookup(position.xy-.5+motion,textureLoad(depth,p,0),vec2i(output)-1);
  }
  if(stationary && (last.a<.5||thin)){
    let pixel=vec2i(position.xy);
    let z=textureLoad(historyDepth,pixel,0).x;
    // A third layer can enter the jittered neighborhood. Keep a stationary
    // sample between the center and the nearest surface, never behind the center.
    if(native && z>=textureLoad(depth,p,0) && z<=n.z+tolerance(n.z)){
      last=textureLoad(history,pixel,0);
    }
    // Consume a previous thin sample once. The positive depth cannot trigger another hold.
    if(!native && z<0. && n.z<=-z){
      let saved=textureLoad(history,pixel,0);
      let supported=min(saved.rgb*controls.x,vec3f(65504));
      return result(supported,saved.a,-z);
    }
    if(thin){
      let side=select(vec2i(-1),vec2i(1),at>vec2f(p));
      let q=clamp(p+select(vec2i(0),side,outside),vec2i(0),limit);
      return result(textureLoad(scene,q,0).rgb,1.,textureLoad(depth,q,0));
    }
  }
  if(last.a<.5){return fresh;}

  let prior=clamp(last.rgb*controls.x,n.low,n.high);
  let movement=smoothstep(.1,3.,length(motion));
  if(native){
    // Repeated bilinear reprojection blurs fractional translations most at
    // half a pixel. Reduce history there while preserving whole-pixel motion.
    let drift=length(motion-round(motion));
    let uncertainty=max(movement,smoothstep(.01,.5,drift));
    let current=mix(textureLoad(scene,p,0).rgb,n.spatial,max(response,.5*uncertainty));
    let age=1.+min(last.a,mix(7.,1.,uncertainty))*(1.-response);
    return result(mix(prior,current,1./age),age,n.z);
  }

  // Accumulate actual subpixel samples. The spatial estimate only fills holes.
  let kernel=1.-smoothstep(vec2f(.43),vec2f(.53),distance);
  let fallback=max(response,movement);
  let weight=mix(kernel.x*kernel.y,1.,fallback);
  let current=mix(textureLoad(scene,p,0).rgb,n.spatial,fallback);
  let confidence=min(max(0.,last.a-1.),mix(7.,1.,movement))*(1.-response);
  let total=confidence+weight;
  let value=mix(prior,current,weight/max(total,.0001));
  let color=select(prior,value,total>.01);
  return result(color,1.+min(total,7.),n.z);
}
`;
