export const corona = /* wgsl */ `
fn corona(d:vec3f,a:Weather,disk:f32,moon:f32,halfPixel:f32)->vec3f{
  let radius=a.beam.w;
  let radial=length(d-a.sun.xyz)/radius;
  let totality=smoothstep(.91,.998,a.solar.w);
  let limb=.42+.58*sqrt(max(0.,1.-radial*radial));
  let face=18.*a.solar.rgb*disk*limb;
  let halo=.46*exp(-radial*radius/.017)*a.beam.rgb;
  let pole=select(vec3f(0,1,0),vec3f(0,0,1),abs(a.sun.y)>.95);
  let east=normalize(cross(pole,a.sun.xyz));
  let axis=vec2f(dot(d,east),dot(d,cross(a.sun.xyz,east)));
  let u=axis/max(length(axis),.000001);
  let width=halfPixel/radius;
  let outer=max(0.,radial-1.);
  // Angular filaments keep their position as the eye moves. Filter detail
  // smaller than the projected solar footprint.
  let arcs=lunarNoise(u*4.7+7.1);
  let rays=(lunarNoise(u*16.8+3.2)-.5)*(1.-smoothstep(.014,.067,width));
  let stream=.47+.76*arcs+.5*rays;
  let falloff=1.15+1.85*(1.-arcs)+.72*abs(u.y);
  let veil=.56*stream*exp(-falloff*outer)/(1.+outer);
  let rim=2.2*exp(-12.*outer);
  let edge=vec3f(1.4,.13,.18)*exp(-abs(length(d-a.moon.xyz)-a.lunar.w)/max(halfPixel,.013*radius));
  let glow=vec3f(.87,.93,1.)*(rim+veil)+edge;
  let visibility=smoothstep(.001,.32,max(a.solar.x,a.solar.z));
  let blocked=moon*smoothstep(.22,.87,a.solar.w)*(1.-smoothstep(.82,1.47,radial));
  return halo*(1.-blocked)+(face+totality*visibility*glow)*(1.-moon);
}
`;
