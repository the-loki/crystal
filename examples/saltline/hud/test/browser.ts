import { readPixels } from "@crystal/gpu";
import { BudgetError, Memory } from "@crystal/resources";
import { driver, session } from "../../field.ts";
import { createHud, type HudState } from "../index.ts";

type Hud = ReturnType<typeof createHud>;
async function frame(device: GPUDevice, hud: Hud, state: HudState, width: number, height: number) {
  const canvas = device.createTexture({
    size: [width, height],
    format: "rgba8unorm",
    usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC,
  });
  try {
    const encoder = device.createCommandEncoder();
    const stats = hud.draw(encoder, canvas.createView(), width, height, state);
    if (stats.drawCalls > 24) throw Error(`Excessive HUD draws: ${stats.drawCalls}`);
    device.queue.submit([encoder.finish()]);
    return await readPixels(device, canvas);
  } finally {
    canvas.destroy();
  }
}

function density(
  image: Awaited<ReturnType<typeof frame>>,
  left: number,
  top: number,
  w: number,
  h: number,
) {
  let solid = 0,
    edge = 0,
    lime = 0;
  for (let x = left; x < left + w; x++)
    for (let y = top; y < top + h; y++) {
      const i = (x + y * image.width) * 4;
      const g = image.data[i + 1],
        b = image.data[i + 2];
      if (g > 215) solid++;
      if (g > 65 && g < 196) edge++;
      if (g > 210 && b < 112) lime++;
    }
  return { solid, edge, lime };
}

async function instruments(device: GPUDevice, hud: Hud, state: HudState) {
  state.session.phase = "race";
  state.session.clock = 7;
  state.car = { gear: 1, speed: 0, rpm: 1000 };
  const coast = await frame(device, hud, state, 2560, 1440);
  const a = density(coast, 1970, 850, 520, 470);
  state.car = { gear: 4, speed: 44.2, rpm: 5413 };
  const moving = await frame(device, hud, state, 2560, 1440);
  const b = density(moving, 1970, 850, 520, 470);
  if (b.solid < a.solid + 5000 || b.lime < a.lime + 1000)
    throw Error("Tachometer or speed did not respond");
  const timer = density(moving, 2120, 52, 400, 100);
  if (timer.edge < 250 || timer.solid < 1400) throw Error("HUD timer lost antialiased glyphs");
  state.touch = true;
  const narrow = await frame(device, hud, state, 390, 844);
  if (density(narrow, 145, 15, 183, 41).edge < 47) throw Error("Aliased mobile timer");
  if (hud.hit(344, 784) !== "gas" || hud.hit(47, 799) !== "left")
    throw Error("Touch controls not aligned");
  state.touch = false;
  state.session.hud = false;
  const hidden = await frame(device, hud, state, 800, 600);
  if (hidden.data.some(Boolean)) throw Error("Disabled HUD changed pixels");
  state.session.hud = true;
}

async function menus(device: GPUDevice, hud: Hud, state: HudState) {
  for (const [width, height] of [
    [2560, 1440],
    [390, 844],
    [844, 390],
    [800, 600],
  ]) {
    state.touch = width === 390 || height === 390;
    for (const phase of ["showcase", "race", "countdown", "finish"] as const) {
      state.session.phase = phase;
      state.session.clock = 1.38;
      state.session.summary = phase === "finish" ? 2 : 0;
      const result = await frame(device, hud, state, width, height);
      if (phase === "countdown" && width === 2560) {
        const gantry = density(result, 1220, 260, 120, 117);
        const countdown = density(result, 1411, 89, 106, 127);
        if (gantry.solid > 10 || countdown.solid < 300)
          throw Error(
            `Countdown overlaps gantry: ${gantry.solid} bright pixels below, ${countdown.solid} beside lamps`,
          );
      }
      if (phase === "finish" && width === 390) {
        for (let y = 475; y < 638; y += 7) {
          for (let x = 31; x < 360; x += 9) {
            if (result.data[(x + y * width) * 4 + 3] > 8)
              throw Error("Portrait timesheet hides the car");
          }
        }
        if (hud.hit(166, 783) !== "restart") throw Error("Misaligned portrait restart");
      }
      if (!result.data.some(Boolean)) throw Error(`Missing ${phase} overlay`);
    }
    state.paused = true;
    await frame(device, hud, state, width, height);
    state.paused = false;
  }
}
export async function checkHud(device: GPUDevice) {
  const memory = new Memory();
  const hud = createHud(device, "rgba8unorm", memory);
  const state: HudState = {
    session: session([1, 2, 3, 4, 5], 6),
    drivers: [0, 1, 2, 3, 4].map(driver),
    time: 9,
    touch: false,
    paused: false,
  };
  try {
    await instruments(device, hud, state);
    await menus(device, hud, state);
  } finally {
    hud.destroy();
  }
  await device.queue.onSubmittedWorkDone();
  if (memory.status().count) throw Error("HUD resources outlived the scene");
  const limited = new Memory({ vram: 7 * 1024 * 1024 });
  try {
    createHud(device, "rgba8unorm", limited).destroy();
    throw Error("HUD bypassed memory limits");
  } catch (error) {
    if (!(error instanceof BudgetError)) throw error;
  }
  await device.queue.onSubmittedWorkDone();
  if (limited.status().count) throw Error("HUD retained a partially allocated atlas");
}
