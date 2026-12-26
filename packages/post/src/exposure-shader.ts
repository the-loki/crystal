export const gridLimit = 512;
export const binCount = 64;
export const histogramBytes = 2 * binCount * 4;
export const stateBytes = histogramBytes + 32;
export const controlBytes = 48;

export const metering = /* wgsl */ `
const bins = ${binCount}u;
const limit = ${gridLimit}u;
const units = 4096.0;
struct Meter {
  counts: array<atomic<u32>, bins>,
  fractions: array<atomic<u32>, bins>,
  multiplier: f32,
  exposure: f32,
  desired: f32,
  logLuminance: f32,
  preExposure: f32,
  samples: u32,
  epoch: u32,
  frames: u32,
}
struct Controls {
  limits: vec4f,
  response: vec4f,
  display: vec4f,
}
@group(0) @binding(0) var<storage,read_write> meter: Meter;
@group(0) @binding(1) var<uniform> settings: Controls;
@group(0) @binding(2) var scene: texture_2d<f32>;
var<workgroup> counts: array<atomic<u32>, bins>;
var<workgroup> fractions: array<atomic<u32>, bins>;

@compute @workgroup_size(8,8)
fn histogram(@builtin(global_invocation_id) gid: vec3u, @builtin(local_invocation_index) lane: u32) {
  let full = textureDimensions(scene);
  let size = min(full, vec2u(limit));
  if (all(gid.xy < size)) {
    // One fixed low-discrepancy offset per cell avoids aliasing with repeating textures.
    let index = gid.x + size.x * gid.y;
    let phase = (index * vec2u(0xc13fa9a9u, 0x91e10da5u)) >> vec2u(24u);
    let uv = (vec2f(gid.xy) + (vec2f(phase) + 0.5) / 256.0) / vec2f(size);
    let texel = min(vec2u(uv * vec2f(full)), full - 1u);
    let rgb = textureLoad(scene, texel, 0).rgb;
    let y = dot(rgb, vec3f(0.2126,0.7152,0.0722)) / settings.response.y;
    let scaled = clamp(2.0 * (log2(max(y, 1.0/65536.0)) + 16.0), 0.0, f32(bins));
    // The full 512 x 512 grid fits in u32 even if one bucket holds every sample.
    let quantized = u32(round(scaled * units));
    let i = min(quantized / u32(units), bins-1u);
    atomicAdd(&counts[i], 1u);
    atomicAdd(&fractions[i], quantized - i * u32(units));
  }
  workgroupBarrier();
  let n = atomicLoad(&counts[lane]);
  if (n > 0u) {
    atomicAdd(&meter.counts[lane], n);
    atomicAdd(&meter.fractions[lane], atomicLoad(&fractions[lane]));
  }
}

var<workgroup> buckets: array<vec2u, bins>;

fn trimmedLogMean(total: u32) -> f32 {
  let window = settings.limits.xy * f32(total);
  var sum = 0.0;
  var start = 0.0;
  for (var i=0u; i < bins; i++) {
    let n = f32(buckets[i].x);
    let weight = min(start + n, window.y) - max(start, window.x);
    if (weight > 0.0) {
      let fraction = f32(buckets[i].y) / (units * n);
      sum += weight * ((f32(i) + fraction) * 0.5 - 16.0);
    }
    start += n;
  }
  return sum / (window.y - window.x);
}

@compute @workgroup_size(bins)
fn adapt(@builtin(local_invocation_index) lane: u32) {
  buckets[lane] = vec2u(atomicLoad(&meter.counts[lane]), atomicLoad(&meter.fractions[lane]));
  workgroupBarrier();
  if (lane != 0u) { return; }
  var total = 0u;
  for(var i=0u; i < bins; i++) {
    total += buckets[i].x;
  }
  let mean = trimmedLogMean(total);
  let goal = clamp(settings.response.x * exp2(-mean), settings.limits.z, settings.limits.w);
  let epoch = u32(settings.display.y);
  var current = meter.exposure;
  let factor = select(settings.response.w, settings.response.z, goal > current);
  if (meter.epoch != epoch) {
    current = goal;
  } else if (factor > 0.0 && goal != current) {
    current = exp2(mix(log2(current), log2(goal), factor));
  }
  meter.multiplier = current * settings.display.x / settings.response.y;
  meter.exposure = current;
  meter.desired = goal;
  meter.logLuminance = mean;
  meter.preExposure = settings.response.y;
  meter.samples = total;
  meter.epoch = epoch;
  meter.frames += 1u;
}
`;
