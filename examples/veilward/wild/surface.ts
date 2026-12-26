export const wildSurfaceWGSL = /* wgsl */ `
if(materialVariant()>=750u && materialVariant()<800u){
 let kind=materialVariant();
 if(kind==750u){
  let crest=noise(p*.291+time*.073);
  let stream=noise(p*vec2f(1.87,2.74)+vec2f(.411,-.765)*time+crest);
  let ridge=noise(p*vec2f(5.93,4.18)+time*.571+stream*.3);
  let caustic=abs(sin(p.x*4.121+p.y*1.927-stream*5.+time*1.66));
  let glint=pow(caustic,17.)*crest*ridge;
  s.albedo=mix(vec3f(.003,.034,.047),vec3f(.019,.168,.176),crest);
  s.emission=vec3f(.008,.052,.058)*glint;
  s.metallic=.23;s.roughness=.063+ridge*.087;
  s.normal=unit(vec3f((ridge-.5)*.18+(crest-.5)*.118,1.,(stream-.5)*.149));
  s.coat=.84;s.coatRoughness=.117;
 }else if(kind==751u){
  let v=uv.y;
  let eddy=noise(p*1.23+vec2f(.163,-.38)*time);
  let crest=noise(p*4.74+vec2f(time*.73,eddy*1.458));
  let fizz=noise(p*23.11+crest*2.31+time*1.083);
  let fleck=noise(p*64.86+fizz*.54+time*1.161);
  let curl=sin(uv.x*12.566+time*.816+v*2.971+crest*3.112);
  let arc=fract(v*5.731-time*.611+eddy*.53+crest*.227+fizz*.068);
  let surf=(1.-smoothstep(.013,.197,abs(arc-.5)))*smoothstep(.339,.622,fizz+.163*curl);
  let jet=(1.-smoothstep(.08,.73,v))*(.58+.614*crest-.192*curl);
  let holes=smoothstep(.218,.536,.357*crest+.183*eddy+.34*fizz+.262*fleck);
  s.normal=unit(s.normal+vec3f(crest-.5,0.,fizz-.5)*.651);
  s.albedo=mix(vec3f(.129,.316,.321),vec3f(.79,.974,.984),fizz*.6+crest*.4);
  s.roughness=.311;
  s.emission=s.albedo*.217;
  s.opacity=(1.-smoothstep(.53,.961,v))*saturate((jet+surf*.287+pow(crest,3.)*.597)*holes+pow(fleck,7.)*.489);
 }else if(kind==752u){
  let v=uv.y;
  let drift=p*.341+vec2f(-time*.181,-time*.273);
  let puff=noise(drift);
  let spray=noise(vec2f(p.x+f.world.z*.553,f.world.y-time*1.991)*2.133+puff*.63);
  let mist=noise(p*9.33+spray+time*.633);
  let speck=noise(p*36.845+spray+time);
  s.albedo=vec3f(.497,.796,.861);
  s.emission=vec3f(.144,.233,.263);
  s.roughness=.681;
  let soft=1.-smoothstep(.11,.926,v+.246*(mist-.5));
  let pulse=smoothstep(.224,.68,puff*.459+spray*.383+mist*.214);
  let edge=1.-smoothstep(.23,.495,abs(uv.x-.5));
  let grazing=smoothstep(.06,.521,abs(dot(unit(f.normal),unit(frame.eye.xyz-f.world))));
  s.opacity=edge*grazing*soft*((.21+.247*mist+.641*spray)*pulse+.456*pow(speck,6.));
 }else if(kind==753u){
  let groove=noise(vec2f(f.world.x+f.world.z,f.world.y*.313)*.631);
  let moss=smoothstep(.047,.778,s.normal.y+groove*.171);
  s.albedo=mix(vec3f(.057,.086,.099),vec3f(.023,.097,.056),moss);
  s.albedo*=.371+.713*groove;
  s.roughness=.764;s.metallic=.018;
 }else if(kind==754u){
  let screen=vec2f(f.world.x+f.world.z*.897,f.world.y);
  let strata=noise(screen*vec2f(.247,1.464)+noise(p*.38));
  let cracks=noise(screen*vec2f(1.178,.097)+strata*.22);
  let damp=smoothstep(.219,.767,cracks+strata*.21);
  let moss=smoothstep(.431,.934,s.normal.y+cracks*.53);
  s.albedo=mix(s.albedo*vec3f(.49,.671,.844),vec3f(.036,.099,.023)*(.163+.967*strata),moss);
  s.albedo*=.976-.41*damp;
  s.roughness=.647-.367*damp;
  s.coat=damp*.464;s.coatRoughness=.21;
  s.metallic=.051;
 }else if(kind==755u){
  let axis=vec2f(f.world.z*.57+f.world.x,f.world.y);
  let cracks=noise(axis*vec2f(1.49,.32)+noise(p*.26));
  let band=noise(axis*vec2f(.58,3.872)+cracks*.36);
  let drip=noise(axis*vec2f(6.841,.58)+band*.219);
  let up=smoothstep(.137,.734,s.normal.y+cracks*.317);
  s.albedo=mix(s.albedo*vec3f(.489,.777,.879),vec3f(.035,.098,.019),up*.79);
  s.albedo*=.343+drip*.353+band*.484;
  s.roughness=.466-.243*cracks+.157*up;
  s.coat=.521*(1.-up);s.coatRoughness=.137;
  s.metallic=.043;
 }else if(kind==756u){
  let runoff=noise(vec2f(p.x*.811+f.world.z,f.world.y*.241)*3.684);
  let wet=saturate(.441+runoff*.557-s.normal.y*.151+smoothstep(15.,21.,-f.world.y)*.62);
  s.albedo*=vec3f(.576,.802,.791)*(1.-.31*wet);
  s.metallic=.041;
  s.roughness=mix(.631,.166,wet);
  s.coat=.538*wet;s.coatRoughness=.133;
 }else if(kind==757u){
  let furrow=noise(uv*vec2f(51.,8.313)+noise(p*1.3)*1.711);
  let fiber=noise(uv*vec2f(219.,41.92)+furrow*1.821);
  let stain=noise(p*4.112);
  let moss=smoothstep(.439,.821,s.normal.y+stain*.661);
  s.albedo=mix(f.color.rgb,vec3f(.041,.078,.018),moss)*(.377+.768*furrow+.279*fiber);
  s.normal=unit(s.normal+vec3f(furrow-.5,fiber-.5,.5-stain)*.198);
  s.roughness=.419+.174*furrow;
  s.metallic=.026;s.coat=.144;s.coatRoughness=.231;
 }
}
`;
