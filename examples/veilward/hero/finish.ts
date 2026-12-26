// Reserved variants share the same bind group and mesh vertex layout.
export const heroSurfaceWGSL = /* wgsl */ `
if (materialVariant() >= 400u && materialVariant() < 500u) {
  let rise=f.material.z;
  s.emission=vec3f(0.);
  let finish=i32(round(f.color.a*10.));
  let viewDir=unit(frame.eye.xyz-f.world);
  let edge=pow(1.-abs(dot(viewDir,s.normal)),3.);
  let detail=1.-smoothstep(1.4,4.8,length(frame.eye.xyz-f.world));
  let grain=noise(uv*vec2f(210.,116.));
  let pits=noise(uv*vec2f(58.,30.));
  let scar=smoothstep(.71,.85,noise(uv*vec2f(49.,530.)+pits));
  let rain=uv*vec2f(69.,27.);
  let drop=fract(rain)-.5;
  let wet=(1.-smoothstep(.07,.27,length(drop*vec2f(1.,.51))))*step(.82,hash(floor(rain)))*detail;
  s.occlusion=.83;
  s.roughness=.345+.12*(grain-.55)+.16*(pits-.5)-.185*wet;
  s.metallic=.82;
  s.albedo*=.84+.26*pits+.14*grain;
  if(finish>=9){
    let scratch=scar*pits*.35*detail;
    s.albedo=mix(s.albedo,vec3f(.45,.28,.13),scratch);
    let oxide=smoothstep(.64,.83,pits+.07*grain);
    s.albedo=mix(s.albedo,vec3f(.016,.135,.116),oxide*select(.26,.53,finish==10));
    if(finish==9){s.metallic=.9;s.roughness-=.04;}
    let engrave=sin(uv.x*87.96459+3.*cos(uv.y*12.56));
    let cut=smoothstep(.86,.96,engrave)*smoothstep(.42,.73,grain)*detail;
    s.roughness+=cut*.19;
    s.albedo*=1.-.23*cut;
    let patina=vec3f(.12,.29,.34)*(edge*.47+.026);
    s.emission+=patina+s.albedo*frame.ambient.rgb*(.24+.31*saturate(s.normal.y));
  }else if(finish==8){
    s.roughness=.49+.16*grain;s.metallic=.06;
    let crease=pow(1.-abs(noise(uv*vec2f(37.,78.))-.42),6.);
    s.albedo*=.74+.47*grain-.29*crease;
  }else if(finish==7||finish==4){
    s.metallic=.08;
    s.roughness=.6+.14*grain-.19*wet;
    let thread=sin(uv.x*826.)*sin(uv.y*1545.)*(1.-smoothstep(.0006,.002,uvWidth.y));
    s.albedo*=.67+.19*grain+.1*detail*thread;
    let folds=abs(dot(unit(frame.sun.xyz),s.normal));
    let transmission=frame.radiance.rgb*(.166+.531*folds*folds)*.191;
    let silk=(frame.ambient.rgb*.94+transmission)*(.87+.31*pits);
    s.emission+=s.albedo*(silk+edge*.44);
    if(finish==7 && abs(uv.x-.5)>.409 && abs(uv.x-.5)<.439){
      s.albedo=mix(s.albedo,vec3f(.63,.32,.083),.49);
      s.emission+=vec3f(.19,.074,.014)*(.42+grain);
    }
    if(finish==4){
      let q=abs(uv-vec2f(.5,.549))*vec2f(.57,1.);
      let aa=clamp(dot(uvWidth,vec2f(.24,.46)),.001,.028);
      let box=min(min(uv.x,1.-uv.x)*.47,1.-uv.y);
      let edgeLine=min(abs(box-.021)-.003,abs(box-.035)-.0016);
      let waves=abs(box-.052-.009*sin(uv.y*43.+uv.x*27.))-.0018;
      let jewel=q.x*1.72+q.y;
      let inlay=min(jewel-.046,abs(jewel-.089)-.005);
      let rim=min(abs(length(q)-.113)-.005,abs(length(q)-.13)-.0019);
      let sun=min(inlay,rim);
      let feathers=abs(fract((q.x*.62+q.y)*37.)-.5)*.027-.005;
      let vane=max(max(q.x-.197,.069-q.x),abs(q.x*.78+q.y-.186)-.054);
      let fan=max(feathers,vane);
      let spine=max(q.x-.004,abs(q.y-.238)-.145);
      let spear=abs(q.y-.289)+q.x*3.84-.085;
      let crest=min(min(sun,fan),min(spine,spear));
      let inThread=1.-smoothstep(-aa,aa,min(crest,min(edgeLine,waves)));
      let stamped=.4+.6*smoothstep(.19,.63,pits+grain*.31);
      let braid=inThread*stamped;
      let gilt=vec3f(.763,.321,.064)*(.73+.43*grain);
      s.albedo=mix(s.albedo*(.76+.55*uv.y),gilt,braid);
      s.emission+=gilt*braid*(.286+silk*.44);
      s.metallic+=.55*braid;s.roughness-=.19*braid;
    }
  }else if(finish==6){
    s.emission=f.color.rgb*(.84+.83*pow(abs(dot(viewDir,s.normal)),3.)+.13*sin(time*3.61));
    s.roughness=.15;s.metallic=.28;s.occlusion=1.;
  }else{
    let strands=noise(uv*vec2f(334.,17.));
    s.albedo*=.54+strands*1.23;
    s.roughness=.24+strands*.32;s.metallic=.13;
  }
  if(rise>0. && (finish==6 || finish==9)){
    let wave=(rise-.21)*2.32-uv.y;
    let front=1.-smoothstep(.02,.24,abs(wave));
    let trail=smoothstep(.0,.25,wave);
    let jade=vec3f(.094,1.47,1.31);
    let gilt=vec3f(1.74,.76,.093);
    let heat=select(gilt*.38,jade*3.29,finish==6);
    s.emission+=heat*(trail*.74+front*2.57)+front*frame.radiance.rgb*.21;
  }
  let tangent=unit(cross(s.normal,vec3f(.031,.996,.018)));
  let bitangent=cross(s.normal,tangent);
  s.normal=unit(s.normal+wet*(drop.x*tangent+drop.y*bitangent)*1.8+detail*(grain-.5)*.13*bitangent);
}
`;
