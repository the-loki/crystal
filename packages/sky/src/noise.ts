export const noise = /* wgsl */ `
@group(0) @binding(0) var result:texture_storage_3d<rgba8unorm,write>;

fn hash(c:vec3i,n:i32)->vec3f {
  let cell=vec3u((c+vec3i(n))%vec3i(n));
  var x=cell*vec3u(1664525u,1013904223u,747796405u)+vec3u(908731u);
  x=(x^(x.yzx>>vec3u(13u)))*vec3u(2246822519u);
  x=(x^(x.zxy>>vec3u(16u)))*vec3u(3266489917u);
  return vec3f(x>>vec3u(8u))*(1./16777216.);
}

fn layer(origin:vec3i,f:vec2f,cells:i32)->f32{
  let a=hash(origin,cells).x;
  let b=hash(origin+vec3i(1,0,0),cells).x;
  let c=hash(origin+vec3i(0,1,0),cells).x;
  let d=hash(origin+vec3i(1,1,0),cells).x;
  return mix(mix(a,b,f.x),mix(c,d,f.x),f.y);
}

fn lattice(p:vec3f,n:i32)->f32{
  let a=p*f32(n);
  let cell=vec3i(floor(a));
  let u=fract(a);
  let f=u*u*u*(u*(u*6.-15.)+10.);
  return mix(layer(cell,f.xy,n),layer(cell+vec3i(0,0,1),f.xy,n),f.z);
}

fn billows(p:vec3f,n:i32)->f32{
  let a=p*f32(n);
  let cell=vec3i(floor(a));
  let local=fract(a);
  var best=1.;
  for(var z=-1;z<=1;z++){
    for(var y=-1;y<=1;y++){
      for(var x=-1;x<=1;x++){
        let q=vec3i(x,y,z);
        let d=vec3f(q)+hash(cell+q,n)*.9+.05-local;
        best=min(best,dot(d,d));
      }
    }
  }
  return 1.-sqrt(best);
}

@compute @workgroup_size(4,4,4)
fn build(@builtin(global_invocation_id) id:vec3u){
  let size=textureDimensions(result);
  if(any(id>=size)){return;}
  let p=(vec3f(id)+.5)/vec3f(size);
  let base=.6*lattice(p,5)+.28*lattice(p,10)+.12*lattice(p,20);
  let small=.63*lattice(p,17)+.37*lattice(p,32);
  textureStore(result,id,vec4f(base,billows(p,6),billows(p,13),small));
}
`;
