import { readPixels, submitCommands } from "@crystal/gpu";
import { type Batch, type Frame, Renderer } from "@crystal/renderer";
import { Memory } from "@crystal/resources";
import { openVirtualMesh } from "@crystal/streaming/virtual";
import { poster } from "./virtual.ts";

function check(pass: boolean, message: string) {
  if (!pass) throw Error(message);
}
function transform(x = 0, z = 0, width = 1, height = 1) {
  return new Float32Array([width, 0, 0, 0, 0, height, 0, 0, 0, 0, 1, 0, x, 0, z, 1]);
}
const camera = { position: [0, 0, 1] as const, viewProjection: transform() };
async function scene(device: GPUDevice, source = poster()) {
  const memory = new Memory();
  const renderer = new Renderer(device, "rgba8unorm", {
    memory,
    shadowSize: 64,
    occlusion: true,
    surfaceWGSL: "s.albedo=vec3f(0);s.emission=f.color.rgb*4.;",
  });
  const { manifest, read } = source;
  const mesh = await openVirtualMesh(device, manifest, read, {
    memory,
    errorPixels: 1,
    shadowErrorPixels: 0.01,
  });
  const panel = renderer.createMesh({
    vertices: new Float32Array(
      [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ].flatMap(([x, y]) => [x, y, 0, 0, 0, 1, 0, 0, 1, 1, 1, 1]),
    ),
    indices: new Uint32Array([0, 1, 2, 0, 2, 3]),
  });
  const wall: Batch = {
    mesh: panel,
    instances: [{ model: transform(-0.25, 0.8, 0.75) }],
    occluder: true,
    castShadow: false,
  };
  const subject: Batch = {
    mesh,
    instances: [{ model: transform(0, 0, 0.75, 0.225) }],
    surface: "custom",
  };
  async function paint(settings: Partial<Frame> = {}) {
    const frame: Frame = {
      camera,
      width: 128,
      height: 128,
      batches: [wall, subject],
      msaa: false,
      shadows: false,
      ...settings,
    };
    const target = device.createTexture({
      size: [frame.width, frame.height],
      format: "rgba8unorm",
      usage: GPUTextureUsage.COPY_SRC | GPUTextureUsage.RENDER_ATTACHMENT,
    });
    try {
      submitCommands(device, (e) => renderer.render(e, target.createView(), frame));
      const { data } = await readPixels(device, target);
      const cut = await mesh.collect();
      const stats = await renderer.readStats();
      return { data, cut, stats };
    } finally {
      target.destroy();
    }
  }
  async function compare(settings: Partial<Frame> = {}) {
    const baseline = await paint({ ...settings, occlusion: false });
    const current = await paint(settings);
    check(
      current.data.every((b, i) => b === baseline.data[i]),
      "Page tests removed visible samples",
    );
    return current;
  }
  async function destroy() {
    renderer.destroy();
    mesh.destroy();
    await device.queue.onSubmittedWorkDone();
    check(memory.status().count === 0, "A hidden page retained resources");
  }
  return { mesh, wall, subject, paint, compare, destroy };
}
export async function checkRelativePages(device: GPUDevice) {
  const { mesh, paint, subject, destroy } = await scene(device);
  try {
    for (const x of [0, 10_000_000.42]) {
      const viewProjection = new Float32Array([
        3,
        0,
        0,
        0,
        0,
        1,
        0,
        0,
        0,
        0,
        0,
        -1,
        -3 * x,
        0,
        0.125,
        0,
      ]);
      const camera = { position: [x, 0, 0] as const, viewProjection, eyeDepth: 0.125 };
      subject.instances = [{ model: transform(x, -1.5, 0.18, 0.225) }];
      const settings = { camera, batches: [subject] };
      await paint(settings);
      await mesh.idle();
      const { stats, cut } = await paint(settings);
      check(stats.visible === 1, "Page owner missing");
      check(cut.camera.pages === 2, "Page cut disagrees with the instance frustum");
    }
  } finally {
    await destroy();
  }
}
export async function checkClusterOcclusion(device: GPUDevice) {
  const { mesh, paint, compare, wall, destroy } = await scene(device);
  try {
    await paint();
    await mesh.idle();
    const left = await compare({ shadows: true });
    check(
      left.stats.occluded === 0 && left.stats.visible === 2,
      "Partially hidden instance was removed",
    );
    const { camera, shadow } = left.cut;
    check(
      camera.pages === 1 && camera.triangles === 10 && camera.occludedPages === 1,
      `Expected the right page only, got ${JSON.stringify(camera)}`,
    );
    check(
      shadow.pages === 2 && shadow.triangles === 140,
      "Camera occlusion removed a shadow caster",
    );
    wall.instances = [{ model: transform(0.25, 0.8, 0.75) }];
    const right = await compare({ msaa: true });
    check(
      right.cut.camera.triangles === 130 && right.cut.camera.occludedPages === 1,
      "Moving blocker used stale depth",
    );
  } finally {
    await destroy();
  }
}

export async function checkHiddenClusterDemand(device: GPUDevice) {
  const { mesh, paint, wall, destroy } = await scene(device, poster(true));
  try {
    const cold = await paint();
    check(cold.cut.camera.fallback === 1, "Unknown child left the poster uncovered");
    await mesh.idle();
    check(
      mesh.stats().resident === 3 && mesh.page(1).priority === 0,
      `Hidden part downloaded finer geometry: ${JSON.stringify(mesh.stats())}`,
    );
    const hidden = await paint();
    check(
      hidden.cut.camera.occludedPages === 1 && hidden.cut.camera.fallback === 0,
      "Hidden fallback was counted as rendered",
    );
    const lit = await paint({ shadows: true });
    check(
      lit.cut.shadow.fallback === 1 && mesh.page(1).priority > 0,
      "Shadow demand was suppressed by the camera",
    );
    await mesh.idle();
    const warm = await paint({ shadows: true });
    check(
      warm.cut.shadow.triangles === 50 &&
        warm.cut.camera.triangles === 10 &&
        warm.cut.camera.occludedPages === 2,
      "Page visibility was not independent",
    );
    wall.instances = [{ model: transform(0.25, 0.8, 0.75) }];
    const uncovered = await paint();
    check(
      uncovered.cut.camera.triangles === 20 &&
        mesh.page(3).camera === 1 &&
        mesh.page(4).camera === 0 &&
        mesh.page(1).priority > 0,
      "Revealed part failed to refine",
    );
  } finally {
    await destroy();
  }
}

export async function checkClusterOcclusionEdges(device: GPUDevice) {
  const { mesh, wall, subject, paint, compare, destroy } = await scene(device);
  try {
    await paint();
    await mesh.idle();
    const odd = await compare({ width: 129, height: 107, msaa: true });
    check(
      odd.cut.camera.pages === 1 && odd.cut.camera.occludedPages === 1,
      "Odd pyramid dimensions lost page coverage",
    );
    const clipped = await compare({ clipPlane: [1, 0, 0, 0.9] });
    check(
      clipped.cut.camera.pages === 2 &&
        clipped.cut.camera.occludedPages === 0 &&
        clipped.stats.occlusionLevels === 0,
      "A clip plane reused the previous pyramid",
    );
    wall.instances = [{ model: transform(0, 0.8) }];
    const whole = await compare({ shadows: true });
    check(
      whole.stats.occluded === 1 &&
        whole.cut.camera.occludedPages === 0 &&
        whole.cut.shadow.pages === 2,
      "Whole-instance rejection reported hidden pages",
    );
    wall.instances = [{ model: transform(-0.502, 0.8, 0.498) }];
    const slit = await compare({ msaa: true });
    check(
      slit.cut.camera.pages === 2 && slit.cut.camera.occludedPages === 0,
      "A left page with uncovered samples was hidden",
    );
    wall.instances = [{ model: transform(-0.25, 0.5, 0.75) }];
    const coplanar = await compare();
    check(coplanar.cut.camera.pages === 2, "Coplanar blockers rounded away a candidate");
    wall.instances = [{ model: transform(-0.25, 0.8, 0.75) }];
    subject.instances = [{ model: transform(-0.25, 0, 0.75, 0.225) }];
    const edge = await compare();
    check(
      edge.cut.camera.pages === 2 && mesh.page(1).camera === 1,
      "Page touching the viewport edge was hidden",
    );
  } finally {
    await destroy();
  }
}

export async function checkClusterNearPlane(device: GPUDevice) {
  const source = poster();
  const pages = source.manifest.pages.map((page, i) => ({
    ...page,
    max: i !== 2 ? ([page.max[0], 1, 1.5] as const) : page.max,
  }));
  const { mesh, paint, compare, destroy } = await scene(device, {
    ...source,
    manifest: { ...source.manifest, pages },
  });
  try {
    await paint();
    await mesh.idle();
    const active = await compare();
    check(
      active.cut.camera.pages === 2 && active.stats.occlusionLevels > 0,
      "Near-clipped page should bypass the depth test",
    );
  } finally {
    await destroy();
  }
}
