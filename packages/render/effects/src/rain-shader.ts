export const rainShader = /* wgsl */ `
struct Params{
 air: vec4f,
 observer: vec4f,
 shape: vec4f,
 ids: vec4u,
 phases: array<vec4f,8>,
}
struct Vertex{
 position: vec4f,
 normalUv: vec4f,
 color: vec4f,
}
@group(0) @binding(0) var<uniform> scene:Params;
@group(0) @binding(1) var<storage,read_write> vertices:array<Vertex>;

fn scatter(i:u32)->vec4f{
 var v=vec4u(i)*vec4u(214013,134775813,1103515245,1140671485)+vec4u(2147483,89123,13849,2531011);
 v=(v^(v>>vec4u(16u)))*vec4u(2246822519u);
 v=(v^(v>>vec4u(13u)))*vec4u(3266489917u);
 return vec4f(v>>vec4u(8u))*(1./16777216.);
}
fn corner(p:vec3f,u:f32,v:f32,style:vec4f)->Vertex{
 return Vertex(vec4f(p,0.),vec4f(1.,0.,u,v),style);
}
@compute @workgroup_size(64)
fn streaks(@builtin(global_invocation_id) id:vec3u){
 let i=id.x;
 if(i>=scene.ids.x){return;}
 let random=scatter(i^scene.ids.y);
 let phase=scene.phases[i%8u];
 let radius=scene.shape.x;
 let center=(fract(random.xyz+phase.xyz)*2.-1.)*radius;
 let d=length(center);
 let motion=scene.air.xyz*phase.w-scene.observer.xyz;
 let travel=motion*(scene.shape.y*(.68+.32*random.w));
 let line=travel*(.5*min(1.,scene.shape.z/max(.00001,length(travel))));
 let side=cross(motion,-center);
 let width=scene.shape.w*(.69+.71*random.w)*max(1.7,d);
 let rim=side*(width/max(.0001,length(side)));
 let fade=smoothstep(.5,2.2,d)*(1.-smoothstep(.72*radius,radius,d));
 let intensity=scene.observer.w*fade*(.26+.74*random.w*random.w);
 let style=vec4f(intensity,random.w,1.,phase.w);
 let first=i*4u;
 vertices[first]=corner(center-line-rim,-1.,-1.,style);
 vertices[first+1u]=corner(center-line+rim,1.,-1.,style);
 vertices[first+2u]=corner(center+line-rim,-1.,1.,style);
 vertices[first+3u]=corner(center+line+rim,1.,1.,style);
}
`;
