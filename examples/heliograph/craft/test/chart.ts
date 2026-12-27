import { camera, plane, transform } from "@crystal/geometry";
import { Renderer, worldNoiseWGSL } from "@crystal/renderer";
import { ResourceScope } from "@crystal/resources";
import { craftSurfaceWGSL, finish } from "../finish.ts";
import { ivory } from "../kit.ts";

// A 12 metre inspection plate keeps the lighting and texture footprint constant.
async function chart(
  device: GPUDevice,
  size: number,
  kind: "wing" | "hull" | "lowerWing" | "alloy" | "fin" = "wing",
) {
  const scope = new ResourceScope();
  try {
    const renderer = scope.own(
      new Renderer(device, "rgba8unorm", {
        surfaceWGSL: () => ({ functions: worldNoiseWGSL, body: craftSurfaceWGSL }),
        shadowSize: 4,
      }),
    );
    const data = plane(12, 12, ivory);
    const v = data.vertices;
    // Small tubes sweep the full UV chart in under two pixels at the far distance.
    const metric = kind === "hull" || kind === "fin" ? 1 / 12 : kind === "alloy" ? 9.843 : 1;
    const origin = kind === "hull" || kind === "fin" ? 0.5 : 0;
    for (let i = 0; i < v.length; i += 12) {
      v[i + 6] = origin + metric * v[i];
      v[i + 7] = origin + metric * v[i + 2];
    }
    const mesh = renderer.createMesh(data);
    const [variant, roughness, metallic] = finish[kind];
    const pbr = renderer.createMaterial({ variant });
    const output = scope.own(
      device.createTexture({
        size: [size, size],
        format: "rgba8unorm",
        usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC,
      }),
    );
    const read = scope.own(
      device.createBuffer({
        size: size * size * 4,
        usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST,
      }),
    );
    const encoder = device.createCommandEncoder();
    renderer.render(encoder, output.createView(), {
      width: size,
      height: size,
      msaa: false,
      shadows: false,
      camera: camera({
        position: [0, 6, 0],
        target: [0, 0, 0],
        up: [0, 0, 1],
        aspect: 1,
        fovY: Math.PI / 2,
      }),
      environment: {
        ambient: [1, 1, 1],
        sunColor: [0, 0, 0],
        skyTop: [0, 0, 0],
        skyHorizon: [0, 0, 0],
        fogDensity: 0,
      },
      batches: [
        { mesh, pbr, surface: "custom", instances: [{ model: transform(), roughness, metallic }] },
      ],
    });
    encoder.copyTextureToBuffer({ texture: output }, { buffer: read, bytesPerRow: size * 4 }, [
      size,
      size,
    ]);
    device.queue.submit([encoder.finish()]);
    await read.mapAsync(GPUMapMode.READ);
    const rgb = new Uint8Array(read.getMappedRange().slice(0));
    read.unmap();
    return function sample(x: number, z: number) {
      const i = Math.floor(((6 - x) * size) / 12) + size * Math.floor(((6 - z) * size) / 12);
      return rgb[4 * i + 1];
    };
  } finally {
    scope.destroy();
  }
}

function check(ok: boolean, message: string) {
  if (!ok) throw Error(message);
}
export async function verify() {
  const prefer = { powerPreference: "high-performance" } as const;
  let adapter = await navigator.gpu.requestAdapter(prefer);
  if (!adapter) {
    await new Promise((resolve) => setTimeout(resolve, 100));
    adapter = await navigator.gpu.requestAdapter(prefer);
  }
  if (!adapter) throw Error("No WebGPU adapter");
  const device = await adapter.requestDevice();
  try {
    device.pushErrorScope("validation");
    const near = await chart(device, 1536);
    const far = await chart(device, 192);
    const cabin = await chart(device, 1536, "hull");
    const underside = await chart(device, 1536, "lowerWing");
    const narrow = await chart(device, 192, "alloy");
    const fin = await chart(device, 768, "fin");
    const failure = await device.popErrorScope();
    if (failure) throw Error(failure.message);
    const ceramic = Array.from({ length: 96 }, (_, i) => near(2.86 + i * 0.009, 1.389));
    const range = Math.max(...ceramic) - Math.min(...ceramic);
    check(
      range >= 5 && range < 24,
      "The ceramic surface needs controlled variation without salt-and-pepper noise",
    );
    check(
      underside(5.54, -1.84) > underside(5.72, -1.84) + 45,
      "The folded tip lost its ceramic stripe",
    );
    const metal = Array.from({ length: 80 }, (_, i) => narrow(-2.33 + i * 0.063, 0.35));
    const shimmer = Math.max(...metal) - Math.min(...metal);
    check(shimmer <= 1, `Unresolved brushed metal still modulates between pixels (${shimmer})`);
    const hingeX = 12 * (Math.acos(-0.744) / (2 * Math.PI) - 0.5);
    check(
      fin(hingeX, 2.88) > fin(hingeX, 1.92) + 24,
      "The top hinge cover must interrupt the rudder seam",
    );
    const seam = cabin(1.5, -0.105);
    check(seam + 24 < cabin(1.5, -0.056), "The forward inspection fairing lost its flush joint");
    check(near(3.864, -1.61) + 54 < near(3.864, -1.778), "HR-07 marking disappeared");
    check(far(3.864, -1.61) > near(3.864, -1.61) + 35, "Small lettering aliases at a distance");
    check(near(3.512, 0.904) + 18 < near(3.512, 0.98), "Duct flange has no machined seam");
    check(
      Math.abs(near(1.942, 0.914) - near(-1.942, 0.914)) > 38,
      "The two service bays are identical",
    );
  } finally {
    device.destroy();
  }
}
