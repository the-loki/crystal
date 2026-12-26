import type { Environment } from "@crystal/renderer";
export const sunset: Environment = {
  sunDirection: [0.741, 0.594, -0.29],
  sunColor: [3.135, 1.842, 0.774],
  ambient: [0.335, 0.375, 0.522],
  skyTop: [0.012, 0.165, 0.294],
  skyHorizon: [1.183, 0.467, 0.196],
  fogColor: [0.164, 0.298, 0.381],
  fogDensity: 0.0087,
  exposure: 1.0,
  shadowCenter: [0.134, 3.4, -1.5],
  shadowRadius: 22.34,
  shadowBias: 0.000293,
};

export const clouds = /* wgsl */ `
 let night=1.-smoothstep(.16,.71,frame.horizon.r);
 let y=max(0.0,direction.y);
 let d=direction.xz/max(.105,direction.y+.081);
 var p=d*vec2f(1.55,4.1)+vec2f(.007*frame.eye.w,2);
 var cloud=0.0;
 var amp=.54;
 for(var i=0;i<5;i++){
   let q=floor(p);
   let r=fract(p);
   let f=r*r*(3.-2.*r);
   let k=q.x+q.y*57.;
   let n=fract(sin(k+vec4f(0.,1.,57.,58.))*43758.54531);
   cloud+=amp*mix(mix(n.x,n.y,f.x),mix(n.z,n.w,f.x),f.y);
   p=vec2f(2.02*p.x-.35*p.y,.35*p.x+2.02*p.y)+8.;
   amp*=.48;
 }
 let sun=normalize(vec3f(-.015,.181,-1.));
 let dist=length(sun-direction);
 let horizon=mix(frame.horizon.rgb,frame.zenith.rgb,smoothstep(-.06,.29,y));
 let band=1.0-smoothstep(.02,.42,y);
 let warm=mix(mix(vec3f(.37,.376,.402),vec3f(1.21,.568,.237),band),vec3f(.093,.193,.286),night);
 var color=mix(horizon,warm, .80*smoothstep(.49,.77,cloud)*smoothstep(.001,.083,y));
 let glow=exp(-dist*4.8)*.61+exp(-dist*21.)*.56;
 color+=mix(vec3f(1.35,.467,.102),vec3f(.147,.296,.526),night)*glow;
 let point=direction.xy/(abs(direction.z)+.01)*257.;
 let flicker=dot(floor(point),vec2f(67.2,133.51));
 let star=smoothstep(.984,.996,fract(sin(flicker)*39611.513));
 let speck=1.-smoothstep(.012,.163,length(fract(point)-.5));
 color+=star*night*speck*(.65+.25*sin(frame.eye.w+flicker))*smoothstep(.08,.246,y)*vec3f(.83,.91,1.);
 color+=mix(vec3f(4.,2.42,1.13),vec3f(1.35,1.83,2.364),night)*(1.-smoothstep(.029,.0303,dist));
 return color;
`;

export const water = /* wgsl */ `
 let q=frame.camera*vec4f(f.world,1.);
 let screen=vec2f(.5,-.5)*q.xy/q.w+.5;
 let night=1.-smoothstep(.16,.71,frame.horizon.r);
 let st=f.world.xz;
 let detail=select(4u,5u,distance(f.world,frame.eye.xyz)<22.);
 let ripples=virtualSample(st/74.+.5,detail).rg-.5;
 let a=noise(st*vec2f(.92,6.6)+vec2f(time*.143,.252*time));
 let b=noise(st*vec2f(3.86,27.)+vec2f(-.257*time,.46*time));
 let c=noise(st*vec2f(1.37,3.37)+vec2f(-.089*time,.233*time));
 let wave=.18*ripples.r+.52*(a-.5)+.38*(b-.5)+.73*(c-.5);
 let offset=vec2f((b-.5)*.009+.003*ripples.y,wave*.038);
 let reflectUV=clamp(screen+offset,vec2f(.005),vec2f(.995));
 let reflection=textureSampleLevel(albedoMap,mapSampler,reflectUV,0.).rgb;
 let depth=smoothstep(.22,.86,screen.y);
 let tint=mix(vec3f(.019,.093,.096),vec3f(.012,.148,.163),depth);
 let ray=normalize(frame.eye.xyz-f.world);
 let fresnel=pow(1.-abs(ray.y),3.);
 let sun=normalize(vec3f(-.015,.181,-1.));
 let ripple=normalize(vec3f((b-.5)*.063,1.,wave*.13));
 let glitter=pow(saturate(dot(reflect(-ray,ripple),sun)),738.);
 let chroma=mix(tint*(.408+.132*wave)*mix(1.,.129,night),reflection*vec3f(.685,.875,.958),.337+.52*fresnel);
 s.normal=ripple;
 s.albedo=vec3f(0);
 s.metallic=1.;
 s.occlusion=0.;
 s.roughness=1.;
 s.emission=chroma+glitter*mix(vec3f(1.2,.51,.137),vec3f(.48,.734,1.),night);
`;

export const moonlight: Environment = {
  ...sunset,
  sunDirection: [-0.145, 0.452, -0.881],
  sunColor: [0.289, 0.486, 0.896],
  ambient: [0.056, 0.105, 0.248],
  skyTop: [0.002, 0.012, 0.057],
  skyHorizon: [0.079, 0.182, 0.382],
  fogColor: [0.029, 0.096, 0.198],
  fogDensity: 0.0117,
  exposure: 1,
};
