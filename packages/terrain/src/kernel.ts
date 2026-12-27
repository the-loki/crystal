export interface TerrainField {
  /** Lower and upper elevation in local metres. */
  readonly bounds: readonly [number, number];
  /** Define fn terrain(p:vec2f, pitch:f32) -> TerrainPoint. */
  readonly wgsl: string;
  readonly binding?: { layout: GPUBindGroupLayout; group: GPUBindGroup };
}

const kernel = /* wgsl */ `
struct TerrainPoint {
  height:f32,
  normal:vec3f,
  uv:vec2f,
  color:vec3f,
}
struct Grid {
  cell:vec2f,
  fraction:vec2f,
  pitch:f32,
  hasParent:f32,
  heights:vec2f,
}
@group(0) @binding(0) var<uniform> grid:Grid;
@group(0) @binding(1) var<storage,read_write> positions:array<vec4f>;
override width:u32;
override terrainOriginX:f32;
override terrainOriginZ:f32;

@compute @workgroup_size(8,8)
fn buildRing(@builtin(global_invocation_id) id:vec3u) {
  if(any(id.xy>vec2u(width))){return;}
  let r=f32(width)*0.5;
  let q=vec2f(id.xy)-vec2f(r);
  let d=abs(q-grid.fraction);
  let t=grid.hasParent*smoothstep(0.64*r,r-1.0,max(d.x,d.y));
  let index=grid.cell+q;
  // Snap odd grid coordinates to the preceding even coordinate, including negatives.
  let parent=2.0*floor(index*0.5);
  let p=(index+(parent-index)*t)*grid.pitch+vec2f(terrainOriginX,terrainOriginZ);
  let v=terrain(p,grid.pitch*(1.+t));
  let h=clamp(v.height,grid.heights.x,grid.heights.y);
  let i=(id.y*(width+1u)+id.x)*3u;
  positions[i]=vec4f(p.x,h,p.y,v.normal.x);
  positions[i+1u]=vec4f(v.normal.yz,v.uv);
  positions[i+2u]=vec4f(v.color,1.);
}`;

export function ringPipeline(
  device: GPUDevice,
  field: TerrainField,
  segments: number,
  origin: readonly [number, number],
) {
  const visibility = GPUShaderStage.COMPUTE;
  const layout = device.createBindGroupLayout({
    label: "Terrain generation",
    entries: [
      { binding: 0, visibility, buffer: { type: "uniform" } },
      { binding: 1, visibility, buffer: { type: "storage" } },
    ],
  });
  const bindings = field.binding ? [layout, field.binding.layout] : [layout];
  const pipeline = device.createComputePipeline({
    label: "Build terrain clipmap",
    layout: device.createPipelineLayout({ bindGroupLayouts: bindings }),
    compute: {
      module: device.createShaderModule({
        label: "Terrain surface kernel",
        code: `${kernel}\n${field.wgsl}`,
      }),
      entryPoint: "buildRing",
      constants: { width: segments, terrainOriginX: origin[0], terrainOriginZ: origin[1] },
    },
  });
  return { layout, pipeline };
}
