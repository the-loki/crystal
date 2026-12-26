export const maxShells = 8;
const sparks = 136;
export const instancesPerShell = sparks * 8 + 9;
export const fireworkShader = /* wgsl */ `
struct Shell{
  center:vec4f,
  tint:vec4f,
  style:vec4f,
}
struct Scene{
  camera:mat4x4f,
  size:vec4f,
  shells:array<Shell,${maxShells}>,
}
@group(0) @binding(0) var<uniform> scene:Scene;

struct Strip{
  @builtin(position) clip:vec4f,
  @location(0) local:vec4f,
  @location(1) color:vec4f,
  @location(2) noise:vec2f,
}
fn skip()->Strip{
  return Strip(vec4f(-2,-2,0,1),vec4f(0),vec4f(0),vec2f(0));
}
fn strip(i:u32,a:vec3f,b:vec3f,r:f32,color:vec3f,kind:f32,noise:vec2f)->Strip {
  let p=scene.camera*vec4f(a,1);
  let q=scene.camera*vec4f(b,1);
  if(min(p.w,q.w)<=0.01){return skip();}
  let screen=scene.size.xy*0.5;
  let d=(q.xy/q.w-p.xy/p.w)*screen;
  let len=length(d);
  let axis=select(vec2f(1,0),d/max(len,1e-5),len>1e-5);
  let corner=array<vec2f,6>(vec2f(0,-1),vec2f(1,-1),vec2f(1,1),vec2f(0,-1),vec2f(1,1),vec2f(0,1))[i];
  let xy=vec2f(mix(-r,len+r,corner.x),corner.y*r);
  let offset=axis*xy.x+vec2f(-axis.y,axis.x)*xy.y;
  let clip=vec4f(p.xy+offset*p.w/screen,mix(p.z,q.z*p.w/q.w,corner.x),p.w);
  return Strip(clip,vec4f(xy,len,r),vec4f(color,kind),noise);
}

fn random(i:f32)->f32{
  let x=fract(i*.1031);
  let p=x*(x+33.33);
  return fract(2.*p*p);
}

fn arc(s:Shell,v:vec3f,t:f32)->vec3f{
  let travel=1.-exp(-2.32*t);
  let drift=vec3f(.048,-mix(.118,.222,s.style.y),.013)*t*t;
  return s.center.xyz+s.tint.w*(v*travel+drift);
}

fn launch(s:Shell,t:f32)->vec3f{
  return s.center.xyz+s.tint.w*vec3f(t*.105,t*(.73-1.5*t),t*.04);
}

fn rocket(i:u32,s:Shell,part:u32,scale:f32)->Strip{
  let t=s.center.w;
  if(t<-.86||t>.19){return skip();}
  let at=min(t,0.)-.033*f32(part);
  let glow=(1.-smoothstep(-.01,.19,t))*exp(-.41*f32(part));
  let color=vec3f(2.2,.82,.18)*glow;
  return strip(i,launch(s,at),launch(s,at-.04),2.8*scale,color,1.,vec2f(0));
}

fn halo(i:u32,s:Shell,scale:f32)->Strip{
  let t=s.center.w;
  if(t<-.86||t>2.){return skip();}
  let p=launch(s,min(t,0.));
  let pulse=exp(-abs(t)*10.);
  let veil=.35*exp(-1.38*abs(t));
  let color=mix(s.tint.rgb,vec3f(1.,.695,.34),.43);
  let radius=scale*select(122.+54.*t,15.,t<-.025);
  return strip(i,p,p,radius,color*(veil+3.2*pulse),2.,vec2f(0));
}

@vertex fn expand(@builtin(vertex_index) i:u32,@builtin(instance_index) instance:u32)->Strip{
  let local=instance%${instancesPerShell}u;
  let s=scene.shells[instance/${instancesPerShell}u];
  let scale=clamp(scene.size.y/690.,.55,4.)*scene.size.z;
  if(local==${sparks * 8 + 8}u){return halo(i,s,scale);}
  let id=local/8u;
  let part=local%8u;
  if(id==${sparks}u){return rocket(i,s,part,scale);}
  let age=s.center.w;
  let seed=s.style.x+f32(id);
  let f=random(seed+1.);
  let g=random(seed+132.13);
  let willow=s.style.y;
  let life=1.05+.96*g+.43*willow;
  let tail=.34+.34*f+.43*willow;
  let t=age-select(f32(part)-1.,0.,part==0u)*tail/7.;
  if(t<=0.||age>life||age<0.){return skip();}
  let inner=id>=96u;
  let u=select((f32(id)+.5)/96.,(f32(id)-95.5)/40.,inner);
  let y=u*2.-1.;
  let horizontal=sqrt(max(1.-y*y,0.));
  let angle=f32(id)*2.399963+s.style.x+f*.092;
  let speed=(.83+.26*g)*select(1.,.51,inner);
  let direction=vec3f(cos(angle)*horizontal,y,sin(angle)*horizontal)*speed;
  let head=arc(s,direction,t);
  let back=arc(s,direction,max(0.,t-tail/7.));
  let fade=(1.-smoothstep(.48*life,life,age))*smoothstep(0.,.078,t);
  let flicker=.67+.33*sin(28.*age+50.*f);
  let hot=vec3f(1.,.61,.17);
  let hue=mix(s.tint.rgb,hot,select(.07*f,.78,inner));
  let body=mix(hue,vec3f(1.,.77,.45),.014+.085*g);
  if(part==0u){
    return strip(i,head,head,scale*(3.5+1.9*f),body*fade*(2.6+4.*flicker),0.,vec2f(0));
  }
  let phase=(age-t)/tail;
  let glow=fade*exp(-phase*(3.3-willow))*(.42+.58*g);
  let color=mix(hue,hot,phase*.4)*glow*1.85;
  return strip(i,head,back,scale*(2.6-1.1*phase),color,1.,vec2f(f*36.+t*102.,phase));
}

@fragment fn radiance(v:Strip)->@location(0) vec4f{
  let uv=v.local.xy;
  let x=uv.x-clamp(uv.x,0.,v.local.z);
  let rr=dot(vec2f(x,uv.y),vec2f(x,uv.y))/(v.local.w*v.local.w);
  let kind=v.color.w;
  var weight=exp(-12.*rr)+.069*exp(-3.8*rr);
  if(kind>1.5){
    weight=.36*exp(-6.*rr)+.71*exp(-100.*rr);
  }else if(kind>.5){
    let glitter=.58+.42*pow(abs(sin(v.noise.x-uv.x*.9)),10.);
    weight*=mix(.97,glitter,saturate(v.noise.y*2.7));
  }
  return vec4f(v.color.rgb*weight,0);
}
`;
