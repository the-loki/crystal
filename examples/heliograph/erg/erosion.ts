export const erosion = /*wgsl*/ `
  if(kind==1957u){
    let y=f.world.y-132.;
    let bedding=y+.087*q.x+.034*q.y+5.68*noise(q*.029)+1.283*noise(q*.188);
    let ridge=noise(vec2f(.016*q.x+.023*q.y,bedding*.127));
    let beds=noise(vec2f(.18*(q.y-.564*q.x),bedding*.512));
    let vein=noise(vec2f(.21*(q.y+.45*q.x),bedding*1.218));
    let exposure=smoothstep(.368,.936,ridge+.232*beds);
    let mineral=smoothstep(.623,.944,beds*.916+ridge*.26);
    let lt=mix(vec3f(.292,.096,.046),vec3f(.717,.413,.186),exposure);
    let salt=mix(lt,vec3f(.956,.787,.494),mineral*.631);
    let st=q+y*vec2f(.037,-.051);
    let cleft=abs(noise(st*vec2f(.195,.163)+ridge*.173+.286*beds)-.5);
    let cracks=(1.-smoothstep(.009,.028+pixel*.043,cleft))*smoothstep(.23,.726,vein);
    let tint=mix(salt,s.albedo,.249);
    let fade=1.-smoothstep(.092,.631,pixel);
    let dither=mix(.5,noise((st+vec2f(y*.861,-y*.622))*3.953+ridge*.216),fade);
    let crust=mix(.5,vein,1.-smoothstep(.427,1.293,pixel));
    let face=smoothstep(.243,.853,s.normal.y);
    s.albedo=mix(tint,vec3f(.684,.416,.274),face*.84)*
      (.691+.246*dither+.219*crust-.11*cracks+.057*ridge);
    s.metallic=.006;
    s.roughness=.838-.1*crust+.089*mineral;
    s.occlusion=.941-.146*cracks;
    s.normal=unit(s.normal+vec3f(.214*(dither-.5),.438*(crust-.45),.228*(beds-.5)));
    return s;
  }
`;
