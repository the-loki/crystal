// Four cells pass over the valley in eighty seconds. Keep the schedule in
// simulation ticks so the same strike can drive the light, sky and sound.
const peaks = [326, 1469, 2739, 3775];
const cycle = 4800;
export function cell(time: number) {
  if (!(time >= 0 && Number.isFinite(time))) return -1;
  const tick = (time * 60) % cycle;
  return peaks.findIndex((at) => tick > at - 15 && tick < at + 53);
}

export function skyFlash(time: number) {
  const i = cell(time);
  if (i < 0) return 0;
  const delta = ((time * 60) % cycle) - peaks[i];
  const envelope = 1 - Math.abs(delta) / (delta < 0 ? 15 : 53);
  return envelope * envelope * (3 - 2 * envelope) * (i === 2 ? 0.673 : 0.849);
}

// The upper edge is inclusive. Adjacent 60 Hz windows share no trigger.
export function thunder(time: number) {
  if (!(time >= 0 && Number.isFinite(time))) return false;
  const tick = Math.floor(time * 60 + 1e-8) % cycle;
  return peaks.includes(tick - 133);
}
