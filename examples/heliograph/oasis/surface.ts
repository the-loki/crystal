export const oasisSurfaceWGSL = /* wgsl */ `
{
 let kind=materialVariant();
 if(kind==2501u){
   let salt=base.r;
   let smoothBank=smoothstep(.82,.99,uv.y);
   let pixel=max(length(worldDx),length(worldDy));
   let near=1.-smoothstep(.014,.237,pixel);
   let q=f.world.xz;
   let bars=worldNoise(q*.037);
   let mottle=worldNoise(q*.194+base.g*.78+bars*1.71);
   let grit=worldNoise(q*1.73+1.69*mottle);
   let shell=worldNoise(q*10.31+grit*1.61);
   let dust=(grit-.5)+near*(shell-.5);
   let bank=uv.x+.14*dust+.37*(mottle-.48)+.15*(bars-.5);
   let dry=smoothstep(.12,1.34,bank);
   let land=smoothstep(.59,2.48+bars*3.91,bank);
   let band=.5+.5*sin(11.*bank+9.1*bars+1.34*grit);
   let brine=vec3f(.875,.79,.633);
   let clay=mix(vec3f(.174,.109,.049),vec3f(.419,.175,.073),salt);
   let reed=smoothstep(.45,.92,.78*mottle+.38*bars-.38*salt);
   let moss=mix(clay,vec3f(.127,.198,.043),reed);
   let sand=mix(vec3f(.317,.186,.109),vec3f(.501,.36,.217),mottle);
   let mineral=saturate((.129+.936*salt+.191*bars)*(.47+.44*mottle+.183*band+.28*dust));
   let crust=mix(moss,brine,mineral);
   let material=mix(crust,sand,land);
   let fine=.77+.15*mottle+.13*grit+.18*dust;
   s.albedo=material*fine*(.61+.39*dry)*(.79+.21*smoothBank);
   let detail=vec3f(dust,.19*band,mottle-.5)*.29;
   s.normal=unit(s.normal+detail-dot(s.normal,detail)*s.normal);
   s.roughness=.34+.49*dry+.08*dust;
   return s;
 }
 if(kind==2500u){
   let q=f.world.xz;
   let pixel=max(length(worldDx.xz),length(worldDy.xz));
   let salt=f.material.y;
   let depth=f.color.a*48.-12.;
   let wind=vec2f(.944,.33)*f.material.x*(.68-.19*salt);
   let waves=waterWaves(q,worldDx.xz,worldDy.xz,time,wind);
   let curl=worldNoise(q*.066+time*vec2f(.028,.015));
   let tide=depth+.44*waves.z+.063*(curl-.5);
   let surf=waterBreakers(q,worldDx.xz,worldDy.xz,time,wind,tide,uv,waves);
   let eye=unit(frame.eye.xyz-f.world);
   let path=max(0.,tide+surf.z)/max(.46,eye.y);
   let shallow=exp2(-path*(.61+.39*salt));
   let wash=worldNoise(q*.236+curl*2.1);
   let flow=worldNoise(q*.013+wash*.96);
   let shoal=worldNoise(q*.006+curl*1.34);
   let bed=mix(vec3f(.136,.265,.179),vec3f(.691,.503,.301),salt);
   let mud=mix(bed,vec3f(.919,.847,.651),smoothstep(.512,.83,.41*flow+.58*wash+.19*salt));
   let water=base*(.82+.384*shoal+.18*(flow-.5));
   let rim=smoothstep(.23,.92,.35*flow+.35*wash+.47*curl)*(1.-smoothstep(.043,.39,tide));
   let foam=saturate(.72*surf.w+.75*rim);
   let body=mix(water,mud,shallow*(.57+.12*wash));
   let tint=mix(body,vec3f(.869,.881,.783),foam);
   var slope=waves.xy+surf.xy;
   if(frame.surfaceParams.x>.001){
     slope+=rainRipples(q,time,pixel)*frame.surfaceParams.x;
   }
   s.albedo=tint;
   s.normal=unit(vec3f(-slope.x,1.,-slope.y));
   s.roughness=clamp(waves.w+.041+.171*foam+.028*salt,.102,.59);
   s.occlusion=1.;
   s.metallic=0.;
   return s;
 }
}
`;
