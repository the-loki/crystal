import { execFile } from "node:child_process";
import { promisify } from "node:util";

export const sampleRate = 48000;
// The default millisecond movie clock rounds fractional 30 and 60 fps frame durations.
export const movieOptions = ["-movie_timescale", String(sampleRate), "-movflags", "+faststart"];

export function recordingMode({ samples, rate }) {
  window.crystalCapture = true;
  if (samples) window.crystalOfflineMix = new OfflineAudioContext(2, samples, rate);
}

// Called inside the recording page, after the last fixed simulation step.
export async function renderMix({ path, samples }) {
  const context = window.crystalOfflineMix;
  if (!context || context.length !== samples) throw Error("Missing offline audio context");
  const buffer = await context.startRendering();
  const left = buffer.getChannelData(0),
    right = buffer.getChannelData(1);
  let peak = 0;
  for (let i = 0; i < samples; i++) peak = Math.max(peak, Math.abs(left[i]), Math.abs(right[i]));
  if (!Number.isFinite(peak)) throw Error("Invalid audio samples");
  const scale = peak > 0.86 ? 0.86 / peak : 1;
  const tail = Math.min(Math.ceil(samples / 8), Math.round(0.012 * buffer.sampleRate));
  const pcm = new DataView(new ArrayBuffer(samples * 8));
  peak = 0;
  for (let i = 0; i < samples; i++) {
    const gain = scale * Math.min(1, (samples - i - 1) / tail);
    const l = left[i] * gain,
      r = right[i] * gain;
    pcm.setFloat32(i * 8, l, true);
    pcm.setFloat32(i * 8 + 4, r, true);
    peak = Math.max(peak, Math.abs(l), Math.abs(r));
  }
  const result = await fetch(`${path}/audio`, {
    method: "POST",
    mode: "same-origin",
    redirect: "error",
    signal: AbortSignal.timeout(15000),
    body: new Blob([pcm]),
  });
  if (!result.ok) throw Error("Encoder rejected audio");
  return { sampleRate: buffer.sampleRate, channels: 2, samples, peak: Number(peak.toFixed(6)) };
}

export async function mux(video, pcm, target, signal) {
  await promisify(execFile)(
    "ffmpeg",
    [
      "-nostdin",
      "-loglevel",
      "error",
      "-n",
      "-i",
      video,
      "-f",
      "f32le",
      "-ar",
      String(sampleRate),
      "-ac",
      "2",
      "-i",
      pcm,
      "-map",
      "0:v:0",
      "-map",
      "1:a:0",
      "-c:v",
      "copy",
      "-c:a",
      "aac",
      "-b:a",
      "192k",
      ...movieOptions,
      target,
    ],
    { signal, timeout: 120000, killSignal: "SIGKILL" },
  );
}
