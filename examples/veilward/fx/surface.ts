export const combatSurfaceWGSL = /* wgsl */ `
if(materialVariant()>=650u && materialVariant()<700u){
 let kind=i32(floor(uv.x*.25));
 let p=vec2f(fract(uv.x*.25)*8.-1.,uv.y);
 let d=dot(p,p);
 var core=exp2(-56.*p.y*p.y);
 var glow=exp2(-6.*p.y*p.y);
 if(kind==1){
  core=exp2(-46.*d);
  glow=exp2(-5.*d)*(1.-smoothstep(.48,1.,d));
 }
 if(kind==2){
  let x=abs(p.x);
  let y=abs(p.y);
  core=(exp2(-83.*x)+exp2(-104.*y))*(1.-smoothstep(.05,.94,d));
  glow=exp2(-17.*d);
 }
 if(kind==6){
  let shape=abs(p.x+.23*p.y)+abs(p.y)*(.78+.37*p.x);
  core=.118*(1.-smoothstep(.52,.61,shape));
  glow=1.-smoothstep(.62,.89,shape);
 }
 let strength=f.color.a;
 let light=core+.34*glow;
 let tint=mix(f.color.rgb,vec3f(1.),.39*core*saturate(strength-.36));
 s.albedo=vec3f(0.);
 s.emission=tint*(strength*(1.39+3.88*core));
 s.opacity=saturate(light*min(1.,strength*2.5))*.82;
 s.roughness=1.;
 s.metallic=1.;
 s.occlusion=0.;
 if(kind==3){
  let edge=.5-.5*p.y;
  let u=.5+.5*p.x;
  let fibers=noise(vec2f(u*6.+time*3.,edge*44.));
  let cut=abs(edge-.136+fibers*.025);
  let line=exp2(-92.*cut);
  let sheen=exp2(-5.7*edge);
  let fringe=1.-smoothstep(.12,.73+.22*fibers,edge);
  s.opacity=saturate((.28*fringe+.716*sheen+.441*line)*strength);
  s.emission=tint*(.58+2.291*sheen+1.83*line+.28*fibers);
 }
 if(kind==6){
  s.opacity=glow*min(1.,strength*3.);
  s.emission=tint*strength*select(.18,1.2,p.x>0.);
 }
 if(kind==7){
   let split=abs(p.y+.083*(noise(f.world.xz*19.)-.5));
   let crack=1.-smoothstep(.15,.29,split);
   let charred=1.-smoothstep(.41,.96,split);
   s.opacity=charred*min(.92,strength*7.);
   s.emission=tint*crack*strength*1.53;
 }
 if(kind==8){
  let angle=length(vec2f(p.x*.672,p.y));
  let streak=noise(vec2f(f.world.y*131.,time*14.));
  let line=exp2(-19.*abs(.77-angle));
  s.opacity=(.25+.27*line)*strength*(.62+.47*streak)*(1.-smoothstep(.79,1.,angle))*(1.-smoothstep(.78,1.,abs(p.x)));
  s.emission=f.color.rgb*(1.2+1.9*line+.39*streak);
 }
 if(kind==9){
  let edge=max(abs(p.x),abs(p.y));
  s.opacity=saturate(strength*1.4);
  s.emission=tint*strength*(.77+1.27*smoothstep(.55,1.,edge));
 }
 if(kind==10){
  let r=.5+.5*p.y;
  let u=.5+.5*p.x;
  let a=abs(fract(u*12.)-.5);
  let tooth=abs(fract(u*72.)-.5);
  let gate=smoothstep(.024,.064,a);
  let tick=(1.-smoothstep(.04,.14,tooth))*(1.-smoothstep(.042,.079,abs(r-.817)));
  let rim=1.-smoothstep(.009,.025,abs(r-.94));
  let arc=(1.-smoothstep(.007,.023,abs(r-.687)))*smoothstep(.11,.23,a);
  let inner=(1.-smoothstep(.004,.023,abs(r-.128)))*smoothstep(.22,.33,a);
  let eye=abs(r-.52)+a*1.33;
  let gem=1.-smoothstep(.089,.128,eye);
  let cell=1.-smoothstep(.016,.043,abs(eye-.294));
  let fret=abs(r-.255-.54*a);
  let key=(1.-smoothstep(.008,.038,fret))*smoothstep(.14,.24,a);
  let mark=max(gem,max(cell,key));
  let lit=max(mark,max(rim,max(tick*gate,max(inner,arc))));
  let aura=exp2(-12.*abs(.858-r))*.39+.28*exp2(-4.9*eye);
  s.opacity=saturate((lit*.93+aura)*strength);
  s.emission=mix(f.color.rgb,vec3f(1.,.642,.126),max(mark,tick))*(1.07+lit*1.87+gem*1.6);
 }
 if(kind==13){
   let flash=exp2(-711.*p.y*p.y);
   let corona=exp2(-14.*p.y*p.y);
   s.opacity=saturate(strength*(flash+.109*corona));
   s.emission=strength*(mix(f.color.rgb,vec3f(.86,.921,1.),.81*flash)*(.68+4.3*flash+.91*corona));
 }
 if(kind==12){
   let age=strength-1.;
   let front=1.-.918*(1.-age)*(1.-age);
   let spray=noise(f.world.xz*17.+age*1.84);
   let radius=length(p)*1.09+(spray-.5)*.031;
   let wave=exp2(-2394.*(radius-front)*(radius-front));
   let wake=exp2(-6346.*(radius-.889*front)*(radius-.889*front));
   let wash=exp2(-243.*(radius-front)*(radius-front));
   let gain=pow(saturate(1.-age),1.37);
   let crest=max(wake*.65,wave);
   s.opacity=saturate((crest+.218*wash)*gain*2.1);
   s.emission=mix(f.color.rgb,vec3f(.76,.931,1.),.71*wake)*gain*(.65+crest*3.11+wash*spray);
 }
 if(kind==11){
  let v=.5+.5*p.y;
  let u=.5+.5*p.x;
  let wash=noise(vec2f(33.*u+time,2.7*v));
  let ridge=exp2(-53.*abs(v-.063));
  let hem=exp2(-68.*abs(v-.913));
  let glint=exp2(-12.*u);
  let filigree=exp2(-93.*abs(v-.672+.24*u-.057*wash));
  let veil=exp2(-4.9*v)*(.51+.72*wash);
  let tail=1.-smoothstep(.43,1.,u);
  s.opacity=saturate(strength*tail*(ridge+.47*veil+.77*hem+.076*wash+.43*glint+.36*filigree));
  s.emission=mix(f.color.rgb,vec3f(1.,.632,.133),hem)*(1.37+ridge*4.7+hem*3.01+veil*1.46+glint*2.31);
 }
 if(kind==4 || kind==5){
  let r=.5+.5*p.y;
  let u=.5+.5*p.x;
  let count=select(12.,5.,kind==5);
  let marked=abs(fract(u*count)-.5);
  let pulse=.5+.5*cos(time*11.1-u*6.28318);
  let rim=1.-smoothstep(.004,.024,abs(r-.982));
  let tick=(1.-smoothstep(.018,.068,marked))*(1.-smoothstep(.009,.042,abs(r-.906)));
  let arrow=(1.-smoothstep(.004,.021,abs(r-.817-.219*marked)))*(1.-smoothstep(.06,.379,marked));
  let arc=(1.-smoothstep(.001,.009,abs(r-.867)))*smoothstep(.16,.23,marked);
  let meet=1.-smoothstep(.006,.031,abs(r-strength*.952));
  let symbol=max(max(arrow,arc),max(tick,rim));
  let edge=select(0.,(1.-smoothstep(.004,.017,min(u,1.-u)))*r,kind==5);
  let charge=(.3+.48*strength+.053*pulse);
  let aura=exp2(-40.*abs(r-.936));
  let lit=saturate(symbol+edge+meet*.79);
  s.opacity=.027+charge*(.03+.62*lit+.18*aura);
  s.emission=mix(f.color.rgb,vec3f(1.,.32,.08),tick*.51)*(1.17+1.64*lit+.57*charge);
 }
}
`;
