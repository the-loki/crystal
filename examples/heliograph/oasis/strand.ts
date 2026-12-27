// The apron and the water share the same centimetre-scale surface at their
// intersection. Fade to the separate bed and deep water outside the swash.
export const strand = /* wgsl */ `
 if(kind==2500u || kind==2501u){
   let land=kind==2501u;
   let salt=select(f.material.y,base.r,land);
   let q=f.world.xz;
   let pixel=max(length(worldDx.xz),length(worldDy.xz));
   let near=1.-smoothstep(.014,.139,pixel);
   let middle=1.-smoothstep(.131,.891,pixel);
   let depth=select(f.color.a,uv.y,land)*48.-12.;
   let shore=1.-smoothstep(.126,1.34,abs(depth));
   let bars=worldNoise(q*.037);
   let mottle=worldNoise(q*.194+bars*1.71);
   var grit=.5;
   var shell=.5;
   if(shore>0. || land){
      grit=mix(.5,worldNoise(q*1.73+1.69*mottle),middle);
      shell=mix(.5,worldNoise(q*10.31+grit*1.61),near);
   }
   var facets=0.;
   var vein=0.;
   var crystal=0.;
   let crustLOD=1.-smoothstep(.026,.142,pixel);
   if(salt>.67 && depth<.693 && depth> -3.84 && crustLOD>0.){
      let plane=q*1.12+vec2f(.299*mottle+.096*grit,.379*bars+.082*shell);
      let cell=vec2i(floor(plane));
      var nearest=5.;
      var second=6.;
      for(var j=-1;j<=1;j++){
         for(var i=-1;i<=1;i++){
           let corner=vec2i(i,j);
           let key=vec2u(cell+corner);
           let h=(key.x*0x1f123bb5u)^(key.y*0x54e21af3u);
           let hash=(h^(h>>15u))*0x2c1b3c6du;
           let grain=vec2f(vec2u(hash&65535u,hash>>16u))*(.866/65536.);
           let offset=vec2f(corner)+.067+grain-fract(plane);
           let d=dot(offset,offset);
           second=min(second,max(nearest,d));
           nearest=min(nearest,d);
         }
      }
      let gap=sqrt(second)-sqrt(nearest);
      let deposit=crustLOD*(1.-smoothstep(.18,.693,depth))*(1.-smoothstep(1.,3.84,-depth));
      let wall=1.-smoothstep(.018,.116+pixel*.46,gap);
      let hollow=1.-smoothstep(.004,.026+.69*pixel,gap);
      facets=deposit*(wall-.173);
      vein=deposit*hollow;
      crystal=deposit*(worldNoise(q*35.71+vec2f(grit,shell))-.5)*(1.-smoothstep(.015,.057,pixel));
   }
   let dust=grit+shell-1.+.71*crystal;
   let rise=.116*(bars-.5)+.193*(mottle-.5)+.067*(grit-.5)+.028*(shell-.5);
   let bank=rise-depth;
   let dry=smoothstep(.031,1.31,bank);
   let brine=vec3f(.862,.814,.731)*(1.+.27*facets+.22*crystal);
   let clay=mix(vec3f(.131,.112,.059),vec3f(.453,.179,.091),salt);
   let reed=smoothstep(.45,.92,.78*mottle+.38*bars-.38*salt);
   let moss=mix(clay,vec3f(.121,.184,.054),reed);
   if(land){
      let smoothBank=smoothstep(.82,.99,f.normal.y);
      let plain=smoothstep(.59,2.48+bars*3.91,bank);
      let band=.5+.5*sin(11.*bank+9.1*bars+1.34*grit);
      let sand=mix(vec3f(.317,.186,.109),vec3f(.501,.36,.217),mottle);
      let mineral=smoothstep(.289,.943,(.179+.81*salt+.193*bars)*(.491+.324*mottle+.214*band+.363*dust+.369*facets));
      let crust=mix(moss,brine,mineral);
      let growth=smoothstep(.014,.911,f.color.a+.171*(mottle-.45)+.103*dust);
      let bed=mix(vec3f(.088,.126,.022),vec3f(.187,.226,.053),bars);
      let marsh=mix(bed,vec3f(.376,.16,.036),smoothstep(.46,.79,mottle+.23*salt-.19));
      let sedum=mix(vec3f(.325,.084,.041),vec3f(.471,.184,.039),mottle);
      let organic=select(marsh,sedum,salt>.67);
      let material=mix(mix(crust,sand,plain),organic,growth*(1.-.32*salt))*(1.-.391*vein);
      s.occlusion=.899-.19*growth;
      let fine=.77+.15*mottle+.13*grit+.18*dust;
      s.albedo=material*fine*(.61+.39*dry)*(.79+.21*smoothBank);
      let detail=vec3f(dust,.19*band,mottle-.5)*.29+vec3f(.31*facets,.174*crystal,-.39*vein);
      s.normal=unit(s.normal+detail-dot(s.normal,detail)*s.normal);
      s.roughness=.34+.49*dry+.08*dust;
      s.metallic=0.;
   }
   if(!land || uv.x<.48){
      let wind=vec2f(.944,.33)*f.material.x*(.68-.19*salt);
      let waves=waterWaves(q,worldDx.xz,worldDy.xz,time,wind);
      let curl=worldNoise(q*.066+time*vec2f(.028,.015));
      let tide=depth+.44*waves.z+.063*(curl-.5);
      let gradient=select(uv,f.normal.xz/max(.141,f.normal.y),land);
      let surf=waterBreakers(q,worldDx.xz,worldDy.xz,time,wind,tide,gradient,waves);
      let eye=unit(frame.eye.xyz-f.world);
      let path=max(0.,tide+surf.z)/max(.46,eye.y);
      let shallow=exp2(-path*(.61+.39*salt));
      let wash=worldNoise(q*.236+curl*2.1);
      let flow=worldNoise(q*.013+wash*.96);
      let shoal=worldNoise(q*.006+curl*1.34);
      let bed=mix(vec3f(.136,.265,.179),vec3f(.691,.503,.301),salt);
      let mud=mix(bed,vec3f(.889,.821,.623),smoothstep(.512,.83,.41*flow+.58*wash+.19*salt));
      let water=base*(.82+.384*shoal+.18*(flow-.5));
      var foam=.72*surf.w;
      var body=mix(water,mud,shallow*(.57+.12*wash));
      var slope=waves.xy+surf.xy;
      var silt=0.;
      if(shore>0.){
         let strandline=bank-.032-.36*waves.z-.618*surf.z;
         let cover=1.-smoothstep(-.098,.119,strandline);
         let bankmix=1.-smoothstep(.087,.912,max(0.,depth));
         let wake=worldNoise(4.76*q+vec2f(.213,-.131)*time+2.314*wash);
         let spray=worldNoise(18.91*q+.768*wake+vec2f(-.393,.617)*time);
         let skin=mix(.5,wake,middle)*.72+mix(.5,spray,near)*.28;
         let edge=abs(strandline+.043+.034*skin);
         let rim=1.-smoothstep(.006,.069+.076*f.material.x,edge);
         let fleck=smoothstep(.312,.798,skin+.37*(wash-.5)+.16*dust);
         foam=saturate(foam+rim*(.086+.84*fleck));
         let loam=mix(moss,brine,salt*smoothstep(.214,.894,mottle+.239*dust));
         let mineral=mix(moss*.51,loam*.79,smoothstep(-.051,.125,strandline));
         let tint=mix(mud*.711,loam,.19+.46*bars);
         let pan=mix(mineral,tint,cover);
         let fringe=mix(pan,brine,.37*max(0.,facets))*(1.-.39*vein+.27*crystal);
         body=mix(body,fringe*(.816+.263*grit+.243*dust),bankmix);
         silt=bankmix*(1.-cover);
         slope*=.51+.49*cover;
         slope+=vec2f(.044*facets+.06*crystal,-.052*vein+.078*crystal);
      }
      if(frame.surfaceParams.x>.001){
         slope+=rainRipples(q,time,pixel)*frame.surfaceParams.x;
      }
      let film=select(1.,1.-smoothstep(.037,.48,uv.x),land);
      let normal=unit(vec3f(-slope.x,1.,-slope.y));
      let rough=clamp(waves.w+.041+.171*foam+.028*salt+.139*silt,.102,.61);
      s.albedo=mix(s.albedo,mix(body,vec3f(.869,.881,.783),foam),film);
      s.normal=unit(mix(s.normal,normal,film));
      s.roughness=mix(s.roughness,rough,film);
      s.occlusion=mix(s.occlusion,1.,film);
      s.metallic=0.;
   }
   return s;
 }
`;
