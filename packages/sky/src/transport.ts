export const opticalCoefficients = /* wgsl */ `
const rayleigh=vec3f(.005802,.013558,.0331);
const dust=vec3f(.947,1.,1.066);
const dustScatter=dust*vec3f(.98,.956,.932);
`;

export function transport(dust: boolean, table = false) {
  return /* wgsl */ `
alias Path = ${dust ? "vec4f" : "vec3f"};
@group(0) @binding(0) var<uniform> weather:Weather;
${opticalCoefficients}

fn profile(h:f32)->Path {
  let k=weather.air.xyz;
  let air=k*vec3f(exp(-h/8.),exp(-h/1.2),max(0.,1.-abs(h-25.)/15.));
  ${dust ? "return vec4f(air,weather.optics.y*exp(-h/weather.optics.z)/weather.optics.z);" : "return air;"}
}

fn opticalDepth(path:Path)->vec3f {
  return rayleigh*path.x+.00444*path.y+vec3f(.00065,.001881,.000085)*path.z${dust ? "+dust*path.w" : ""};
}

fn scatteringDepth(path:Path)->vec3f{
  return rayleigh*path.x+.003996*path.y${dust ? "+dustScatter*path.w" : ""};
}

// Using height differences avoids subtracting large squared radii at grazing incidence.
fn heightAt(h:f32,b:f32,d:f32)->f32 {
  let delta=h*(2.*earth+h)+d*(2.*b+d);
  return max(0.,delta/(sqrt(earth*earth+delta)+earth));
}

fn atmosphereEnd(h:f32,b:f32)->f32{
  return sqrt(b*b+(100.-h)*(2.*earth+h+100.))-b;
}

fn groundEnd(h:f32,b:f32)->f32{
  let delta=h*(2.*earth+h);
  return delta/max(.000001,-b+sqrt(max(0.,b*b-delta)));
}

// Concentrate segments near the densest layer of each ray. Cubic spacing
// works for a 250 m column even when sampling a 100 km vertical path.
fn stratify(u:f32,closest:f32)->vec2f{
  let delta=u-closest;
  let slope=delta/select(1.-closest,closest,delta<0.);
  let weight=slope*slope;
  let cubic=vec2f(closest+delta*weight,3.*weight);
  // The unit-light table is independent of the output intensity. The view
  // path transitions continuously when fading from a clear single-scatter sky.
  if(${table}){return cubic;}
  let blend=smoothstep(0.,.12,max(weather.optics.x,weather.optics.y*6.));
  return mix(vec2f(u*u,2.*u),cubic,blend);
}

fn incoming(h:f32,along:f32,radius:f32)->vec3f {
  let horizon= -sqrt(h*(2.*earth+h));
  var b=along;
  var visible=1.;
  if(b<horizon-radius){return vec3f(0);}
  if(radius>0.&&b<horizon+radius){
    let t=.5+.5*(b-horizon)/radius;
    visible=t*t*(3.-2.*t);
    b+=radius*(1.-t);
  }
  let distance=atmosphereEnd(h,b);
  var path=Path(0.);
  let closest=saturate(-b/max(.00001,distance));
  for(var i=0;i<10;i++){
    let at=(f32(i)+.5)/10.;
    ${
      dust
        ? "let w=stratify(at,closest); path+=profile(heightAt(h,b,distance*w.x))*(.1*w.y*distance);"
        : "path+=profile(heightAt(h,b,distance*at*at))*(.2*at*distance);"
    }
  }
  return visible*exp(-opticalDepth(path));
}
`;
}

export const diffuseTransport =
  transport(true, true) +
  /* wgsl */ `
@group(0) @binding(1) var diffuse:texture_storage_2d<rgba16float,write>;
var<workgroup> radianceSum:array<vec3f,32>;
var<workgroup> returnSum:array<vec3f,32>;

// One group per altitude and solar angle. Integrate a fixed spherical
// quadrature, estimating both incoming radiance and the fraction returned
// by a unit isotropic field. Ground bounce participates in both integrals.
@compute @workgroup_size(32)
fn build(@builtin(workgroup_id) id:vec3u,@builtin(local_invocation_index) i:u32){
  let uv=vec2f(id.xy)/vec2f(textureDimensions(diffuse)-1u);
  let h=100.*uv.y*uv.y;
  let s=uv.x*1.5-.5;
  let sun=s*(.25+.75*abs(s));
  let light=(earth+h)*sun;
  let y=(f32(i)+.5)/16.-1.;
  let mu=y*sun+sqrt((1.-y*y)*(1.-sun*sun))*cos(2.39996323*f32(i));
  let b=(earth+h)*y;
  let hit=y<tangent(h);
  let distance=select(atmosphereEnd(h,b),groundEnd(h,b),hit);
  var radiance=vec3f(0.);
  var fraction=vec3f(0.);
  let closest=saturate(-b/max(.00001,distance));
  var trans=vec3f(1.);
  for(var j=0;j<16;j++){
    let u=(f32(j)+.5)/16.;
    let w=stratify(u,closest);
    let t=distance*w.x;
    let height=heightAt(h,b,t);
    let step=profile(height)*(distance*w.y/16.);
    let tau=opticalDepth(step);
    let next=exp(-tau);
    let scatter=trans*(1.-next)*scatteringDepth(step)/max(tau,vec3f(1e-8));
    radiance+=scatter*incoming(height,light+t*mu,0.)/(4.*skyPi);
    fraction+=scatter;
    trans*=next;
  }
  if(hit){
    let groundLight=light+distance*mu;
    let bounce=trans*weather.ground.rgb;
    radiance+=bounce*incoming(0.,groundLight,0.)*max(0.,groundLight/earth)/skyPi;
    fraction+=bounce;
  }
  radianceSum[i]=radiance;
  returnSum[i]=fraction;
  for(var stride=16u;stride>0u;stride>>=1u){
    workgroupBarrier();
    if(i<stride){
      radianceSum[i]+=radianceSum[i+stride];
      returnSum[i]+=returnSum[i+stride];
    }
  }
  if(i==0u){
    let lightSum=radianceSum[0]/max(vec3f(32.)-returnSum[0],vec3f(.32));
    textureStore(diffuse,id.xy,vec4f(lightSum,1.));
  }
}
`;

export const diffuseLookup = /* wgsl */ `
@group(0) @binding(2) var diffuse:texture_2d<f32>;
@group(0) @binding(3) var bilinear:sampler;
fn irradiance(h:f32,along:f32)->vec3f{
  let mu=along/(earth+h);
  let s=sign(mu)*(sqrt(.0625+3.*abs(mu))-.25)/1.5;
  let uv=saturate(vec2f((s+.5)/1.5,sqrt(.01*h)));
  let size=vec2f(textureDimensions(diffuse));
  let coord=(uv*(size-1.)+.5)/size;
  return textureSampleLevel(diffuse,bilinear,coord,0.).rgb;
}
`;
