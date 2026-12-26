import { randomStream } from "@crystal/core";

export interface Effect {
  kind: "wind" | "wave" | "motor" | "impact";
  seed?: number;
  seconds?: number;
}

// Filtered noise and pressure transients. The generator has its own random stream.
export function fillEffect(samples: Float32Array, rate: number, kind: Effect["kind"], seed = 1) {
  if (
    !Number.isFinite(rate) ||
    rate < 8000 ||
    rate > 192000 ||
    samples.length < 3 ||
    !["wind", "wave", "motor", "impact"].includes(kind)
  )
    throw RangeError("Invalid effect");
  const noise = randomStream(seed);
  const lowPass = (hz: number) => 1 - Math.exp((-Math.PI * 2 * hz) / rate);
  const rumble = lowPass(85),
    wash = lowPass(700),
    spray = lowPass(5100),
    flutter = lowPass(2);
  const edge = rate * (kind === "impact" ? 0.001 : 0.012);
  let low = 0,
    mid = 0,
    high = 0,
    gust = 0,
    cycle = 0;
  const last = samples.length - 1;
  samples[0] = samples[last] = 0;
  for (let i = 1; i < last; i++) {
    const n = noise() * 2 - 1;
    low += (n - low) * rumble;
    mid += (n - mid) * wash;
    high += (n - high) * spray;
    gust += (n - gust) * flutter;
    const time = i / rate;
    let value: number;
    switch (kind) {
      case "wind":
        value = (low * 2.5 + (mid - low) * 0.54) * (1 + Math.tanh(gust * 58) * 0.72);
        break;
      case "wave": {
        const crest = Math.sin(Math.PI * (i / last) ** 0.65);
        value = (low * 2.2 + mid * 0.36) * crest + (high - mid) * 0.24 * crest ** 6;
        break;
      }
      case "motor": {
        cycle = (cycle + (32 + gust * 95) / rate) % 1;
        const pressure = Math.exp(-cycle * 14);
        value =
          (pressure * 2 - 0.143) * 0.38 + (low + mid * 0.36 + high * 0.09) * (0.5 + pressure * 2);
        break;
      }
      case "impact":
        value = low * 8 * Math.exp(-time * 15) + (high * 1.2 + mid * 0.7) * Math.exp(-time * 95);
    }
    samples[i] = Math.tanh(value) * Math.min(1, i / edge, (last - i) / edge);
  }
}
