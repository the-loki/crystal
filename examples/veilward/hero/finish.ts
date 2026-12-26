// Reserved variants share the same bind group and mesh vertex layout.
export const heroSurfaceWGSL = /* wgsl */ `
if (materialVariant() >= 400u && materialVariant() < 500u) {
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
    s.emission+=vec3f(.092,.24,.27)*edge*.31;
  }else if(finish==8){
    s.roughness=.49+.16*grain;s.metallic=.06;
    let crease=pow(1.-abs(noise(uv*vec2f(37.,78.))-.42),6.);
    s.albedo*=.74+.47*grain-.29*crease;
  }else if(finish==7||finish==4){
    s.metallic=.08;
    s.roughness=.6+.14*grain-.19*wet;
    let thread=sin(uv.x*826.)*sin(uv.y*1545.);
    s.albedo*=.67+.19*grain+.1*detail*thread;
    s.emission+=s.albedo*(edge*.21+.047);
    if(finish==7 && abs(uv.x-.5)>.409 && abs(uv.x-.5)<.439){
      s.albedo=mix(s.albedo,vec3f(.63,.32,.083),.49);
    }
    if(finish==4){
      let motif=abs(uv-vec2f(.5,.545))*vec2f(.62,1.);
      let diamond=motif.x+motif.y;
      let frameEdge=min(min(uv.x,1.-uv.x)*.54,1.-uv.y);
      let borderRing=abs(length((uv-vec2f(.5,.545))*vec2f(.62,1.))-.147);
      let feather=abs(motif.x*.67+motif.y-.165);
      let ribs=abs(fract((motif.x*.61+motif.y)*39.)-.5);
      let wing=motif.x>.075&&motif.x<.236&&feather<.057&&ribs<.15;
      let fillet=abs(diamond-.101)<.006||abs(diamond-.129)<.002;
      let trim=abs(frameEdge-.023)<.004||abs(frameEdge-.036)<.0015;
      let scallops=abs(frameEdge-.061-.011*sin(uv.y*67.+uv.x*33.))<.002;
      let weave=abs(sin(uv.x*21.+cos(uv.y*47.))*sin(uv.y*47.-cos(uv.x*21.)));
      s.albedo*=.63+.55*uv.y+.19*smoothstep(.64,.81,weave);
      if(scallops){s.albedo+=vec3f(.18,.086,.017);}
      if(trim||fillet||wing||borderRing<.004||diamond<.032){
        s.albedo=vec3f(.83,.404,.111)*(.73+.47*grain);s.metallic=.66;s.roughness=.47;
      }
    }
  }else if(finish==6){
    s.emission=f.color.rgb*(.84+.83*pow(abs(dot(viewDir,s.normal)),3.)+.13*sin(time*3.61));
    s.roughness=.15;s.metallic=.28;s.occlusion=1.;
  }else{
    let strands=noise(uv*vec2f(334.,17.));
    s.albedo*=.54+strands*1.23;
    s.roughness=.24+strands*.32;s.metallic=.13;
  }
  let tangent=unit(cross(s.normal,vec3f(.031,.996,.018)));
  let bitangent=cross(s.normal,tangent);
  s.normal=unit(s.normal+wet*(drop.x*tangent+drop.y*bitangent)*1.8+detail*(grain-.5)*.13*bitangent);
}
`;
