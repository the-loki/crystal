const screen = /* wgsl */ `
struct Camera {
  clipToWorld:mat4x4f,
  size:vec2f,
  scale:f32,
  reach:f32,
  radius:f32,
  bias:f32,
  intensity:f32,
  slices:f32,
  steps:f32,
  skyDepth:f32,
}
@group(0) @binding(0) var<uniform> frame:Camera;
@group(0) @binding(1) var depth:texture_depth_2d;
@group(0) @binding(2) var surface:texture_2d<f32>;

@vertex fn triangle(@builtin(vertex_index) i:u32)->@builtin(position) vec4f {
  let p=vec2f(f32((i<<1u)&2u),f32(i&2u));
  return vec4f(p*2.-1.,0.,1.);
}
fn world(p:vec2i)->vec4f {
  let d=textureLoad(depth,p,0);
  if(d==frame.skyDepth){return vec4f(0.);}
  let uv=(vec2f(p)+.5)/frame.size;
  let h=frame.clipToWorld*vec4f(uv*vec2f(2.,-2.)+vec2f(-1.,1.),d,1.);
  let w=1./max(1e-10,h.w);
  return vec4f(h.xyz*w,w);
}
fn normal(encoded:vec2f)->vec3f{
  let p=encoded*2.-1.;
  let z=1.-abs(p.x)-abs(p.y);
  return normalize(vec3f(p+select(vec2f(-1.),vec2f(1.),p<vec2f(0.))*max(-z,0.),z));
}
fn dx(p:vec4f)->vec3f{
  let x=frame.clipToWorld[0];
  return (x.xyz-p.xyz*x.w)*(2.*p.w/frame.size.x);
}
fn dy(p:vec4f)->vec3f{
  let y=frame.clipToWorld[1];
  return (y.xyz-p.xyz*y.w)*(-2.*p.w/frame.size.y);
}
`;

export const horizons =
  screen +
  /* wgsl */ `
const pi=3.14159265;
struct Receiver {
  pixel:vec2i,
  p:vec3f,
  eye:vec3f,
  n:vec3f,
}

// Integral of (nView*cos(theta)+nSide*sin(theta))*sin(theta) up to the horizon.
fn arc(nView:f32,nSide:f32,cosine:f32)->f32{
  let c=clamp(cosine,-1.,1.);
  let s=sqrt(max(0.,1.-c*c));
  return .5*max(0.,nView*s*s+nSide*(acos(c)-s*c));
}
fn side(r:Receiver,axis:vec3f,dir:vec2f,limit:f32,jitter:f32)->vec2f{
  let along=dot(r.n,axis);
  let facing=max(.001,dot(r.n,r.eye));
  let tangent=-along*inverseSqrt(along*along+facing*facing);
  var horizon=tangent;
  for(var i=0u;i<u32(frame.steps);i++){
    let fraction=(f32(i)+jitter)/frame.steps;
    let offset=1.+(limit-1.)*fraction*fraction;
    let q=r.pixel+vec2i(round(dir*offset));
    if(any(q<vec2i(0))||any(q>=vec2i(frame.size))){break;}
    let sample=world(q);
    if(sample.w==0.){continue;}
    let delta=sample.xyz-r.p;
    let squared=dot(delta,delta);
    if(squared<1e-14||squared>=frame.radius*frame.radius){continue;}
    let distance=sqrt(squared);
    let elevation=dot(r.n,delta)/distance;
    let mask=smoothstep(frame.bias,frame.bias+.08,elevation);
    let falloff=1.-smoothstep(.25,1.,distance/frame.radius);
    let cosine=dot(r.eye,delta)/distance;
    horizon=max(horizon,mix(tangent,cosine,mask*falloff));
  }
  return vec2f(arc(facing,along,horizon),arc(facing,along,tangent));
}

@fragment fn estimate(@builtin(position) coord:vec4f)->@location(0) f32{
  let p=vec2i(floor(coord.xy)*frame.scale);
  let encoded=textureLoad(surface,p,0);
  if(encoded.a==0.){return 1.;}
  let location=world(p);
  if(location.w==0.){return 1.;}
  let z=frame.clipToWorld[2];
  let eye=normalize(z.w*location.xyz-z.xyz)*select(-1.,1.,frame.skyDepth>0.);
  let r=Receiver(p,location.xyz,eye,normal(encoded.xy));
  if(dot(r.n,eye)<0.){return 1.;}
  let right=dx(location);
  let down=dy(location);
  let index=floor(coord.xy);
  let spin=fract(52.982*fract(dot(index,vec2f(.06711,.00584))));
  let phase=fract(dot(index,vec2f(.75487767,.56984029)));
  var light=vec2f(0.);
  for(var i=0u;i<u32(frame.slices);i++){
    let a=(f32(i)+spin)*pi/frame.slices;
    let dir=vec2f(cos(a),sin(a));
    let step=right*dir.x+down*dir.y;
    let axis=normalize(step-eye*dot(step,eye));
    let limit=clamp(frame.radius/max(length(step),1e-8),1.,frame.reach);
    let jitter=.1+.8*fract(phase+.618*f32(i));
    light+=side(r,axis,dir,limit,jitter);
    light+=side(r,-axis,-dir,limit,1.-jitter);
  }
  return saturate(light.x/max(light.y,.0001));
}
`;

export const composite =
  screen +
  /* wgsl */ `
@group(0) @binding(3) var indirect:texture_2d<f32>;
@group(0) @binding(4) var visibility:texture_2d<f32>;

fn filtered(pixel:vec2i,n:vec3f)->f32{
  let center=world(pixel);
  if(center.w==0.){return 1.;}
  let step=frame.scale*max(length(dx(center)),length(dy(center)));
  let base=pixel/i32(frame.scale);
  var result=vec2f(0.);
  let end=vec2i(1)+pixel-base*i32(frame.scale);
  for(var y=-1;y<=end.y;y++){
    for(var x=-1;x<=end.x;x++){
      let tap=base+vec2i(x,y);
      let pos=tap*i32(frame.scale);
      if(any(pos<vec2i(0))||any(pos>=vec2i(frame.size))){continue;}
      let packed=textureLoad(surface,pos,0);
      let angle=smoothstep(.72,.997,dot(n,normal(packed.xy)));
      if(angle*packed.a==0.){continue;}
      let sample=world(pos);
      if(sample.w==0.){continue;}
      let diff=sample.xyz-center.xyz;
      let depthWeight=1.-smoothstep(.12,.95,abs(dot(n,diff))/max(step,1e-7));
      let delta=vec2f(pos-pixel)/frame.scale;
      let weight=angle*depthWeight*exp2(-.94*dot(delta,delta));
      result+=vec2f(textureLoad(visibility,tap,0).r,1.)*weight;
    }
  }
  return select(1.,result.x/max(result.y,.00001),result.y>.00001);
}
@fragment fn shade(@builtin(position) coord:vec4f)->@location(0) vec4f{
  let pixel=vec2i(coord.xy);
  let packed=textureLoad(surface,pixel,0);
  if(packed.a==0.){return vec4f(0.);}
  let amount=saturate((1.-filtered(pixel,normal(packed.xy)))*frame.intensity);
  return vec4f(amount*textureLoad(indirect,pixel,0).rgb,0.);
}
`;
