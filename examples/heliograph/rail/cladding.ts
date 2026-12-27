export const claddingWGSL = /*wgsl*/ `
 let depot=materialVariant()>=2250u;
 let loose=materialVariant()==2252u||materialVariant()==2255u||materialVariant()==2256u||materialVariant()==2273u||materialVariant()==2275u;
 if((depot||materialVariant()<=2202u)&&(stone||glass||metal||layer==9u)&&!loose){
   let roof=abs(s.normal.y)>.787;
   let wall=vec2f(f.world.x+.819*f.world.z,f.world.y);
   let metre=select(wall,f.world.xz,roof);
   let gap=select(vec2f(6.316,3.811),vec2f(3.727,3.63),glass);
   let q=metre/gap;
   let tile=floor(q);
   let age=hash(tile);
   let edge=(.5-abs(fract(q)-.5))*gap;
   let actual=min(edge.x,edge.y);
   let fade=1.-smoothstep(.247,2.3,footprint);
   let thin=1.-smoothstep(.066,.394,footprint);
   let blur=min(footprint*.592,.128);
   let join=1.-smoothstep(.026-blur,.062+blur,actual);
   let bevel=1.-smoothstep(.052-blur,.091+blur,actual);
   let stain=noise(metre*vec2f(.817,.062));
   let drip=noise(metre*vec2f(4.51,.234)+vec2f(0.,stain));
   let grain=(noise(metre*vec2f(17.2,18.7))-.5)*thin;
   let wind=noise(metre*.123+grain*.043);
   if(glass){
     let windowBar=1.-smoothstep(.096-blur,.163+blur,actual);
     let light=1.-smoothstep(.2,2.14,frame.radiance.g);
     let internal=select(vec3f(1.,.462,.176),vec3f(.369,.74,1.),age>.37);
     let blind=abs(fract(metre.y*2.32+.142*age)-.5);
     let slat=(1.-smoothstep(.113,.171,blind))*thin;
     s.albedo=mix(s.albedo*(.81+age*.381),vec3f(.122,.131,.114),windowBar*fade);
     s.roughness+=windowBar*.254+stain*.062;
     s.emission=internal*(1.-windowBar)*light*select(.16,.893,age>.415)*(.64+.47*wind-.31*slat);
   }else{
     let corrosion=smoothstep(.204,.72,(.7*stain+.3*drip)*wind);
     let patina=.591+.181*wind+.186*stain+.113*drip+.078*grain;
     let oxide=vec3f(.464,.317,.176);
     let pin=length(edge-vec2f(.219,.184));
     let cap=(1.-smoothstep(.049-blur,.081+blur,pin))*thin;
     let stripe=1.-smoothstep(.181,.241,abs(fract(metre.x*1.783)-.5));
     let ribs=select(.066,.154,metal)*stripe*thin;
     let seam=fade*select(select(.54,.31,stone),.288,metal);
     let breakUp=.163*fade*(age-.5);
     let channel=.294*fade*(1.-smoothstep(.021,.371,edge.y));
     let paint=clamp(patina+breakUp+.156*bevel*seam-ribs-.221*cap,0.,1.42);
     s.albedo*=paint*(1.-seam*join-.246*channel);
     s.albedo=mix(s.albedo,oxide,.119*corrosion);
     s.albedo+=vec3f(.084,.079,.064)*cap;
     s.roughness=clamp(s.roughness+.129*corrosion+.081*grain+.071*(drip-.432)+.034*age,.16,.886);
     let ridge=vec3f(0,1,0)-s.normal*s.normal.y;
     s.normal=unit(s.normal+ridge*.044*grain+cross(s.normal,ridge)*(.052*grain+.037*fade*bevel));
   }
 }
`;
