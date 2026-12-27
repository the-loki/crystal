import { type Frame, type IndirectMesh, Renderer } from "@crystal/renderer";
import { Memory } from "@crystal/resources";

function check(state: boolean, reason: string) {
  if (!state) throw Error(reason);
}
const identity = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);

function triangle(device: GPUDevice) {
  const heap = device.createBuffer({
    size: 24,
    usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.STORAGE,
  });
  device.queue.writeBuffer(heap, 0, new Float32Array([-1, -1, 1, -1, 0, 1]));
  let active = true,
    binds = 0,
    releases = 0;
  const mesh: IndirectMesh = {
    bounds: [0, 0, 0.5, 0, 1, 1, 0, 0],
    extra: true,
    revision: 0,
    usableOn: (d) => active && d === device,
    pull: (extra) => `
      @group(0) @binding(4) var<storage,read> points:array<vec2f>;
      fn pullInstance(slot:u32)->u32{return visible[slot];}
      fn pullVertex(slot:u32,index:u32)->Vertex{
        return Vertex(vec3f(points[index],0.5),vec3f(0,0,1),points[index],vec4f(1)${extra ? ",vec4f(1,0,0,1),1.0" : ""});
      }`,
    bind({ visible, draw }) {
      binds++;
      const args = device.createBuffer({
        size: 32,
        usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.INDIRECT,
      });
      device.queue.writeBuffer(args, 0, new Uint32Array([3, 0, 0, 0, 3, 0, 0, 0]));
      return {
        records: visible,
        heap,
        args,
        record(encoder) {
          encoder.copyBufferToBuffer(draw, 4, args, 4, 4);
          encoder.copyBufferToBuffer(draw, 24, args, 20, 4);
        },
        destroy() {
          releases++;
          args.destroy();
        },
      };
    },
    destroy() {
      heap.destroy();
      active = false;
    },
  };
  return { mesh, counts: () => [binds, releases].join(",") };
}

export async function checkIndirectMesh(device: GPUDevice) {
  const memory = new Memory(),
    format = "rgba8unorm",
    source = triangle(device);
  const img = device.createTexture({
    format,
    size: [64, 64],
    usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC,
  });
  const pixel = device.createBuffer({
    size: 4,
    usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST,
  });
  const renderer = new Renderer(device, format, {
    memory,
    motion: true,
    shadowSize: 64,
    occlusion: true,
    surfaceWGSL: "s.albedo=vec3f(0); s.emission=f.color.rgb*24.;",
  });
  const offscreen = identity.slice();
  offscreen[12] = 3;
  const instances = [
    { model: offscreen, tint: [1, 0, 0] as const },
    { model: identity, tint: [0, 1, 0] as const },
  ];
  const batch = { mesh: source.mesh, instances, surface: "custom" as const, revision: 0 };
  async function show(batches: Frame["batches"]) {
    const encoder = device.createCommandEncoder();
    renderer.render(encoder, img.createView(), {
      width: 64,
      height: 64,
      msaa: false,
      batches,
      camera: { position: [0, 0, 2], viewProjection: identity },
    });
    encoder.copyTextureToBuffer({ texture: img, origin: [32, 32] }, { buffer: pixel }, [1, 1]);
    device.queue.submit([encoder.finish()]);
    await pixel.mapAsync(GPUMapMode.READ);
    const rgba = new Uint8Array(pixel.getMappedRange()).slice();
    pixel.unmap();
    return rgba;
  }
  try {
    const first = await show([batch]);
    check(
      first[1] > 230 && first[0] < 50 && first[2] < 50,
      `Indirect draw did not select the second visible instance ${first}`,
    );
    check((await renderer.readStats()).visible === 1, "Indirect draw lost camera culling");
    const pbr = renderer.createMaterial({ alphaCutoff: 0.4 });
    await show([{ ...batch, pbr }]);
    check(source.counts() === "1,0", "Indirect draw should reuse the same storage");
    const regular = renderer.createMesh({
      vertices: new Float32Array(36),
      indices: new Uint32Array([0, 1, 2]),
    });
    await show([{ mesh: regular, instances }]);
    check(source.counts() === "1,1", "Replacing the indirect source retained its buffers");
    await show([batch]);
  } finally {
    renderer.destroy();
    source.mesh.destroy();
    img.destroy();
    pixel.destroy();
  }
  check(source.counts() === "2,2", "Destroying the renderer retained an indirect draw");
  await device.queue.onSubmittedWorkDone();
  check(memory.status().count === 0, "Frame memory leak");
}
