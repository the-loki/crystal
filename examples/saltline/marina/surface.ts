import { finishes } from "./model.ts";
export const marinaSurfaceWGSL = /* wgsl */ `
{
 let harbor=materialVariant();
 if(harbor>=320u && harbor<340u){
  let eye=unit(frame.eye.xyz-f.world);
  s.normal=select(s.normal,-s.normal,dot(s.normal,eye)<0.);
  let finish=u32((f.uv.x+.35)*.5);
  let st=vec2f(f.uv.x-2.*f32(finish),f.uv.y);
  s.roughness=.32;
  s.metallic=.08;
  if(harbor==321u){
    let band=smoothstep(.035,.047,st.x)*(1.-smoothstep(.951,.97,st.x));
    let stripe=step(.582,st.y)*step(st.y,.729)+step(.764,st.y)*step(st.y,.859);
    let seam=1.-.16*step(.959,fract(st.y*9.));
    s.albedo=mix(vec3f(.927,.894,.83),s.albedo,clamp(1.-band+stripe+step(st.y,.088),0.,1.))*seam;
    s.emission=.097*s.albedo;
    s.roughness=.74;
    return s;
  }
  if(harbor==322u){
    let p=st*vec2f(41.,8.);
    let turbulence=noise(p+vec2f(-time*3.1,.33*time))+noise(p*2.7-vec2f(time*4.3,.1))*.62;
    let crossWave=1.-smoothstep(.17,.51,abs(st.y-.5));
    let tail=smoothstep(.0,.12,st.x)*(1.-smoothstep(.47,1.,st.x));
    let foam=saturate((turbulence-.46)*1.71)*tail*crossWave;
    s.opacity*=foam;
    s.albedo=vec3f(.688,.931,.972);
    s.emission=.228*s.albedo;
    s.roughness=.648;
    return s;
  }
  switch finish{
    case ${finishes.aft}u,${finishes.main}u,${finishes.fore}u:{
      let brush=max(max(uvWidth.x,uvWidth.y*1.81),.001);
      let cloth=st.x+f32(finish-${finishes.aft}u);
      let sea=vec3f(.006,.044,.089);
      let orange=vec3f(.992,.129,.023);
      let ridge=.191+.168*sin(cloth*2.592-1.1)+.067*cos(cloth*3.591);
      let trim=st.y-ridge;
      let arc=length(vec2f((cloth-1.497)*.413,st.y-.673));
      let disc=1.-smoothstep(.139-brush*.36,.141+brush*.36,arc);
      let ring=1.-smoothstep(.004,.009+brush*.5,abs(arc-.174));
      let sun=mix(orange,vec3f(.967,.543,.079),smoothstep(.55,.773,st.y));
      var dye=mix(s.albedo,sun,max(disc,ring));
      dye=mix(dye,orange,1.-smoothstep(.055-brush,.058+brush,abs(trim-.052)));
      dye=mix(dye,vec3f(.862,.41,.072),1.-smoothstep(.006,.012+brush*.5,abs(trim-.142)));
      dye=mix(dye,sea,1.-smoothstep(-brush,brush,trim+.025));
      let seam=1.-smoothstep(.011,.038+brush*2.,abs(fract(st.x*11.5)-.5));
      let edge=1.-smoothstep(.008,.023+brush,min(st.x,1.-st.x));
      let tension=pow(abs(cos(st.y*15.708)),6.);
      let weave=noise(st*vec2f(72.,14.));
      s.albedo=mix(dye,sea,edge)*(.99-.148*tension-.099*seam+.063*weave);
      s.roughness=.66;
      s.emission=s.albedo*(.193-.102*tension);
    }
    case ${finishes.enamel}u:{s.coat=.55;s.coatRoughness=.204;}
    case ${finishes.metal}u:{s.metallic=.89;s.roughness=.219;}
    case ${finishes.glass}u:{
      let rim=1.-saturate(dot(eye,s.normal));
      s.metallic=.535;s.roughness=.091;s.coat=1.;s.coatRoughness=.083;
      s.albedo+=vec3f(.07,.136,.225)*rim*rim;
    }
    case ${finishes.plank}u:{
      let v=st.y*24.;let seam=smoothstep(.0,.049,fract(v));
      let grain=noise(vec2f(st.x*7.,v*4.));
      s.albedo*=(.628+.282*grain+.18*seam);
      s.roughness=.484;
    }
    case ${finishes.canvas}u:{s.roughness=.75;s.emission=.052*s.albedo;}
    case ${finishes.light}u:{s.emission=2.13*s.albedo;}
    default:{s.roughness=.794;}
  }
  return s;
 }
}
`;
