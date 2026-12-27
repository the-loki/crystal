export const medium = /* wgsl */ `
struct Weather {
  sun: vec4f,
  moon: vec4f,
  air: vec4f,
  tint: vec4f,
  ground: vec4f,
  beam: vec4f,
  lunar: vec4f,
  ambient: vec4f,
  layer: vec4f,
  origin: vec4f,
  cloudLight: vec4f,
  key: vec4f,
  profile: vec4f,
  solar: vec4f,
  optics: vec4f,
  twilight: vec4f,
  emitter: vec4f,
  emission: vec4f,
}
const skyPi=3.141592654;
const earth=6360.;
const moonColor=vec3f(.45,.67,1.);

fn tangent(h:f32)->f32 {
  return -sqrt(h*(2.*earth+h))/(earth+h);
}

// Reserve the lower quarter of the LUT for rays hitting the ground. Pack
// samples quadratically on either side of the tangent to resolve the limb.
fn elevation(v:f32,h:f32)->f32 {
  let edge=tangent(h);
  let t=.75-v;
  return edge+t*t*select(-(1.+edge)*16.,(1.-edge)/.5625,t>=0.);
}

fn atmosphereV(y:f32,h:f32)->f32 {
  let edge=tangent(h);
  if(y>=edge){return .75-.75*sqrt((y-edge)/(1.-edge));}
  return .75+.25*sqrt((edge-y)/(1.+edge));
}

fn angularDirection(u:f32,y:f32)->vec3f {
  let angle=(u-.5)*(2.*skyPi);
  let horizontal=sqrt(max(0.,1.-y*y));
  return vec3f(cos(angle)*horizontal,y,sin(angle)*horizontal);
}

fn cloudPhase(mu:f32,g:f32)->f32 {
  let base=max(.001,1.+g*g-2.*g*mu);
  return (1.-g*g)/(base*sqrt(base));
}

fn skyUV(dir:vec3f)->vec2f {
  let angle=atan2(dir.z,select(dir.x,1.,dot(dir.xz,dir.xz)<1e-12));
  return vec2f(.5+angle/(2.*skyPi),.5-asin(clamp(dir.y,-1.,1.))/skyPi);
}
`;

export const opticalCoefficients = /* wgsl */ `
const rayleigh=vec3f(.005802,.013558,.0331);
const dust=vec3f(.947,1.,1.066);
const dustScatter=dust*vec3f(.98,.956,.932);
`;
