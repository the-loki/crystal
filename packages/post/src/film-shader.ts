export const filmShader = /* wgsl */ `
struct FilmSettings {
  curve: vec4f,
  white: vec4f,
  shadows: vec4f,
  highlights: vec4f,
}

fn grain(position:vec2u)->f32 {
  var bits=position.x*2654435769u+position.y*2246822519u;
  bits=(bits^(bits>>16u))*3266489917u;
  bits=(bits^(bits>>13u))*668265263u;
  return (f32(bits&65535u)-f32(bits>>16u))/65535.0;
}
fn grade(color:vec3f,uv:vec2f,position:vec2f)->vec3f {
  let film=settings.film;
  let p=uv*2.0-1.0;
  let radius=smoothstep(0.12,2.0,dot(p,p));
  let falloff=(1.0-settings.effects.z*radius)*(1.0-film.shadows.w*radius);
  let warm=settings.grade.w;
  let white=max(vec3f(0),color)*vec3f(1.0+warm,1.0,1.0-warm)*film.white.rgb;
  let y=luminance(white);
  let exposure=min(settings.grade.x,1e20)*film.white.w*falloff;
  let level=y*exposure;
  let shadows=1.0-smoothstep(0.025,0.18,level);
  let highlights=smoothstep(0.18,0.85,level);
  let tinted=white*(1.0+film.shadows.rgb*shadows+film.highlights.rgb*highlights);
  let balanced=tinted*(y/max(1e-8,luminance(tinted)));
  // Compress extra saturation before any channel can cross zero.
  let floorChannel=min(min(balanced.r,balanced.g),balanced.b);
  let saturation=min(settings.grade.y,1e20)*film.curve.z;
  let extra=max(saturation-1.0,0.0);
  let headroom=floorChannel/max(y-floorChannel,1e-8);
  let chroma=min(saturation,1.0)+headroom*(extra/max(headroom+extra,1e-8));
  let rgb=vec3f(y)+(balanced-y)*chroma;
  let peak=max(max(rgb.r,rgb.g),rgb.b);
  let light=peak*exposure;
  if(light<=0.0){return vec3f(0);}
  let ev=clamp(log2(light/0.18)*settings.grade.z,-32.0,32.0);
  let slope=mix(film.curve.x,film.curve.y,smoothstep(-2.0,2.0,ev));
  let mapped=1.0/(1.0+2.8*exp2(-slope*ev));
  // Keep the material ratios until the knee, then roll each channel toward the peak.
  let ratio=saturate(rgb/peak);
  let over=max(light-0.4,0.0);
  let roll=1.7*film.curve.w*over*(over/(over+0.3));
  let compressed=ratio*(1.0+roll)/(1.0+roll*ratio);
  let excess=max(level-1.0,0.0);
  let purity=1.0/(1.0+film.curve.w*excess*(excess/(10.0+3.0*excess)));
  var levelOut=mapped;
  if(film.highlights.w>0.0){
    levelOut+=film.highlights.w*grain(vec2u(position))*0.08*mapped*(1.0-mapped);
  }
  return levelOut*mix(vec3f(1),compressed,purity);
}
`;
