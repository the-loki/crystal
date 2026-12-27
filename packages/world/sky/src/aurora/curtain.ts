const shared = /* wgsl */ `
struct Polar {
 observer:vec4f,
 magnetic:vec4f,
}
@group(0) @binding(0) var<uniform> polar:Polar;
const extent=vec2f(1120.,680.);
const corner=vec2f(-560.,-92.);
`;

// Draw folded arcs of incoming particle flux on the tangent plane in kilometres.
export const fluxShader =
  shared +
  /* wgsl */ `
@group(0) @binding(1) var field:texture_storage_2d<rgba8unorm,write>;

fn salt(p:vec2f)->f32{
 var q=fract(p.xyx*vec3f(.1031,.103,.0973));
 q+=dot(q,q.yzx+33.33);
 return fract((q.x+q.y)*q.z);
}

fn gradient(p:vec2f)->f32{
 let i=floor(p);
 let f=fract(p);
 let a=f*f*(3.-2.*f);
 let s=mix(salt(i),salt(i+vec2f(1,0)),a.x);
 let e=mix(salt(i+vec2f(0,1)),salt(i+1.),a.x);
 return mix(s,e,a.y);
}

fn arc(p:vec2f,t:f32)->vec4f{
 var q=p;
 q.y-=42.*sin(.016*p.x-.95*t)+27.*sin(.028*p.x+.76*t);
 q.x+=36.*sin(.043*q.y+.009*p.x+t);
 q.x+=9.*sin(.068*p.y+.06*q.x-t);
 q.y-=16.*sin(.051*q.x-1.11*t)+4.5*sin(.133*q.x+1.2*t);
 let r=q+vec2f(-t*22.,.7*t);
 q.y+=19.*(gradient(.044*r)-.5)+4.*(gradient(.126*r)-.5);
 let broad=.082*exp(-.0013*q.y*q.y);
 let fine=exp(-.044*q.y*q.y);
 let edge=.6*exp(-.087*(q.y+8.)*(q.y+8.));
 let narrow=.3*exp(-.043*(q.y-19.)*(q.y-19.));
 let pulse=gradient(r*.012);
 let ripple=gradient(vec2f(r.x*.25-q.y*.16,t*2.));
 let beams=.16+1.31*ripple*ripple+.34*gradient(vec2f(.793*r.x,t*1.32));
 let fall=.78+.47*sin(.031*p.x+.009*p.y-t+2.*pulse);
 let core=(fine+edge+narrow)*beams*(.25+1.19*pulse*pulse)*fall;
 return vec4f(core,broad*3.1,pulse,core*gradient(r*.086));
}

@compute @workgroup_size(8,8)
fn seed(@builtin(global_invocation_id) id:vec3u){
 let size=textureDimensions(field);
 if(any(id.xy>=size)){return;}
 let uv=(vec2f(id.xy)+.5)/vec2f(size);
 let p=uv*extent+corner-vec2f(0,polar.magnetic.w);
 let t=polar.observer.w*.097;
 let a=arc(p,t);
 let b=arc(vec2f(91.-p.x,p.y-128.-.18*p.x),3.-t*.58);
 let far=arc(vec2f(102.+.74*p.x,p.y-272.+.31*p.x),.44*t+9.);
 let v=a+.57*b+.36*far;
 let fade=smoothstep(0.,.135,min(uv.x,1.-uv.x))*smoothstep(0.,.095,min(uv.y,1.-uv.y));
 textureStore(field,id.xy,vec4f(v.rg*fade,mix(a.b,b.b,step(a.r,b.r)),v.a*fade));
}
`;

// Integrate emission through concentric shells. Denser quadrature near
// the lower rim keeps the thin violet edge continuous at grazing angles.
export const curtainShader =
  shared +
  /* wgsl */ `
@group(0) @binding(1) var field:texture_2d<f32>;
@group(0) @binding(2) var linear:sampler;
@group(0) @binding(3) var radiance:texture_storage_2d<rgba16float,write>;

fn rangeToShell(b:f32,alt:f32,h:f32)->f32{
 let gap=(h-alt)*(12720.+h+alt);
 return gap/(b+sqrt(b*b+gap));
}
fn spectrum(field:vec4f,h:f32)->vec3f{
 let base=93.+22.*field.b;
 let u=h-base;
 let veil=field.g*.16;
 let low=smoothstep(-6.,2.,u);
 let green=exp(-max(u,0.)*.035)*low;
 let red=exp(-.000175*(u-121.)*(u-121.));
 let violet=exp(-.041*(u+2.)*(u+2.));
 let blue=smoothstep(-2.,19.,u)*exp(-u*.013);
 let flux=field.r+veil;
 return vec3f(.183,.024,.122)*red*(field.r+.30*field.g)+
        vec3f(.05,1.53,.49)*green*flux+
        vec3f(.60,.08,1.0)*violet*(field.r+.76*field.a)+
        vec3f(.023,.26,.514)*blue*(flux+.37*field.a);
}

@compute @workgroup_size(8,8)
fn integrate(@builtin(global_invocation_id) id:vec3u){
 let size=textureDimensions(radiance);
 if(any(id.xy>=size)){return;}
 let uv=(vec2f(id.xy)+.5)/vec2f(size);
 let azimuth=(uv.x-.5)*6.2831853;
 let theta=(1.-uv.y)*1.5707963;
 let y=sin(theta);
 let dir=vec2f(cos(azimuth),sin(azimuth))*cos(theta);
 let axis=polar.magnetic.xy;
 let east=vec2f(axis.y,axis.x);
 let north=vec2f(axis.x,-axis.y);
 let ray=vec2f(dot(dir,east),dot(dir,north));
 let eye=polar.observer.xyz;
 let plane=vec2f(dot(eye.xz,east),dot(eye.xz,north));
 let b=(6360.+eye.y)*y;
 let steps=polar.magnetic.z;
 var sum=vec3f(0.);
 if(y>.002&&ray.y>-.42){
   var t=rangeToShell(b,eye.y,84.);
   for(var i=0u;i<u32(steps);i++){
     let u=f32(i+1u)/steps;
     let h=84.+u*(46.+u*207.);
     let next=rangeToShell(b,eye.y,h);
     let midpoint=h-(23.+207.*u)/steps;
     let drift=vec2f(-.044,.166)*(midpoint-110.);
     let at=plane+ray*((t+next)*.5)-drift;
     let slope=(ray*(next-t)-vec2f(-.044,.166)*(46.+414.*u)/steps)/extent;
     let footprint=length(slope*vec2f(textureDimensions(field)));
     let lod=max(0.,log2(.32*footprint));
     let center=(at-corner)/extent;
     let a=textureSampleLevel(field,linear,center-.25*slope,lod);
     let b1=textureSampleLevel(field,linear,center+.25*slope,lod);
     let layer=.5*(a+b1);
     sum+=spectrum(layer,midpoint)*(next-t);
     t=next;
   }
 }
 let rgb=sum*.0043*exp(-.068/max(y,.01));
 textureStore(radiance,id.xy,vec4f(rgb,1.));
}
`;
