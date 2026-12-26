export const apron = /* wgsl */ `
 if(kind==1601u){
   let a=abs(q.x);
   let fade=1.-smoothstep(.116,.421,pixel);
   let aa=min(.285,.5*pixel);
   let panel=(q+vec2f(.4,1.355))/vec2f(3.64,5.141);
   let seam=abs(fract(panel)-.5);
   let split=(1.-smoothstep(.0,.004+pixel*.174,.5-max(seam.x,seam.y)))*fade;
   let variegation=noise(q*.12)*.217+noise(q*2.67)*.196;
   let wash=noise(q*vec2f(6.31,1.083));
   let tone=.499+.193*hash(floor(panel))+.253*stain+variegation-.466*split;
   let road=abs(a-19.172);
   let service=1.-smoothstep(3.216-aa,3.239+aa,road);
   let edge=1.-smoothstep(.061-aa,.079+aa,abs(road-3.14));
   let dash=(1.-smoothstep(.044-aa,.066+aa,road))*smoothstep(.41,.49,fract(q.y*.176));
   let yellow=max(edge,dash)*fade;
   let arc=length(q);
   let buffer=1.-smoothstep(.314-aa,.376+aa,abs(arc-13.178));
   let ring=1.-smoothstep(.058-aa,.069+aa,abs(arc-12.457));
   let cross=fract(11.14084*atan2(q.x,q.y+.0001)+1.021*arc);
   let stripes=1.-smoothstep(.41-aa,.55+aa,cross);
   let field=max(ring,buffer*(.18+.82*stripes))*fade;
   let slots=abs(fract((q.x-.977)/6.82)-.5);
   let zones=abs(fract((q.y+47.54)/8.161)-.5);
   let freight=smoothstep(21.3,21.7,q.x)*(1.-smoothstep(-19.74,-19.54,q.y));
   let lines=(1.-smoothstep(.004,.014+aa*.17,.5-max(zones,slots)))*freight*fade;
   let track=1.-smoothstep(.09,.373,abs(road-1.13)+.098*wash);
   let skirt=1.-smoothstep(.14,.48,abs(arc-14.61)+.15*wash);
   let scorch=noise(q*.772+vec2f(11.,32.));
   let tyre=(track+.68*skirt)*(.42+.438*wash+.316*grain);
   let rough=1.-smoothstep(.42,.467,abs(arc-11.3));
   let color=mix(vec3f(.281,.291,.285),vec3f(.096,.114,.124),service);
   let paint=mix(vec3f(1.,.81,.57),vec3f(.943,.388,.044),max(field,yellow));
   let opacity=saturate(max(max(field,lines),yellow)*(.371+.392*grain+.414*grit));
   let damage=.361*tyre+.116*rough+.191*smoothstep(.64,.941,scorch);
   s.albedo=mix(color,paint,opacity)*tone*max(.16,1.-damage);
   s.normal=unit(s.normal+.112*vec3f(grain-.5,.0,grit-.5));
   s.occlusion=.939-.392*split-.213*rough;
   s.roughness=.742+.19*scorch-.13*tyre;
   if(q.y>11.&&a<16.){
     let reach=smoothstep(11.,13.,q.y);
     let aisle=1.-smoothstep(.032-aa,.047+aa,abs(a-10.772));
     let bay=1.-smoothstep(.092-aa,.115+aa,abs(a-7.642));
     let tracks=1.-smoothstep(.066-aa,.133+aa,abs(a-1.24));
     let center=(1.-smoothstep(.052-aa,.07+aa,a))*smoothstep(.08,.11,fract(q.y*.241));
     let margin=smoothstep(10.83,10.97,a)*(1.-smoothstep(11.08,11.18,a));
     let stripe=smoothstep(.422,.5,fract(q.y*1.283+q.x*.857));
     let paint=saturate(center+.66*bay+aisle+margin*stripe);
     let trace=smoothstep(14.,23.,q.y)*(1.-smoothstep(77.,79.,q.y));
     s.albedo=mix(s.albedo,vec3f(.848,.411,.068),reach*trace*fade*paint*(.54+.381*stain));
     s.albedo*=1.-.426*tracks*reach-.255*trace*stain;
     s.roughness-=.245*trace+.109*tracks;
   }
 }
 if(kind==1604u){
   let dry=noise(uv*vec2f(11.41,1.23));
   let drip=noise(uv*vec2f(61.281,4.92));
   let chip=noise(uv*51.96);
   let fade=1.-smoothstep(.007,.185,pixel);
   let wear=.342*drip+.25*dry+.408*chip;
   let ironOxide=smoothstep(.619,.83,wear)*fade;
   let corrugation=.5+.5*cos(uv.y*18.622);
   let roof=smoothstep(.87,.98,s.normal.y);
   let pale=vec3f(.558,.496,.354);
   let aged=mix(vec3f(.34,.093,.041),pale,smoothstep(.671,.79,drip));
   let variation=mix(.9,.847+.22*drip+.183*chip-.289*roof*corrugation,fade);
   s.albedo=mix(f.color.rgb*variation,aged,.811*ironOxide);
   s.roughness=.61+.159*drip-.147*chip;
   s.metallic=.27;
   s.normal=unit(s.normal+vec3f(chip-.5,.0,drip-.5)*.054*fade);
 }
`;
