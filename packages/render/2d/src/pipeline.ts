const shader = `
@group(0) @binding(0) var atlas: texture_2d<f32>;
@group(0) @binding(1) var sampling: sampler;

struct Vertex {
  @builtin(position) position: vec4f,
  @location(0) coords: vec4f,
  @location(1) @interpolate(flat) region: vec4f,
  @location(2) @interpolate(flat) color: vec4f,
  @location(3) @interpolate(flat) stroke: vec4f,
  @location(4) @interpolate(flat) style: vec4f,
  @location(5) @interpolate(flat) clip: vec4f,
  @location(6) @interpolate(flat) size: vec2f,
  @location(7) @interpolate(flat) data: vec4f,
}

@vertex fn vs(
  @builtin(vertex_index) index: u32,
  @location(0) axes: vec4f,
  @location(1) pos: vec4f,
  @location(2) color: vec4f,
  @location(3) region: vec4f,
  @location(4) stroke: vec4f,
  @location(5) style: vec4f,
  @location(6) clip: vec4f,
  @location(7) data: vec4f,
) -> Vertex {
  let uv = vec2f(f32(index & 1u), f32(index >> 1u));
  let point = pos.xy + axes.xy * uv.x + axes.zw * uv.y;
  let screen = point * vec2f(0.5, -0.5) + 0.5;
  return Vertex(vec4f(point, 0, 1), vec4f(uv, screen), region, color, stroke, style, clip, pos.zw, data);
}

@fragment fn fs(input: Vertex) -> @location(0) vec4f {
  let local = input.coords.xy;
  let screen = input.coords.zw;
  let texel = clamp(local * input.region.zw, vec2f(0.5), input.region.zw - 0.5);
  let uv = (input.region.xy + texel) / vec2f(textureDimensions(atlas));
  let sampled = textureSample(atlas, sampling, uv);
  let texelColor = select(sampled, vec4f(1, 1, 1, sampled.a), input.style.w > 0);
  let paint = shade(texelColor, local, input.color, input.data);

  let radius = clamp(input.style.x, 0.0, min(input.size.x, input.size.y) * 0.5);
  let q = abs(local - 0.5) * input.size - input.size * 0.5 + radius;
  let distance = length(max(q, vec2f(0))) + min(max(q.x, q.y), 0.0) - radius;
  let edge = max(0.5 * fwidth(distance), 0.0001);
  let cover = select(1.0, 1.0 - smoothstep(-edge, edge, distance), radius > 0);
  let outline = select(0.0, smoothstep(-edge, edge, distance + input.style.y), input.style.y > 0);
  let pixel = mix(paint, input.stroke, outline);

  if (any(screen < input.clip.xy) || any(screen >= input.clip.zw)) { discard; }
  return vec4f(pixel.rgb, pixel.a * input.style.z * cover);
}`;

export const stride = 32;

const tint = `
fn shade(texel: vec4f, uv: vec2f, tint: vec4f, data: vec4f) -> vec4f {
  return texel * tint;
}`;

export function pipeline(
  device: GPUDevice,
  format: GPUTextureFormat,
  layout: GPUBindGroupLayout,
  shade = tint,
  customBlend?: GPUBlendState,
) {
  const module = device.createShaderModule({ label: "2d sprites", code: `${shader}\n${shade}` });
  const attributes: GPUVertexAttribute[] = Array.from({ length: stride / 4 }, (_, i) => ({
    offset: i * 16,
    shaderLocation: i,
    format: "float32x4",
  }));
  const blend: GPUBlendState = customBlend ?? {
    color: { srcFactor: "src-alpha", dstFactor: "one-minus-src-alpha" },
    alpha: { srcFactor: "one", dstFactor: "one-minus-src-alpha" },
  };
  return device.createRenderPipeline({
    label: "2d sprite batch",
    layout: device.createPipelineLayout({ bindGroupLayouts: [layout] }),
    vertex: {
      module,
      entryPoint: "vs",
      buffers: [{ arrayStride: stride * 4, stepMode: "instance", attributes }],
    },
    primitive: { topology: "triangle-strip" },
    fragment: { module, entryPoint: "fs", targets: [{ format, blend }] },
  });
}
