export const flow = /* wgsl */ `
fn fogCorners(seed:vec4u)->vec4f {
  var h=seed;
  h=(h^(h>>vec4u(16)))*0x7feb352du;
  h=(h^(h>>vec4u(15)))*0x846ca68bu;
  return vec4f(h)*2.32830644e-10;
}

fn fogValue(p:vec3f)->f32 {
  let lo=vec3u(floor(p)-floor(p*(1./4096.))*4096.);
  let hi=(lo+1u)&vec3u(4095u);
  let xy=vec4u(lo.x,hi.x,lo.x,hi.x)*0x8da6b343u
        +vec4u(lo.y,lo.y,hi.y,hi.y)*0xd8163841u;
  let t=fract(p);
  let f=t*t*(3.-2.*t);
  let z=mix(fogCorners(xy+lo.z*0xcb1ab31fu),fogCorners(xy+hi.z*0xcb1ab31fu),f.z);
  let y=mix(z.xy,z.zw,f.y);
  return mix(y.x,y.y,f.x);
}

fn fogBand(p:vec3f,width:f32)->f32 {
  if(width>=1.){return 0.;}
  return (fogValue(p)-0.5)*(1.-smoothstep(0.24,1.,width));
}

fn fogDensity(p:vec3f,footprint:vec3f,freq:vec4f,origin:vec3f)->f32 {
  if(freq.w==0.){return 1.;}
  let span=footprint*freq.xyz;
  let width=max(max(span.x,span.y),span.z);
  if(width>=1.){return 1.;}
  let q=p*freq.xyz-origin;
  let n=0.68*fogBand(q,width)
       +0.23*fogBand(q*2.+vec3f(37.,3.,11.),width*2.)
       +0.09*fogBand(q*4.+vec3f(2.,19.,7.),width*4.);
  return mix(1.,2.*smoothstep(-0.29,0.29,n),freq.w);
}
`;
