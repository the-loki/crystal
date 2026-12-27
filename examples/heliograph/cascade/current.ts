export const current = /* wgsl */ `
 if(kind==2306u){
    let bank=abs(uv.x-.5)*2.;
    let speed=base.r*8.;
    let span=base.g*32.;
    let salt=base.b;
    let view=unit(frame.eye.xyz-f.world);
    let facing=saturate(dot(view,s.normal));
    let radius=(uv.x-.5)*mix(9.1,span,salt*.76);
    // Cumulative travel time runs upstream. A crest moves toward the
    // confluence at the integrated speed, even across slope changes.
    let path=uv.y+time;
    let pixel=max(uvWidth.x*span,uvWidth.y*speed);
    let detail=1.-smoothstep(.015,.127,pixel);
    let medium=1.-smoothstep(.127,.58,pixel);
    let standing=worldNoise(f.world.xz*vec2f(.91,.69));
    let white=worldNoise(vec2f(radius*.88,path*.738)+.96*standing);
    let streaks=worldNoise(vec2f(radius*1.363,path*2.16)+vec2f(white,-standing)*1.74);
    let foam=worldNoise(vec2f(radius*3.21,path*6.37)+vec2f(white,streaks)*2.87);
    let grain=worldNoise(vec2f(radius*11.,path*17.67)+2.8*foam);
    let flecks=(grain-.5)*detail+.51*(foam-.5)*medium;
    let rapids=smoothstep(1.63,4.82,speed+.86*(standing-.5));
    let wall=smoothstep(.614,.957,bank+.173*(white-.5));
    let face=vec2f(f.world.x+.47*f.world.z,f.world.y+time*3.21);
    let bead=worldNoise(face*vec2f(3.71,1.81)+vec2f(white,streaks)*1.74);
    let silk=worldNoise(face*vec2f(11.,6.14)+1.57*bead);
    let breather=medium*(bead-.5)+.68*detail*(silk-.5);
    let turbulence=.38*streaks+.36*foam+.45*white+.41*flecks+.46*rapids*breather;
    let froth=smoothstep(.628,1.06,turbulence+.243*rapids+.182*wall-.213*salt*(1.-.41*rapids));
    let fresnel=pow(1.-facing,3.);
    let deep=mix(vec3f(.026,.214,.179),vec3f(.013,.265,.267),salt);
    let shallow=mix(vec3f(.167,.293,.189),vec3f(.271,.566,.43),salt);
    let sand=smoothstep(.34,.97,.63*standing+.57*wall+.19*white);
    let pool=mix(deep,shallow,sand);
    let shore=salt*smoothstep(.56,.93,bank+.161*(foam-.5));
    let bottom=mix(pool,vec3f(.342,.656,.538),.42*shore);
    let tint=mix(bottom,vec3f(.752,.863,.838),froth);
    s.albedo=tint*(.816+.31*streaks+.28*flecks);
    s.normal=unit(s.normal+(.27+.69*rapids)*vec3f(streaks-.5,.06*standing,.44*(foam-.5)+.84*flecks+.31*breather*rapids));
    s.roughness=mix(.179,.743,froth)+.087*rapids+.079*(1.-f.color.a);
    s.occlusion=mix(f.color.a,.75+.25*f.color.a,froth*.75);
    s.opacity=saturate(.513+.107*salt+.42*froth+.21*rapids+.26*fresnel)*smoothstep(.07,2.16,uv.y);
    s.emission=s.albedo*vec3f(.076,.131,.154)*saturate(frame.radiance.g*.43)*(1.+fresnel)*(1.41-f.color.a);
    return s;
 }
`;
