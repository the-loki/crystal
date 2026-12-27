function source(tangents: boolean) {
  return /* wgsl */ `
struct Bind {
  position:vec3f, ab:u32,
  normal:vec3f, cd:u32,
  weights:vec4f,
  ${tangents ? "tangent:vec4f," : ""}
}
@group(0) @binding(0) var<storage,read> vertices:array<Bind>;
@group(0) @binding(1) var<storage,read> palette:array<mat4x4f>;
@group(0) @binding(2) var<storage,read_write> result:array<f32>;
${tangents ? "@group(0) @binding(3) var<storage,read_write> detail:array<f32>;" : ""}

fn unit(v:vec3f,fallback:vec3f)->vec3f {
  let d=dot(v,v);
  if(d<=1e-30){return fallback;}
  return v*inverseSqrt(d);
}

@compute @workgroup_size(64)
fn skin(@builtin(global_invocation_id) invocation:vec3u) {
  let i=invocation.x;
  if(i>=arrayLength(&vertices)){return;}
  let v=vertices[i];
  let m=palette[v.ab&65535u]*v.weights.x+palette[v.ab>>16u]*v.weights.y
       +palette[v.cd&65535u]*v.weights.z+palette[v.cd>>16u]*v.weights.w;
  let a=m[0].xyz;
  let b=m[1].xyz;
  let c=m[2].xyz;
  let adj=mat3x3f(cross(b,c),cross(c,a),cross(a,b));
  let handedness=select(1.0,-1.0,dot(a,adj[0])<0.0);
  let normal=unit((adj*v.normal)*handedness,v.normal);
  let position=(m*vec4f(v.position,1.0)).xyz;
  let dst=i*12u;
  result[dst]=position.x;
  result[dst+1]=position.y;
  result[dst+2]=position.z;
  result[dst+3]=normal.x;
  result[dst+4]=normal.y;
  result[dst+5]=normal.z;
  ${
    tangents
      ? `
  let t=unit(mat3x3f(a,b,c)*v.tangent.xyz,v.tangent.xyz);
  let offset=i*5u;
  detail[offset]=t.x;
  detail[offset+1]=t.y;
  detail[offset+2]=t.z;
  detail[offset+3]=v.tangent.w*handedness;`
      : ""
  }
}
`;
}

const cache = new WeakMap<GPUDevice, Map<boolean, GPUComputePipeline>>();

export function pipeline(device: GPUDevice, tangents: boolean) {
  const entries = cache.get(device) ?? new Map<boolean, GPUComputePipeline>();
  const existing = entries.get(tangents);
  if (existing) return existing;
  const module = device.createShaderModule({ label: "GLB skinning", code: source(tangents) });
  const program = device.createComputePipeline({
    label: "GLB skinning",
    layout: "auto",
    compute: { module, entryPoint: "skin" },
  });
  entries.set(tangents, program);
  cache.set(device, entries);
  return program;
}
