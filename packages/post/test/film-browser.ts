import { readPixels, submitCommands } from "@crystal/gpu";
import { type PostOptions, PostProcessor } from "@crystal/post";
import { FilmGrade } from "@crystal/post/film";
import { BudgetError, Memory } from "@crystal/resources";

function check(ok: unknown, message: string): asserts ok {
  if (!ok) throw Error(message);
}

type RGB = readonly [number, number, number];
function chart(device: GPUDevice, grade: FilmGrade, format: GPUTextureFormat = "rgba8unorm") {
  const memory = new Memory();
  const post = new PostProcessor(device, format, { hdr: true, memory, grade });
  const target = device.createTexture({
    size: [33, 33],
    format,
    usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC,
  });
  async function paint(color: number | RGB, settings: PostOptions = {}) {
    const rgb: RGB = typeof color === "number" ? [color, color, color] : color;
    submitCommands(device, (encoder) => {
      encoder
        .beginRenderPass({
          colorAttachments: [
            {
              view: post.source(33, 33),
              loadOp: "clear",
              storeOp: "store",
              clearValue: [...rgb, 1],
            },
          ],
        })
        .end();
      post.render(encoder, target.createView(), settings);
    });
    return (await readPixels(device, target)).data;
  }
  async function center(color: number | RGB, settings: PostOptions = {}) {
    const pixels = await paint(color, settings);
    const offset = (16 * 33 + 16) * 4;
    return pixels.slice(offset, offset + 3);
  }
  async function destroy() {
    post.destroy();
    target.destroy();
    await device.queue.onSubmittedWorkDone();
    check(memory.status().count === 0, "Film grade retained its settings after disposal");
  }
  return { post, memory, paint, center, destroy };
}

export async function checkFilmCurve(device: GPUDevice) {
  const scene = chart(device, new FilmGrade());
  try {
    let previous = -1;
    for (const level of [0, 0.005, 0.015, 0.03, 0.18, 1, 4, 8, 16]) {
      const [r, g, b] = await scene.center(level);
      check(r === g && g === b && r > previous, `A neutral step was lost or tinted at ${level}`);
      if (!level) check(r === 0, "Black level moved");
      if (level === 0.18)
        check(r >= 126 && r <= 150, "Mid-gray is outside the expected display range");
      previous = r;
    }
    const [r, g, b] = Array.from(
      await scene.center([0.36, 0.09, 0.018]),
      (v) => ((v / 255 + 0.055) / 1.055) ** 2.4,
    );
    check(
      Math.abs(g / r - 0.25) < 0.01 && Math.abs(b / r - 0.05) < 0.005,
      "Midtone material changed hue",
    );
    check(
      scene.post.inspect().passes.join(",") === "Display",
      "Grading should use the existing output pass",
    );
  } finally {
    await scene.destroy();
  }
}

export async function checkFilmPostSettings(device: GPUDevice) {
  const scene = chart(device, new FilmGrade());
  try {
    check(
      (await scene.center(0.5, { exposure: 0 }))[0] === 0,
      "Film grade ignored manual exposure",
    );
    const [r, g, b] = await scene.center([0.25, 0.05, 0], { saturation: 0 });
    check(r === g && g === b, "Film grade bypassed desaturation");
    const warm = await scene.center(0.22, { temperature: 0.3 });
    check(warm[0] > warm[1] && warm[1] > warm[2], "Screen white balance was ignored");
    const shadow = await scene.center(0.018, { contrast: 1.25 });
    check(
      shadow[0] > 2 && shadow[0] < (await scene.center(0.018))[0],
      "Shadow was clipped or contrast ignored",
    );
    const edges = await scene.paint(0.21, { vignette: 0.5 });
    check(edges[0] + 15 < edges[(16 * 33 + 16) * 4], "Vignette did not reach the corner");
    scene.post.autoExposure({ min: 0.5, max: 0.5 });
    const metered = await scene.center(0.2, { exposure: 2 });
    scene.post.autoExposure(false);
    check(metered[0] === (await scene.center(0.2))[0], "Incorrect histogram compensation");
  } finally {
    await scene.destroy();
  }
}

export async function checkFilmHighlights(device: GPUDevice) {
  const scene = chart(device, new FilmGrade());
  try {
    const amber = await scene.center([1, 0.32, 0.02]);
    const bright = await scene.center([4, 1.28, 0.08]);
    const hot = await scene.center([32, 10.24, 0.64]);
    check(
      bright[2] > amber[2] + 60 && bright[1] > amber[1] + 35,
      "Bright lights lost their luminous core",
    );
    check(bright[0] > bright[1] && bright[1] > bright[2], "Gold emission turned white too early");
    check(hot[2] > 225, "An intense emitter never approached white");
  } finally {
    await scene.destroy();
  }
}

export async function checkFilmSettings(device: GPUDevice) {
  const grade = new FilmGrade();
  const scene = chart(device, grade);
  try {
    const low = await scene.center(0.05);
    const high = await scene.center(1.1);
    grade.configure({ toe: 0.15, shoulder: 0.9 });
    check((await scene.center(0.05))[0] > low[0] + 8, "Toe did not open the shadows");
    check((await scene.center(1.1))[0] < high[0] - 6, "Softer shoulder did not reserve headroom");
    grade.reset();
    grade.configure({ stops: 1 });
    check(
      Math.abs((await scene.center(0.025))[0] - low[0]) <= 1,
      "One stop did not double incident light",
    );
    grade.configure({ stops: 0, bleach: 0, saturation: 1.2 });
    check((await scene.center([4, 0, 0]))[1] < 2, "A saturated sign lost its authored color");
    grade.configure({ saturation: 0 });
    const [r, g, b] = await scene.center([0.3, 0.1, 0.2]);
    check(r === g && g === b, "The monochrome grade changed hue");
    grade.reset();
    check((await scene.center(0.05))[0] === low[0], "Reset failed to restore the original curve");
  } finally {
    await scene.destroy();
  }
}

export async function checkFilmBalance(device: GPUDevice) {
  const grade = new FilmGrade();
  const scene = chart(device, grade);
  try {
    grade.configure({ kelvin: 4300 });
    const [r, g, b] = await scene.center(0.18);
    check(r + 10 < g && g + 10 < b, "Daylight under warm balance should read blue");
    grade.configure({ kelvin: 10000 });
    const amber = await scene.center(0.18);
    check(amber[0] > amber[1] && amber[1] > amber[2], "Cold white point was not balanced");
    grade.configure({ kelvin: 6500, tint: 0.5 });
    const rose = await scene.center(0.18);
    check(rose[0] > rose[1] && rose[2] > rose[1], "Positive tint failed to reduce green");
    grade.configure({ tint: 0, shadows: [-0.45, 0, 0.46], highlights: [0.45, 0, -0.46] });
    const dark = await scene.center(0.035);
    const light = await scene.center(1.3);
    check(
      dark[0] + 6 < dark[2] && light[0] > light[2] + 6,
      "Split tones did not separate shadow and highlight hues",
    );
    check((await scene.center(0))[0] === 0, "Split tones lifted black");
  } finally {
    await scene.destroy();
  }
}

export async function checkFilmTexture(device: GPUDevice) {
  const grade = new FilmGrade({ vignette: 0.35 });
  const scene = chart(device, grade);
  try {
    const edges = await scene.paint(0.25);
    check(edges[0] + 12 < edges[(16 * 33 + 16) * 4], "Film vignette did not darken the corners");
    grade.configure({ vignette: 0 });
    const flat = await scene.paint(0.25);
    grade.configure({ grain: 1 });
    const grain = await scene.paint(0.25);
    let mean = 0,
      changed = 0;
    for (let i = 0; i < grain.length; i += 4) {
      const delta = grain[i] - flat[i];
      check(
        Math.abs(delta) < 8 && grain[i] === grain[i + 1] && grain[i] === grain[i + 2],
        "Colored or excessive grain",
      );
      mean += delta;
      if (delta) changed++;
    }
    check(
      changed > 500 && Math.abs(mean / 1089) < 0.75,
      `Grain absent or biased ${changed} ${mean / 1089}`,
    );
    const paused = await scene.paint(0.25);
    check(
      grain.every((v, i) => v === paused[i]),
      "Paused film grain crawled",
    );
    check(
      (await scene.paint(0)).every((v, i) => i % 4 === 3 || v === 0),
      "Grain lifted black",
    );
  } finally {
    await scene.destroy();
  }
}

export async function checkFilmBudget(device: GPUDevice) {
  const memory = new Memory({ vram: 111 }),
    grade = new FilmGrade();
  function reject(hdr: boolean) {
    try {
      new PostProcessor(device, "rgba8unorm", { grade, memory, hdr }).destroy();
    } catch (error) {
      check(
        hdr
          ? error instanceof BudgetError
          : error instanceof RangeError && !(error instanceof BudgetError),
        `Rejected for the wrong reason ${error}`,
      );
      check(memory.status().count === 0, "Rejected grade retained budget");
      return;
    }
    throw Error("Unexpected grading on a limited or SDR processor");
  }
  reject(false);
  reject(true);
  const budget = new Memory({ vram: 112 });
  const post = new PostProcessor(device, "rgba8unorm", { hdr: true, grade, memory: budget });
  check(
    budget.status().vram.used === 112 && budget.status().ram.used === 112,
    "Film settings missing from budget",
  );
  post.destroy();
  const plain = new PostProcessor(device, "rgba8unorm", { hdr: true, memory });
  check(memory.status().vram.used === 48, "Unused film reserved uniform space");
  plain.destroy();
  await device.queue.onSubmittedWorkDone();
  check(
    memory.status().count === 0 && budget.status().count === 0,
    "Rejected grade retained resources",
  );
}

export async function checkFilmSurfaceHighlights(device: GPUDevice) {
  const grade = new FilmGrade();
  const scene = chart(device, grade);
  try {
    const material: RGB = [2, 0.8, 0.38];
    const warm = await scene.center(material);
    grade.configure({ bleach: 0 });
    const raw = await scene.center(material);
    check(
      warm[2] > raw[2] + 18 && warm[0] === raw[0],
      "Reflected daylight lost highlight luminance",
    );
    grade.reset();
    const led = await scene.center([2, 0.025, 0.002]);
    check(led[0] > 220 && led[2] < 17, "Red tail lights turned pink at moderate intensity");
  } finally {
    await scene.destroy();
  }
}

export async function checkFilmEmission(device: GPUDevice) {
  const scene = chart(device, new FilmGrade());
  try {
    const [r, g, b] = await scene.center([6, 0.16, 0.006]);
    check(
      r > 240 && g > 75 && g > b + 46 && b < 50,
      "Tail light core lost its warm hue separation",
    );
    const gold = await scene.center([3, 0.9, 0.035]);
    check(gold[1] - gold[2] > 98, "Lamp glow collapsed to flat pink");
  } finally {
    await scene.destroy();
  }
}

export async function checkFilmSaturation(device: GPUDevice) {
  const scene = chart(device, new FilmGrade({ saturation: 1.5 }));
  try {
    const first = await scene.center([0.3, 0.03, 0.008]);
    const second = await scene.center([0.3, 0.03, 0.02]);
    check(
      first[2] > 0 && second[2] > first[2],
      "Oversaturation crushed distinct shadow colors to black",
    );
  } finally {
    await scene.destroy();
  }
}

export async function checkFilmOutput(device: GPUDevice) {
  const sample: RGB = [2, 0.58, 0.05];
  const grade = new FilmGrade({ kelvin: 5780, shadows: [0.1, 0, -0.1] });
  const baseline = chart(device, grade);
  try {
    const reference = await baseline.center(sample, { bloom: 0.15 });
    for (const format of ["rgba8unorm-srgb", "bgra8unorm", "bgra8unorm-srgb"] as const) {
      const scene = chart(device, grade, format);
      try {
        const result = await scene.center(sample, { bloom: 0.15 });
        check(
          result.every((value, k) => Math.abs(value - reference[k]) <= 1),
          "Film used the wrong display transfer",
        );
        check(scene.post.inspect().passes.length === 5, "Bloom gained an unnecessary pass");
        const hot = await scene.center(65504, { exposure: 1e26 });
        check(
          hot.every((v) => v === 255),
          "Very bright white became dark during grading",
        );
      } finally {
        await scene.destroy();
      }
    }
  } finally {
    await baseline.destroy();
  }
}
