// Use world coordinates on the ground but keep individual beads glued to the
// aircraft's own UVs when it banks. Evaluate detail only while it can resolve.
export const wetConcrete = /* wgsl */ `
 let rain=frame.surfaceParams.x;
 if(rain>.001&&anchored&&code!=5.&&s.normal.y>.42){
   let up=smoothstep(.42,.99,s.normal.y);
   let wetness=rain*up;
   let film=f.world.xz;
   let erosion=vec2f(worldNoise(film*.347),worldNoise(film*.467+2.))-.5;
   let drift=film+erosion*.74;
   let bay=worldNoise(drift*.401+.14*grain);
   let seam=abs(fract(film*.32)-.5);
   let edge=smoothstep(.476,.498,max(seam.x,seam.y));
   let dirt=worldNoise(drift*4.2+.44*grain);
   let brushed=worldNoise(film*vec2f(7.98,26.1))-.5;
   let gritKeep=1.-smoothstep(.009,.056,footprint);
   let grit=worldNoise(film*3.18+.19*patina);
   let level=.48*bay+.197*grain+.167*grit+.115*dirt+.041*patina;
   let paint=smoothstep(.19,.57,s.albedo.b);
   let pool=smoothstep(.463,.598,level+.064*edge+.078*brushed*gritKeep)*detail*wetness*(1.-.43*paint);
   let roll=vec2f(worldNoise(film*2.27),worldNoise(film*2.89+.523))-.5;
   let marks=rainRipples(film,time,footprint);
   let capillary=vec2f(grit-.5,brushed)*gritKeep*(.025-.022*pool);
   let slope=roll*detail*(.046-.031*pool)+marks*(.48+.69*pool)+capillary;
   s.normal=unit(s.normal+wetness*vec3f(-slope.x,0.,-slope.y));
   s.albedo*=1.-.223*wetness-.104*pool;
   s.coat=max(s.coat,.42*wetness+.51*pool);
   s.coatRoughness=mix(.276,.144,pool);
   s.roughness=mix(s.roughness,mix(.391,.171,pool),wetness);
 }
`;

export const wetFlight = /* wgsl */ `
 if(frame.surfaceParams.x>.001&&id!=1213u){
   let exposed=smoothstep(-.45,.75,s.normal.y);
   let wet=frame.surfaceParams.x*exposed;
   let width=max(uvWidth.x,uvWidth.y);
   let resolve=1.-smoothstep(.001,.006,width);
   let drops=uv*vec2f(56.,93.);
   let index=floor(drops);
   let center=vec2f(worldNoise(index),worldNoise(index+13.29));
   let q=fract(drops)-(.23+.54*center);
   let bead=(1.-smoothstep(.034,.128+.077*center.x,length(q)))*resolve;
   let touch=wet*bead;
   s.normal=unit(s.normal+vec3f(q.x,.04,q.y)*touch*1.65);
   s.coat=max(s.coat,wet*(.673+.31*bead));
   s.coatRoughness=mix(s.coatRoughness,.117,wet);
   s.roughness=mix(s.roughness,s.roughness*.804,wet);
   s.albedo*=1.-.085*wet-.117*touch;
 }
`;
