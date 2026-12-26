export const filter = /* wgsl */ `
const pi = 3.14159265359;
override samples: u32 = 128u;

@group(0) @binding(0) var dest:texture_storage_2d_array<rgba16float, write>;
@group(0) @binding(1) var linearSampler:sampler;
@group(0) @binding(2) var panorama:texture_2d<f32>;
@group(0) @binding(3) var source:texture_cube<f32>;
@group(0) @binding(4) var coefficients:texture_storage_2d<rgba16float, write>;

fn ray(id:vec3u, extent:vec2u)->vec3f {
  let c=(vec2f(id.xy)+0.5)*2.0/vec2f(extent)-1.0;
  switch(id.z){
    case 0: { return normalize(vec3f(1.,-c.y,-c.x)); }
    case 1: { return normalize(vec3f(-1.,-c.y,c.x)); }
    case 2: { return normalize(vec3f(c.x,1.,c.y)); }
    case 3: { return normalize(vec3f(c.x,-1.,-c.y)); }
    case 4: { return normalize(vec3f(c.x,-c.y,1.)); }
    default: { return normalize(vec3f(-c.x,-c.y,-1.)); }
  }
}
@compute @workgroup_size(8,8)
fn project(@builtin(global_invocation_id) id:vec3u){
  let d=ray(id,textureDimensions(dest));
  let uv=vec2f(.5+atan2(d.z,d.x)/ (2.*pi),.5-asin(clamp(d.y,-1.,1.))/pi);
  let rgb=textureSampleLevel(panorama,linearSampler,uv,0.).rgb;
  textureStore(dest,id.xy,id.z,vec4f(clamp(rgb,vec3f(0),vec3f(65504)),1.));
}

@compute @workgroup_size(8,8)
fn shrink(@builtin(global_invocation_id) id:vec3u){
  let extent=textureDimensions(dest);
  if(any(id.xy>=extent)){return;}
  let d=ray(id,extent);
  textureStore(dest,id.xy,id.z,textureSampleLevel(source,linearSampler,d,0.));
}

// Rotate a hemisphere sample to the surface normal without a pole singularity.
fn basis(n:vec3f)->mat3x3f{
  let side=select(-1.,1.,n.z>=0.);
  let k=-1./(side+n.z);
  let b=n.x*n.y*k;
  return mat3x3f(vec3f(1.+side*n.x*n.x*k,side*b,-side*n.x),vec3f(b,side+n.y*n.y*k,-n.y),n);
}

fn sequence(i:u32,count:u32)->vec2f {
  return vec2f((f32(i)+.5)/f32(count),f32(reverseBits(i))*2.32830643654e-10);
}
fn hemisphere(u:vec2f,a2:f32)->vec3f{
  let angle=u.x*2.*pi;
  let z=sqrt((1.-u.y)/(1.+(a2-1.)*u.y));
  let r=sqrt(saturate(1.-z*z));
  return vec3f(r*cos(angle),r*sin(angle),z);
}
fn footprint(pdf:f32,width:f32)->f32{
  let solidAngle=4.*pi/(6.*width*width);
  return max(0.,-.5*log2(max(1e-12,pdf*f32(samples)*solidAngle)));
}

@compute @workgroup_size(8,8)
fn diffuse(@builtin(global_invocation_id) id:vec3u){
  let rotation=basis(ray(id,textureDimensions(dest)));
  let size=f32(textureDimensions(source,0).x);
  var sum=vec3f(0.);
  for(var i=0u;i<samples;i++){
    let v=hemisphere(sequence(i,samples),1.);
    let level=footprint(v.z/pi,size);
    sum+=textureSampleLevel(source,linearSampler,rotation*v,level).rgb;
  }
  textureStore(dest,id.xy,id.z,vec4f(sum/f32(samples),1.));
}

@compute @workgroup_size(8,8)
fn specular(@builtin(global_invocation_id) id:vec3u){
  let extent=textureDimensions(dest);
  if(any(id.xy>=extent)){return;}
  let normal=ray(id,extent);
  let rotation=basis(normal);
  let size=f32(textureDimensions(source,0).x);
  let r=log2(size/f32(extent.x))/log2(size);
  let a2=r*r*r*r;
  var sum=vec3f(0.);
  var weight=0.;
  for(var i=0u;i<samples;i++){
    let h=hemisphere(sequence(i,samples),a2);
    let nl=2.*h.z*h.z-1.;
    if(nl<=0.){continue;}
    let d=rotation*vec3f(2.*h.xy*h.z,nl);
    let denom=(a2-1.)*h.z*h.z+1.;
    let pdf=a2/(4.*pi*denom*denom);
    let level=footprint(pdf,size);
    sum+=textureSampleLevel(source,linearSampler,d,level).rgb*nl;
    weight+=nl;
  }
  textureStore(dest,id.xy,id.z,vec4f(sum/max(weight,.0001),1.));
}

@compute @workgroup_size(8,8)
fn brdf(@builtin(global_invocation_id) id:vec3u){
  let uv=(vec2f(id.xy)+.5)/vec2f(textureDimensions(coefficients));
  let nv=uv.x;
  let v=vec3f(sqrt(1.-nv*nv),0,nv);
  let a2=uv.y*uv.y*uv.y*uv.y;
  let smithV=sqrt(nv*nv*(1.-a2)+a2);
  var ab=vec2f(0.);
  for(var i=0u;i<256u;i++){
    let h=hemisphere(sequence(i,256u),a2);
    let vh=saturate(dot(v,h));
    let nl=2.*vh*h.z-nv;
    if(nl<=0.){continue;}
    let smithL=sqrt(nl*nl*(1.-a2)+a2);
    let visibility=2.*nl*vh / max(1e-9,h.z*(nl*smithV+nv*smithL));
    let edge=pow(1.-vh,5.);
    ab+=vec2f(1.-edge,edge)*visibility;
  }
  textureStore(coefficients,id.xy,vec4f(ab/256.,0.,1.));
}
`;
