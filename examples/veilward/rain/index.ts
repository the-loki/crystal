import type { Vec3 } from "@crystal/geometry";
import type { Memory } from "@crystal/resources";
import { type Footprint, showers, wake } from "./drops.ts";
import { fireflies, lightning } from "./glow.ts";
import { type Factory, Sheet } from "./sheet.ts";

export { skyFlash, thunder } from "./storm.ts";
export { rainSurfaceWGSL } from "./surface.ts";
export function createRain(
  renderer: Factory,
  { memory }: { device?: GPUDevice; memory?: Memory } = {},
) {
  const sheet = new Sheet(renderer, memory);
  const { stats, batches } = sheet;
  let closed = false;
  const last = new Float64Array(8).fill(NaN);
  const marks: Footprint[] = [];
  function reset() {
    marks.length = 0;
    last[0] = NaN;
  }
  function footprint([x, , z]: Vec3, time: number, yaw: number, force: number) {
    if (time < (marks.at(-1)?.time ?? 0)) reset();
    if (marks.length === 6) marks.shift();
    marks.push({ x, z, time, yaw, force });
    last[0] = NaN;
  }
  function update(eye: Vec3, target: Vec3, time: number, amount: number) {
    if (closed) throw Error("Weather has been disposed");
    if (
      !Number.isFinite(time) ||
      !Number.isFinite(amount) ||
      !eye.every(Number.isFinite) ||
      !target.every(Number.isFinite)
    ) {
      throw RangeError("Expected finite weather coordinates, time and amount");
    }
    const density = Math.min(1, Math.max(0, amount));
    stats.uploaded = 0;
    if (
      last[0] === time &&
      last[1] === density &&
      last[2] === eye[0] &&
      last[3] === eye[1] &&
      last[4] === eye[2] &&
      last[5] === target[0] &&
      last[6] === target[1] &&
      last[7] === target[2]
    )
      return;
    last[0] = NaN;
    sheet.begin(eye, target);
    if (density > 0) {
      lightning(sheet, time, density);
      fireflies(sheet, time, density);
      for (const mark of marks) wake(sheet, mark, time, density);
      showers(sheet, time, density);
    }
    sheet.finish();
    last[0] = time;
    last[1] = density;
    last.set(eye, 2);
    last.set(target, 5);
  }
  function destroy() {
    if (closed) return;
    closed = true;
    sheet.destroy();
  }
  return { batches, stats, update, footprint, reset, destroy };
}
