import { band, strike, tau, texture } from "./grains.ts";
import { rate } from "./synthesis.ts";

const sin = Math.sin;
function bird() {
  const breath = band(192, 930, 5130);
  let phase = 0;
  return texture(
    0.79,
    (t) => {
      // A raspy, downward-bending contact call, with an irregular throat flutter.
      const bend = 1 - Math.exp(-t * 22);
      phase +=
        (tau * (590 + 780 * bend * Math.exp(-t * 2.38) + 19 * sin(t * 131) + 11 * sin(t * 313))) /
        rate;
      const pulse = 0.79 + 0.12 * sin(163 * t) + 0.082 * sin(133 * t);
      const throat =
        sin(phase + 0.27 * sin(phase * 1.43)) + 0.44 * sin(phase * 2) + 0.29 * sin(phase * 3.04);
      return strike(t, 0.142, 0.064) * pulse * (throat + 0.46 * breath());
    },
    false,
  );
}
function drip() {
  const drop = band(296, 640, 5100);
  return texture(
    0.51,
    (t) => {
      const a = strike(t, 0.032, 0.001),
        b = strike(t - 0.078, 0.016, 0.0007);
      return (
        (a + 0.36 * b) * drop() +
        0.61 * a * sin(2780 * t * (1 + 3.4 * t)) +
        0.41 * b * sin(7670 * t)
      );
    },
    false,
  );
}
function clank() {
  const iron = band(110, 220, 1780),
    edge = band(111, 980, 6570);
  return texture(
    0.82,
    (t) => {
      const a = strike(t, 0.033),
        b = strike(t - 0.107, 0.053),
        c = strike(t - 0.219, 0.016);
      const ring = sin(1730 * t) + 0.75 * sin(3593 * t) + 0.45 * sin(8166 * t);
      return (a + 0.51 * b + 0.24 * c) * (iron() + 0.71 * edge()) + 0.22 * ring * strike(t, 0.13);
    },
    false,
  );
}
function crockery() {
  const wood = band(630, 190, 640),
    clay = band(631, 1350, 4820);
  return texture(
    0.76,
    (t) => {
      const bowl = sin(6268 * t) + 0.57 * sin(11193 * t) + 0.21 * sin(28241 * t);
      const a = strike(t, 0.031),
        b = 0.47 * strike(t - 0.074, 0.018),
        c = strike(t - 0.209, 0.078);
      return (a + b + 0.4 * c) * (0.69 * bowl + 0.53 * clay()) + 0.6 * c * wood();
    },
    false,
  );
}
function vent() {
  const valve = band(996, 65, 910),
    jet = band(997, 1190, 6400);
  return texture(
    1.26,
    (t) => {
      const open = strike(t - 0.047, 0.19, 0.016);
      const chatter = 0.87 + 0.13 * sin(311 * t + sin(142 * t));
      return (0.52 * strike(t, 0.06) + 0.41 * open) * valve() + 0.76 * open * chatter * jet();
    },
    false,
  );
}
function coot() {
  const reeds = band(717, 520, 2210);
  let phase = 0;
  return texture(
    1.056,
    (t) => {
      const start = t < 0.364 ? 0 : 0.364;
      const age = t - start;
      const flutter = 0.66 + 0.17 * sin(246 * t + 0.56 * sin(122 * t)) + 0.17 * sin(194 * t);
      phase += (tau * (231 + 115 * Math.exp(-age * 9) + 13 * sin(87 * t))) / rate;
      const voice =
        sin(phase) +
        0.91 * sin(phase * 2.01) +
        0.67 * sin(phase * 2.976) +
        0.48 * sin(phase * 4.02);
      return (
        (start === 0 ? 1 : 0.69) * flutter * strike(age, 0.082, 0.023) * (voice + 0.88 * reeds())
      );
    },
    false,
  );
}
function flange() {
  const hiss = band(314, 1160, 4360);
  let slip = 0;
  return texture(
    1.31,
    (t) => {
      slip += (tau * (862 + 51 * sin(3.25 * t) + 7 * sin(54 * t) + 11 * sin(117 * t))) / rate;
      const resonant = sin(slip) + 0.57 * sin(slip * 2.163) + 0.26 * sin(slip * 3.35);
      const squeal = 0.45 + 0.28 * sin(t * 27) + 0.2 * sin(t * 8);
      return strike(t, 0.273, 0.32) * (0.69 * hiss() + squeal * resonant);
    },
    false,
  );
}
export const accents = { bird, drip, clank, crockery, vent, coot, flange };
