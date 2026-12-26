// R06 flight deck, in metres. One footprint keeps painted strokes, tie-down
// plates and the scan arc legible when the pilot changes angle.
export const marking = /* wgsl */ `
 if(kind==1802u&&s.normal.y>.93){
   let q=f.world.xz-vec2f(12804.,-1552.);
   let r=length(q);
   let angle=fract(atan2(q.x,-q.y)*.15915494+1.);
   let px=max(uvWidth.x,uvWidth.y)*29.;
   let fade=1.-smoothstep(.18,1.25,px);
   let seam=abs(fract(q*.32)-.5);
   let line=smoothstep(.461,.493,max(seam.x,seam.y));
   let d=abs(r-22.);
   let band=1.-smoothstep(.72-px,.86+px,d);
   let edge=1.-smoothstep(.081-px,.16+px,abs(d-1.31));
   let sector=abs(fract(angle*72.)-.5);
   let scale=1.-smoothstep(.35,.49+px,abs(r-24.7));
   let tick=scale*(1.-smoothstep(.08,.12+px*.5,sector));
   let tab=1.-smoothstep(.34,.45+px,abs(fract(angle*12.)-.5));
   let rim=1.-smoothstep(.35,.57+px,abs(r-19.1));
   let circle=1.-smoothstep(.16,.34+px,abs(r-9.86));
   let white=vec3f(.911,.89,.79);
   let hazard=vec3f(.975,.21,.025);
   let wet=vec3f(.019,.038,.057);
   let pad=vec3f(.087,.126,.142);
   s.albedo=mix(pad,pad*.68,smoothstep(10.1,10.42,r));
   s.albedo=mix(s.albedo,wet,(circle+rim*tab)*fade);
   s.albedo=mix(s.albedo,white,(edge+tick)*fade);
   s.albedo=mix(s.albedo,hazard,band);

   let label=q*.184;
   let l=abs(label+vec2f(.93,0.))-vec2f(.281,.63);
   let zero=abs(length(max(l,vec2f(0.)))-.37);
   let six=label-vec2f(.93,0.);
   let oval=abs(six-vec2f(0.,.51))-vec2f(.319,.18);
   let lower=abs(length(max(oval,vec2f(0.)))-.32);
   let stem=max(abs(six.x+.64),abs(six.y+.11)-.81);
   let cap=max(abs(six.x+.061)-.59,abs(six.y+.98));
   let glyph=min(zero,min(lower,min(stem,cap)));
   let ink=1.-smoothstep(.133-.129*px,.143+.17*px,glyph);
   let arrow=abs(abs(q.x)-16.4+abs(q.y)*.59);
   let chevron=1.-smoothstep(.55-px,.69+px,max(arrow,abs(q.y)-4.63));
   s.albedo=mix(s.albedo,white,saturate(ink+chevron)*(.95-.245*grain)*fade);
   s.albedo*=.79+.24*patina+.15*grain-.331*line*fine;
   s.metallic=.155;
   s.roughness=.64-.16*grain;
   let signal=vec3f(.075,.713,1.);
   let level=f.material.z;
   let meter=step(angle,level)*band;
   let pulse=1.-smoothstep(.28,1.17,abs(fract(time*.39)*22.-r));
   s.emission=signal*(.095*rim*tab+1.31*meter+.42*pulse*level+ink*level*.22);
 }
`;
