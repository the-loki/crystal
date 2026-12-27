export const terrainFunctions = /* wgsl */ `
struct Soil {
 reflectance:vec3f,
 slope:vec2f,
 roughness:f32,
}
fn soilMap(p:vec2f,dx:vec2f,dy:vec2f,tile:vec2f,scale:f32)->Soil{
 let uv=tile*.5+.03125+fract(p/scale)*.4375;
 let du=dx*(.4375/scale);
 let dv=dy*(.4375/scale);
 let albedo=textureSampleGrad(albedoMap,materialSampler,uv,du,dv).rgb;
 let detail=textureSampleGrad(tangentMap,materialSampler,uv,du,dv).rgb;
 return Soil(albedo,detail.xy*2.-1.,detail.z);
}

fn erosion(q:vec2f,dx:vec2f,dy:vec2f,side:f32)->vec3f {
 return textureSampleGrad(packedMap,materialSampler,q/side,dx/side,dy/side).rgb*2.-1.;
}

fn leeSlope(q:vec2f,footprint:f32,weathered:f32,drift:f32)->vec3f {
   let dir=vec2f(.8575,.5145);
   let w=vec2f(dot(q,dir),dot(q,vec2f(-dir.y,dir.x)));
   let swell=worldNoise(w*vec2f(.029,.063));
   let broad=worldNoise(w*vec2f(.112,.048)+swell);
   let mark=worldNoise(w*vec2f(.45,.21)+broad);
   let shear=w.x+weathered*13.35+swell*4.21+broad*1.08+mark*.24;
   let zone=smoothstep(.19,.74,broad+.22*weathered);
   let ripple=shear*7.86+.14*w.y+zone*4.3;
   let blown=(.092*cos(ripple)+.034*sin(1.91*ripple+.48))*(1.-smoothstep(.042,.313,footprint));
   let ripple2=shear*16.4+w.y*.16+drift*11.;
   let grains=.085*cos(ripple2)*(1.-smoothstep(.027,.145,footprint));
   let slope=mix(blown,grains,zone)*smoothstep(.06,.72,mark+drift*.29);
   return vec3f((dir+vec2f(.18,-.43)*(swell-.5))*slope,(.58*broad+.24*mark+.18*swell)-.5);
}

fn earth(s:Surface,w:vec3f,dx:vec3f,dy:vec3f)->Surface{
 var soil=s;
 let q=w.xz;
 let footprint=max(length(dx),length(dy));
 let mask=virtualSampleGrad(.5+q/32768.,dx.xz/32768.,dy.xz/32768.);
 let deposits=worldNoise(q*.00128);
 let veins=worldNoise(q*.0071+deposits);
 let fleck=worldNoise(q*.0628+veins);
 let aridity=worldNoise(q*.000202);
 let low=erosion(q+vec2f(w.y*.41,-w.y*.37),dx.xz,dy.xz,2968.);
 let rot=mat2x2f(.8,-.6,.6,.8);
 let high=erosion(rot*(q+vec2f(.059*w.y,.163*w.y)),rot*dx.xz,rot*dy.xz,419.);
 let grit=erosion(q,dx.xz,dy.xz,66.);
 let chip=low.b*.44+high.b*.38+grit.b*.22;
 let stratum=w.y+4.*veins+67.*deposits+chip*.9;
 let seam=sin(stratum*.063)+.68*sin(stratum*.197)+.48*sin(stratum*.68)*(1.-smoothstep(1.,4.2,footprint));
 let pale=smoothstep(.31,.764,aridity*.62+.33*veins+seam*.119+.16*chip);
 let red=vec3f(.283,.102,.051);
 let buff=vec3f(.53,.376,.256);
 let rock=mix(red,buff,pale);
 let salt=1.-smoothstep(2.,13.,w.y+7.*(veins-.5)+1.7*fleck+chip*1.5);
 let dunes=smoothstep(8100.,12340.,q.y)*smoothstep(6800.,10740.,q.x);
 let pit=1.-smoothstep(1990.,2770.,distance(q,vec2f(-8620.,-5350.)));
 let rugged=saturate(mask.b*1.4+(1.-s.normal.y)*1.62+chip*.25);
 let apron=smoothstep(60.,125.,distance(q,vec2f(2048.,8480.)));
 let gradient=s.normal.y+.127*(fleck-.5)+.083*(veins-.5)-.15*chip-.05*mask.b;
 let cliff=(1.-smoothstep(.5,1.04,gradient))*(1.-.93*dunes);
 let fine=1.-smoothstep(.12,.4,footprint);
 let wind=mix(.28*aridity+.28*veins+.36*(1.-mask.b),1.,dunes);
 let dust=mix(vec3f(.225,.134,.093),vec3f(.538,.314,.184),wind);
 let chalk=mix(vec3f(.368,.313,.254),vec3f(.791,.718,.595),deposits);
 let runoff=saturate((mask.a-.5)*1.8+(mask.g-.5)*1.6-.5*chip);
 let valley=mix(dust,rock*.62,runoff);
 let stone=mix(rock*.83,vec3f(.13,.09,.082),.55*mask.b+pit*.3);
 var color=mix(valley,stone,cliff);
 let shale=smoothstep(.12,.93,veins+chip*.19+.11*seam)*smoothstep(.3,.85,mask.b*1.1+cliff*.7);
 color=mix(color,vec3f(.093,.071,.062),shale*.78);
 // Bands are broken by gullies and disappear under the pale alluvium.
 let gully=smoothstep(.13,.84,mask.a+.42*chip-.2*deposits);
 let stain=worldNoise(q*.0024+vec2f(deposits,veins)*.41);
 let scarp=smoothstep(21.,157.,w.y)*(1.-smoothstep(900.,1660.,w.y))*(1.-dunes)*(1.-pit);
 let ledge=smoothstep(.56,1.45,seam+gully*.48);
 let exposedRock=mix(vec3f(.183,.057,.032),vec3f(.591,.324,.164),.69*stain+.27*ledge);
 color=mix(color,exposedRock,scarp*(.27+.38*cliff+.13*stain));
 color*=1.+scarp*(.47*(gully-.55)+.26*(stain-.52)-.14*ledge);
 color=mix(color,chalk,salt);
 let fade=apron*(1.-.76*dunes)*(1.-salt*.55);
 color*=(1.+.56*chip*fade);
 let dry=(.39+.49*rugged)*fade;
 let undulate=low.rg*.38+transpose(rot)*high.rg*.41+grit.rg*.29;
 var relief=vec3f(undulate.x,0.,undulate.y)*dry;
 var rough=.902;
 if(fine>.001 && cliff<1.){
    let tile=select(vec2f(1.,0.),vec2f(0.,1.),salt>.31||runoff>.52);
    let a=soilMap(q,dx.xz,dy.xz,tile,6.5);
    let b=soilMap(q,dx.xz,dy.xz,vec2f(1.),3.7);
    let k=smoothstep(.38,.84,wind+.92*(fleck-.48))*(1.-salt);
    let detail=mix(dot(a.reflectance,vec3f(.9,3.,.82)),dot(b.reflectance,vec3f(2.,4.,2.)),k);
    let d=fine*(1.-cliff);
    color*=mix(1.,detail,d);
    rough=mix(rough,max(.765,mix(a.roughness,b.roughness,k)),d);
    relief+=d*vec3f(mix(a.slope.x,b.slope.x,k),0.,-mix(a.slope.y,b.slope.y,k));
 }
 let exposed=cliff*(1.-smoothstep(1.05,3.6,footprint));
 if(exposed>.001){
    let fold=5.*deposits+1.3*veins+chip*.25+fleck*.29;
    let seamNoise=vec2f(veins*8.+fleck*.35,fold);
    let faceX=soilMap(vec2f(w.z,-w.y)+seamNoise,vec2f(dx.z,-dx.y),vec2f(dy.z,-dy.y),vec2f(0.),34.);
    let faceZ=soilMap(vec2f(w.x,-w.y)+seamNoise,vec2f(dx.x,-dx.y),vec2f(dy.x,-dy.y),vec2f(0.),34.);
    let weight=smoothstep(-.24,.24,abs(s.normal.x)-abs(s.normal.z));
    let wall=mix(faceZ.reflectance,faceX.reflectance,weight);
    let detail=clamp(dot(wall,vec3f(2.2,4.93,2.2)),.245,1.89);
    color*=mix(1.,detail,exposed*.64);
    relief+=.6*exposed*mix(vec3f(faceZ.slope,0.),vec3f(0.,faceX.slope.yx),weight);
 }
 if(dunes>.001){
    let windform=leeSlope(q,footprint,veins,deposits);
    let leeward=saturate(.53+.7*chip+1.36*dot(s.normal.xz,vec2f(.8575,.5145)));
    let crimson=mix(vec3f(.417,.179,.072),vec3f(.736,.451,.264),leeward);
    let stained=mix(dust,crimson,.71)*(1.+windform.z*.219);
    color=mix(color,stained,dunes*.84);
    relief=mix(relief*.62,relief,dunes*.11)+vec3f(windform.x,0.,windform.y)*dunes;
    rough=mix(rough,.914,dunes);
 }
 let limestone=smoothstep(1350.,2160.,w.y+(2.*pale-1.)*167.+chip*206.);
 let wadi=smoothstep(.08,.77,mask.g*.76+mask.a*.51);
 let gray=vec3f(.22,.222,.24)*(.64+.62*wadi+.48*chip);
 color=mix(color,gray,limestone*.83);
 let paleBand=smoothstep(.63,.98,s.normal.y+.21*chip);
 color=mix(color,vec3f(.719,.764,.821),smoothstep(1950.,2380.,w.y+chip*320.+67.*veins)*paleBand*.83);
 let scatter=1.+(deposits-.5)*.25+(veins-.5)*.22+(fleck-.5)*.16;
 let wet=1.-smoothstep(-.67,.54,w.y+fleck*.13);
 let ao=mask.r*(1.-.33*runoff);
 soil.albedo=color*scatter*mix(.49,1.,ao)*(1.-.67*wet);
 soil.emission=vec3f(0.);
 soil.occlusion=ao;
 relief-=s.normal*dot(s.normal,relief);
 soil.normal=unit(s.normal+relief*.917*(1.-.69*wet));
 soil.metallic=0.;
 soil.roughness=mix(rough,.27,wet);
 return soil;
}
`;

export const stoneSurfaceWGSL = /* wgsl */ `
if(materialVariant()==1101u || materialVariant()==1102u) {
  let wash=worldNoise(p*.28);
  let streak=worldNoise(p*1.83+wash);
  let iron=sin(f.world.y*.63+2.71*wash+.4*streak);
  let grain=worldNoise(p*18.2);
  let salt=1.-smoothstep(1.,11.,f.world.y+wash*.92+4.*(streak-.5));
  let frost=smoothstep(1640.,2180.,f.world.y+wash*173.);
  let bed=mix(vec3f(.464,.247,.126),vec3f(.649,.59,.486),salt);
  let talc=mix(bed,vec3f(.576,.604,.661),smoothstep(1110.,1900.,f.world.y));
  let slope=smoothstep(.17,.94,s.normal.y+.24*(streak-.5));
  let dust=clamp(slope*(.19+.37*wash+frost*.44)+.06+.076*grain-.086*iron,.04,.87);
  let ore=s.albedo*(1.26+.28*wash+iron*.16);
  let reflectance=clamp(dot(s.albedo,vec3f(2.,3.7,1.)),.37,1.48);
  let coat=talc*reflectance*(.74+.26*grain);
  s.albedo=mix(ore,coat,dust);
  s.occlusion=mix(s.occlusion,1.,.24);
  s.roughness=mix(max(.69,s.roughness),.94,dust);
  let wet=1.-smoothstep(-.21,.43,f.world.y);
  s.albedo*=1.-wet*.59;
  s.roughness=mix(s.roughness,.269,wet);
  return s;
}
`;

export const terrainBody = /* wgsl */ `
if(materialVariant()==1103u){
 let w=f.world;
 let dx=worldDx;
 let dy=worldDy;
 let reach=max(length(dx),length(dy));
 let q=vec2f(w.x-.59*w.z,w.y);
 let slope=smoothstep(.36,.94,s.normal.y);
 let a=worldNoise(q*.008);
 let b=worldNoise(q*.069+2.*a);
 let wear=worldNoise(q*.32+b);
 let tide=w.y+4.*a+1.17*b+.48*wear;
 let depth=tide+.022*w.x-.034*w.z;
 let fold=sin(depth*.056)+.52*sin(depth*.294+1.9)+.33*sin(depth*.93);
 let drips=worldNoise(q*vec2f(.055,.004)+.23*a);
 let stain=worldNoise(q*vec2f(.23,.023)+.16*drips);
 let mineral=smoothstep(.37,1.59,fold+.42*a-.71*b+.46*drips);
 let fine=1.-smoothstep(.31,2.,reach);
 let joint=worldNoise(q*vec2f(.18,.019)+a*.8);
 let crack=1.-smoothstep(.013,.081,abs(joint-.47));
 let stripe=mix(vec3f(.252,.095,.046),vec3f(.504,.224,.112),min(1.,.52*mineral+.31*b+.35*drips));
 let bed=mix(stripe,vec3f(.695,.441,.26),max(.68*slope,.45*smoothstep(.54,.93,a+.19*fold)));
 let shift=vec2f(.87*a+.07*b,b*.25+.049*wear);
 let faceX=soilMap(vec2f(w.z,-w.y)+shift,vec2f(dx.z,-dx.y),vec2f(dy.z,-dy.y),vec2f(0.),43.);
 let faceZ=soilMap(vec2f(w.x,-w.y)+shift,vec2f(dx.x,-dx.y),vec2f(dy.x,-dy.y),vec2f(0.),43.);
 let mixX=smoothstep(-.2,.2,abs(s.normal.x)-abs(s.normal.z));
 let rock=mix(faceZ.reflectance,faceX.reflectance,mixX);
 let scale=clamp(dot(rock,vec3f(2.2,4.93,2.2)),.25,1.65);
 let relief=mix(vec3f(faceZ.slope,0.),vec3f(0.,faceX.slope.yx),mixX);
 let brine=(1.-smoothstep(1.,10.,tide))*(1.-smoothstep(2.,10.,w.y));
 let salt=1.-smoothstep(.5,3.,abs(w.y+.88*b-2.8));
 s.albedo=mix(bed,vec3f(.752,.625,.507),.68*salt)*(.67+.19*wear+.17*a+.32*b);
 s.albedo*=mix(1.,scale,.7)*(1.-.26*crack*fine)*(1.-.53*brine)*(.58+.5*drips+.25*stain);
 let normal=s.normal;
 s.normal=unit(normal+.66*(relief-normal*dot(normal,relief)));
 let crevice=pow(1.-smoothstep(-.25,.84,normal.y),2.);
 s.occlusion=1.-.36*crevice;
 s.albedo*=1.-.23*crevice-.14*crack*fine;
 s.metallic=0.;
 s.roughness=.89-.52*brine;
 return s;
}
if(materialVariant()==1100u){
 return earth(s,f.world,worldDx,worldDy);
}
`;
