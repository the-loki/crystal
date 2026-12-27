// The frame is flush with the sill. Curtains and the wall behind them sit at
// different depths so they slide past each other as the aircraft banks.
export const panes = /* wgsl */ `
if(tag==6.){
 let face=floor(tile.y*.38);
 let cell=vec2f(q.x/3.17+face*.317,q.y/5.24);
 let aperture=vec2f(fract(cell.x),(fract(cell.y)-.26)*1.825);
 let room=floor(cell)+vec2f(3.539,.821)*face;
 let wing=hash(vec2f(face,floor(cell.y*.127)));
 let owner=hash(room+13.062);
 let seed=hash(room*2.51+19.64);
 let trim=1.-smoothstep(.28,1.23,w);
 let focus=1.-smoothstep(.61,2.81,w);
 let look=unit(frame.eye.xyz-f.world);
 let facing=max(abs(dot(f.normal,look)),.117);
 let ray=vec2f(dot(along,look),look.y)/facing;
 let inside=aperture-ray*mix(.27,.84,owner);
 let back=smoothstep(.0,.144,min(inside.x,1.-inside.x));
 let shade=mix(vec3f(.083,.116,.132),vec3f(.176,.154,.107),wing);
 let plaster=mix(shade,vec3f(.317,.224,.137),smoothstep(.31,.97,seed));
 let niche=smoothstep(.04,.16,min(inside.y,.93-inside.y));
 let bounce=.184+.48*back+.28*niche+.079*drip;
 let drape=aperture-ray*.082;
 let folded=step(.33,owner)*(1.-smoothstep(.01,.125,drape.y-.23-.39*seed));
 let linen=mix(vec3f(.397,.263,.134),vec3f(.213,.317,.286),step(.54,wing));
 let pleat=sin(drape.x*42.41+.717*sin(drape.y*6.37))*.21*mid;
 let panel=mix(plaster*bounce,linen*(.75+pleat),folded);
 let glare=mix(vec3f(.034,.076,.085),vec3f(.263,.222,.137),wing);
 let shadow=smoothstep(.0,.22,1.-aperture.y);
 let glass=mix(glare,panel,.62+.31*seed)*(.51+.36*shadow);
 let shutter=smoothstep(.76,.87,owner+.071*broad);
 let slots=.77+.18*sin(q.y*29.71)*fine;
 let jamb=(1.-smoothstep(.022,.036+.19*w,min(aperture.x,1.-aperture.x)))*trim;
 let bar=(1.-smoothstep(.013,.022+.158*w,abs(aperture.y-.713)))*trim;
 let repaired=mix(vec3f(.114,.201,.174),vec3f(.511,.219,.074),step(.55,seed));
 let cracked=smoothstep(.786,.917,seed+.291*crust-.221*salt)*trim;
 let sash=vec3f(.294,.253,.178)*(.677+.417*stain);
 let unlit=mix(glass,repaired*slots,shutter)*(.84+.23*crust+.16*grain);
 s.albedo=mix(vec3f(.126,.154,.139),unlit,focus);
 s.albedo=mix(s.albedo,sash,saturate(jamb+bar));
 s.roughness=.164+.21*stain+.226*cracked+.181*shutter;
 s.metallic=.471-.143*cracked-.18*shutter;
 s.occlusion=.83+.11*bounce-.16*cracked;
 s.normal=unit(mix(s.normal,f.normal,.89-.49*shutter));
 s.coat=.23*(1.-shutter);
 s.coatRoughness=.21;
 let daylight=smoothstep(.147,1.89,length(frame.radiance.rgb));
 let lamp=step(.833,hash(room*1.814+3.761))*(1.-shutter);
 let warm=mix(vec3f(1.,.436,.193),vec3f(.321,.638,.88),step(.716,seed));
 let cuts=saturate(1.-jamb-bar-.43*cracked);
 let glow=warm*(.07+.128*owner)*lamp*(.57+.37*folded)*cuts;
 s.emission=mix(mix(vec3f(.014,.008,.004),glow,focus),vec3f(.003,.006,.009)*(.29+.73*seed),daylight);
}
`;
