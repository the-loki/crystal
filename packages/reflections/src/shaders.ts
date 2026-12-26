const uniforms = /* wgsl */ `
struct Uniforms{
  vp:mat4x4f,
  inverse:mat4x4f,
  origin:vec3f, scale:f32,
  distance:f32, thickness:f32, strength:f32, roughLimit:f32,
  steps:f32, edge:f32, order:f32, skyDepth:f32,
};
`;

export function reduction(first: boolean) {
  return (
    uniforms +
    /* wgsl */ `
@group(0) @binding(0) var src:${first ? "texture_depth_2d" : "texture_2d<f32>"};
@group(0) @binding(1) var destination:texture_storage_2d<r32float,write>;
@group(0) @binding(2) var<uniform> cfg:Uniforms;
@compute @workgroup_size(8,8)
fn reduce(@builtin(global_invocation_id) id:vec3u) {
  if(any(id.xy>=textureDimensions(destination))){return;}
  var d=1.;
  for(var i=0u;i<4u;i++){
    let p=id.xy*2u+vec2u(i&1u,i>>1u);
    if(all(p<textureDimensions(src,0))){
      // A smaller key is always closer. Negation retains every reversed depth bit.
      d=min(d,textureLoad(src,p,0)${first ? "*cfg.order" : ".r"});
    }
  }
  textureStore(destination,id.xy,vec4f(d));
}
`
  );
}

const shared =
  uniforms +
  /* wgsl */ `
@group(0) @binding(0) var<uniform> cfg:Uniforms;
@group(0) @binding(1) var depth:texture_depth_2d;
@group(0) @binding(2) var materials:texture_2d<f32>;
fn normal(rg:vec2f)->vec3f{
  let p=rg*2.-1.;
  let z=1.-abs(p.x)-abs(p.y);
  let xy=p-select(vec2f(-1.),vec2f(1.),p>=vec2f(0.))*max(-z,0.);
  return normalize(vec3f(xy,z));
}
fn world(uv:vec2f,d:f32)->vec3f{
  let h=cfg.inverse*vec4f((uv-.5)*vec2f(2,-2),d,1.);
  return h.xyz/h.w;
}
`;

const traversal = /* wgsl */ `
@group(0) @binding(3) var levels:texture_2d<f32>;
@group(0) @binding(4) var hdr:texture_2d<f32>;
@group(0) @binding(5) var bounce:texture_2d<f32>;
@group(0) @binding(6) var hits:texture_storage_2d<rgba16float,write>;
@group(0) @binding(7) var filterColor:sampler;

fn screen(clip:vec4f,extent:vec2f)->vec3f{
  let p=clip.xyz/clip.w;
  return vec3f((p.xy*vec2f(.5,-.5)+.5)*extent,p.z*cfg.order);
}
fn clipBound(a:f32,b:f32)->f32{
  if(b>=0.){return 1.;}
  return max(0.,a/(a-b));
}
fn clipToFrustum(a:vec4f,b:vec4f)->vec4f{
  var t=min(clipBound(a.z,b.z),clipBound(a.w-a.z,b.w-b.z));
  t=min(t,clipBound(a.w-a.x,b.w-b.x));
  t=min(t,clipBound(a.w+a.x,b.w+b.x));
  t=min(t,clipBound(a.w-a.y,b.w-b.y));
  t=min(t,clipBound(a.w+a.y,b.w+b.y));
  return mix(a,b,t);
}

fn sampleHit(uv:vec2f,roughness:f32,span:f32)->vec3f{
  let radius=min(12.,roughness*roughness*span*.24);
  if(radius<.5){return textureSampleLevel(hdr,filterColor,uv,0.).rgb;}
  let dx=vec2f(radius,0.)/vec2f(textureDimensions(hdr));
  let dy=vec2f(0.,radius)/vec2f(textureDimensions(hdr));
  let a=textureSampleLevel(hdr,filterColor,uv+dx,0.).rgb;
  let b=textureSampleLevel(hdr,filterColor,uv-dx,0.).rgb;
  let c=textureSampleLevel(hdr,filterColor,uv+dy,0.).rgb;
  let d=textureSampleLevel(hdr,filterColor,uv-dy,0.).rgb;
  return (a+b+c+d+4.*textureSampleLevel(hdr,filterColor,uv,0.).rgb)*.125;
}

fn trace(p:vec3f,origin:vec2i,r:vec3f,roughness:f32)->vec4f{
  let extent=vec2f(textureDimensions(depth));
  let initial=cfg.vp*vec4f(p,1.);
  let toward=cfg.vp*vec4f(p+r*cfg.distance,1.);
  if(initial.w<=0.||initial.z<0.||initial.z>initial.w){return vec4f(0.);}
  let a=screen(initial,extent);
  let b=screen(clipToFrustum(initial,toward),extent);
  let line=b-a;
  let lengthPx=max(abs(line.x),abs(line.y));
  if(lengthPx<=1.5){return vec4f(0.);}
  let direction=line/lengthPx;
  let positive=select(vec2f(0.),vec2f(1.),direction.xy>vec2f(0.));
  let denom=max(abs(direction.xy),vec2f(1e-8));
  var t=1.37;
  var level=0;
  for(var i=0;i<i32(cfg.steps);i++){
    let at=a+direction*t;
    if(t>=lengthPx||any(at.xy<vec2f(0))||any(at.xy>=extent)){break;}
    let size=f32(1u<<u32(level));
    let cell=floor(at.xy/size);
    let wall=(cell+positive)*size;
    let dt=select(vec2f(1e20),abs(wall-at.xy)/denom,abs(direction.xy)>vec2f(1e-8));
    let end=min(lengthPx,t+min(dt.x,dt.y));
    let zEnd=a.z+direction.z*end;
    let pixel=vec2i(cell);
    if(level>0){
      let nearest=textureLoad(levels,pixel,level-1).r;
      if(max(at.z,zEnd)>=nearest){
        level--;
        continue;
      }
    }else if(any(pixel!=origin)){
      let surface=textureLoad(depth,pixel,0);
      let key=surface*cfg.order;
      if(surface!=cfg.skyDepth&&max(at.z,zEnd)>=key){
        let uv=(cell+.5)/extent;
        let front=world(uv,surface);
        let closest=min(at.z,zEnd);
        if(closest<=key||distance(front,world(uv,closest*cfg.order))<cfg.thickness){
          let mat=textureLoad(materials,pixel,0);
          let facing=dot(-r,normal(mat.xy));
          if(facing<=.015||mat.a<.5){return vec4f(0.);}
          let edge=min(uv,1.-uv);
          let fade=smoothstep(0.,cfg.edge,min(edge.x,edge.y));
          let range=1.-smoothstep(.78,1.,distance(front,p)/cfg.distance);
          let confidence=fade*range*smoothstep(.015,.22,facing)*smoothstep(1.37,4.,t);
          let sampleAt=(a.xy+direction.xy*((t+end)*.5))/extent;
          return vec4f(sampleHit(sampleAt,roughness,t),confidence);
        }
      }
    }
    level=min(level+1,i32(textureNumLevels(levels)));
    t=end+.002;
  }
  return vec4f(0.);
}
`;

export const reflectSource =
  shared +
  traversal +
  /* wgsl */ `
fn tracePixel(pixel:vec2i)->vec4f{
  let material=textureLoad(materials,pixel,0);
  if(material.a<.5||material.b>=cfg.roughLimit){return vec4f(0.);}
  let d=textureLoad(depth,pixel,0);
  if(d==cfg.skyDepth){return vec4f(0.);}
  let uv=(vec2f(pixel)+.5)/vec2f(textureDimensions(depth));
  let p=world(uv,d);
  let n=normal(material.xy);
  let z=cfg.inverse[2];
  let v=normalize(select(cfg.origin-p,-z.xyz*cfg.order,abs(z.w)<1e-10));
  let nv=saturate(dot(n,v));
  if(nv<=.01){return vec4f(0.);}
  let r=reflect(-v,n);
  let hit=trace(p+n*min(.02,cfg.thickness*.08),pixel,r,material.b);
  if(hit.a<=0.){return vec4f(0.);}
  let incoming=textureLoad(bounce,pixel,0);
  let f0=incoming.a;
  let fresnel=f0+(max(f0,1.-material.b)-f0)*pow(1.-nv,5.);
  let fade=1.-smoothstep(cfg.roughLimit*.55,cfg.roughLimit,material.b);
  let weight=hit.a*cfg.strength*fade;
  let previous=min(incoming.rgb*fresnel,textureLoad(hdr,pixel,0).rgb);
  let delta=(hit.rgb*fresnel-previous)*weight;
  return vec4f(clamp(delta,vec3f(-65504.),vec3f(65504.)),weight);
}

@compute @workgroup_size(8,8)
fn reflections(@builtin(global_invocation_id) id:vec3u){
  if(any(id.xy>=textureDimensions(hits))){return;}
  textureStore(hits,id.xy,tracePixel(vec2i(id.xy)*i32(cfg.scale)));
}
`;

export const blendSource =
  shared +
  /* wgsl */ `
@group(0) @binding(3) var hits:texture_2d<f32>;
@vertex fn tri(@builtin(vertex_index) i:u32)->@builtin(position) vec4f{
  return vec4f(vec2f(f32((i<<1u)&2u),f32(i&2u))*2.-1.,0.,1.);
}
@fragment fn blend(@builtin(position) pos:vec4f)->@location(0) vec4f{
  let p=vec2i(pos.xy);
  if(cfg.scale<1.5){return vec4f(textureLoad(hits,p,0).rgb,0.);}
  let mat=textureLoad(materials,p,0);
  if(mat.a<.5||mat.b>=cfg.roughLimit){return vec4f(0.);}
  let center=textureLoad(depth,p,0);
  if(center==cfg.skyDepth){return vec4f(0.);}
  let depthScale=select(max(.0001,1.-center),center,cfg.order<0.);
  let n=normal(mat.xy);
  let values=vec2f(p)/cfg.scale;
  let f=fract(values);
  let base=vec2i(values);
  let end=vec2i(textureDimensions(hits))-1;
  var sum=vec3f(0.);
  var total=0.;
  for(var i=0;i<4;i++){
    let offset=vec2i(i&1,i>>1);
    let weights=select(1.-f,f,offset==vec2i(1));
    let pixel=min(base+offset,end);
    let q=pixel*2;
    let sampleMat=textureLoad(materials,q,0);
    let d=textureLoad(depth,q,0);
    if(d==cfg.skyDepth){continue;}
    let diff=abs(center-d);
    let similar=saturate(dot(n,normal(sampleMat.xy)));
    let norm=similar*similar;
    let depthWeight=1./(1.+diff*40./depthScale);
    let w=weights.x*weights.y*norm*norm*depthWeight*sampleMat.a;
    sum+=textureLoad(hits,pixel,0).rgb*w;
    total+=w;
  }
  return vec4f(sum/max(total,.15),0.);
}
`;
