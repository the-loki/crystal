export const common = /* wgsl */ `
struct Parameters {
  world:mat4x4f, light:mat4x4f,
  eye:vec4f, sun:vec4f, power:vec4f, ambient:vec4f,
  limits:vec4f, layer:vec3f, nearDepth:f32, second:vec3f, skyDepth:f32, grid:vec4f,
}
@group(0) @binding(0) var<uniform> fog:Parameters;
struct Ray {origin:vec3f, direction:vec3f}

fn homogeneous(uv:vec2f,z:f32)->vec4f {
  return fog.world*vec4f(uv*vec2f(2.,-2.)+vec2f(-1.,1.),z,1.);
}
fn unproject(uv:vec2f,z:f32)->vec3f {
  let h=homogeneous(uv,z);
  return h.xyz/h.w;
}

fn rayAt(uv:vec2f)->Ray {
  if(abs(fog.world[2].w)>=1e-10){
    // Near and mid-plane positions may round to the same distant world coordinate.
    let far=homogeneous(uv,fog.skyDepth);
    return Ray(fog.eye.xyz,normalize(far.xyz-fog.eye.xyz*far.w));
  }
  let near=unproject(uv,fog.nearDepth);
  let dir=normalize(fog.world[2].xyz)*(fog.skyDepth-fog.nearDepth);
  let plane=near-dir*dot(near-fog.eye.xyz,dir);
  return Ray(plane,dir);
}

fn phase(cosine:f32)->f32 {
  let g=fog.power.w;
  let d=max(0.0001,1.+g*g-2.*g*clamp(cosine,-1.,1.));
  return 0.079577472*(1.-g*g)/(d*sqrt(d));
}
fn daylight(ray:Ray)->vec3f {
  return fog.power.rgb*phase(dot(normalize(fog.sun.xyz),ray.direction));
}

// Integrate the exponential from the denser endpoint. The horizontal limit is finite.
fn opticalDepth(layer:vec3f,low:f32,dy:f32,segment:f32)->f32 {
  if(layer.x==0.){return 0.;}
  let d=dy*layer.z;
  var mean=1.;
  if(d<0.01){mean=1.-d*0.5+d*d/6.;}
  else{mean=(1.-exp(-d))/d;}
  return layer.x*segment*mean*exp(clamp((layer.y-low)*layer.z,-80.,30.));
}
fn extinction(ray:Ray,t0:f32,t1:f32)->f32 {
  let a=ray.origin.y+ray.direction.y*t0;
  let b=ray.origin.y+ray.direction.y*t1;
  let low=min(a,b);
  let dy=abs(a-b);
  return opticalDepth(fog.layer,low,dy,t1-t0)+opticalDepth(fog.second,low,dy,t1-t0);
}
`;

const analytic = /* wgsl */ `
fn transfer(uv:vec2f,ray:Ray,end:f32)->vec4f {
  let trans=exp(-extinction(ray,fog.limits.x,end));
  return vec4f((fog.ambient.rgb+daylight(ray))*(1.-trans),trans);
}
`;

export function composite(samples: number, lookup = analytic) {
  return (
    common +
    lookup +
    /* wgsl */ `
@group(0) @binding(1) var sceneDepth:${samples === 1 ? "texture_depth_2d" : "texture_depth_multisampled_2d"};
@vertex fn fullscreen(@builtin(vertex_index) i:u32)->@builtin(position) vec4f {
  let p=vec2f(f32((i<<1u)&2u),f32(i&2u))*2.-1.;
  return vec4f(p,0,1);
}
fn sampleFog(uv:vec2f,ray:Ray,z:f32)->vec4f {
  let clear=vec4f(0,0,0,1);
  var end=fog.limits.y;
  if(z!=fog.skyDepth){
    end=min(dot(unproject(uv,z)-ray.origin,ray.direction),end);
  } else if(fog.ambient.w==0.) {return clear;}
  if(end<=fog.limits.x){return clear;}
  return transfer(uv,ray,end);
}
@fragment fn resolve(@builtin(position) pos:vec4f)->@location(0) vec4f {
  let uv=pos.xy/fog.limits.zw;
  let ray=rayAt(uv);
  let pixel=vec2i(pos.xy);
  let first=textureLoad(sceneDepth,pixel,0);
  var result=sampleFog(uv,ray,first);
  ${
    samples === 1
      ? ""
      : `
  let initial=result;
  for(var i=1;i<4;i++){
    let z=textureLoad(sceneDepth,pixel,i);
    if(z==first){result+=initial;}else{result+=sampleFog(uv,ray,z);}
  }
  result*=0.25;`
  }
  return vec4f(clamp(result.rgb*fog.eye.w,vec3f(0.),vec3f(65504.)),result.a);
}
`
  );
}
