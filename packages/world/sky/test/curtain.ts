import { submitCommands } from "@crystal/gpu";
import { BudgetError, Memory } from "@crystal/resources";
import { Atmosphere, night, type SkyOptions } from "@crystal/sky";
import { Aurora, auroraSize } from "@crystal/sky/aurora";

function check(ok: boolean, message: string): asserts ok {
  if (!ok) throw Error(message);
}
function measure(a: Float32Array, b: Float32Array) {
  let delta = 0,
    peak = 0,
    floor = 0,
    green = 0,
    red = 0;
  for (let i = 0; i < a.length; i += 4) {
    const dif = Math.abs(a[i + 1] - b[i + 1]);
    check(Number.isFinite(dif) && a[i + 3] === b[i + 3], "Invalid radiance or transmission");
    if (i < a.length / 2) {
      peak = Math.max(peak, dif);
      delta += dif;
      if (dif > 0.022) green++;
      if (a[i] - b[i] > 0.008 && a[i] - b[i] > dif) red++;
    } else floor = Math.max(floor, dif);
  }
  return { delta, peak, floor, green, red };
}
export async function checkAurora(device: GPUDevice) {
  const memory = new Memory();
  const layer = new Aurora(device, { memory, width: 512 });
  const sky = new Atmosphere(device, { layer, width: 512 });
  const view = { ...night, horizon: "planet", clouds: false, moonIntensity: 0, time: 11 } as const;
  async function render(options: SkyOptions) {
    submitCommands(device, (e) => sky.update(e, { ...view, ...options }));
    return (await sky.readPixels()).data;
  }
  try {
    const base = await render({});
    check(layer.inspect().updates === 0, "Inactive aurora submitted GPU work");
    const bright = await render({ upper: 1 });
    const arc = measure(bright, base);
    check(
      arc.green > 180 && arc.red > 90 && arc.floor === 0 && arc.peak < 1.2,
      JSON.stringify(arc),
    );
    const air = sky.inspect().atmosphereUpdates;
    await render({ upper: 0.2 });
    check(layer.inspect().updates === 1, "Exposure regenerated the field");
    const next = await render({ time: 15, upper: 1 });
    check(sky.inspect().atmosphereUpdates === air, "Animation invalidated the atmosphere");
    check(measure(bright, next).delta > arc.delta * 0.043, "The curtains did not move");
    const east = await render({ time: 15, upper: 1, position: [21000, 0, 0] });
    check(
      measure(east, next).delta > arc.delta * 0.071,
      "Distant flight did not change the viewing angle",
    );
    const repeat = await render({
      time: 15,
      upper: 1,
      position: [2100000, 0, 0],
      metersPerUnit: 0.01,
    });
    check(measure(east, repeat).delta < 0.0003, "Aurora used world units as metres");
    check(layer.inspect().fields === 2, "Moving the observer rebuilt the particle field");
    const stop = Error("Canceled");
    try {
      submitCommands(device, (encoder) => {
        sky.update(encoder, { ...view, upper: 1 });
        throw stop;
      });
    } catch (e) {
      if (e !== stop) throw e;
    }
    check(!layer.inspect().valid && !sky.inspect().valid, "Canceled aurora remained active");
    const back = await render({ upper: 1 });
    check(measure(bright, back).delta === 0, "Aurora changed during rewind");
    check(
      (await render({})).every((p, i) => p === base[i]),
      "Unplugging the aurora changed the clear sky",
    );
    check(memory.status().vram.used === auroraSize(512).vram, "Incorrect memory reservation");
  } finally {
    sky.destroy();
    layer.destroy();
    layer.destroy();
    await device.queue.onSubmittedWorkDone();
    check(memory.status().count === 0, "Leaked auroral textures");
  }
}
export async function checkAuroraBudget(device: GPUDevice) {
  const memory = new Memory({ vram: auroraSize(1024).vram - 1 });
  let failed = false;
  try {
    new Aurora(device, { memory, width: 1024 }).destroy();
  } catch (e) {
    failed = e instanceof BudgetError;
  }
  check(failed && memory.status().count === 0, "A failed aurora allocation leaked storage");
}
