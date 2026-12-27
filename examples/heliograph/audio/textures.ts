import { pitch, wheelbase } from "../rail/traffic.ts";
import { band, bubbles, bursts, strike, tau, texture } from "./grains.ts";

const sin = Math.sin;
function plunge() {
  const deep = band(1209, 35, 118),
    rumble = band(940, 82, 371),
    impact = band(662, 190, 990);
  const swell = bursts(896, 0.47, 0.39);
  return texture(3.847, (t) => {
    const surge = swell(t);
    return (
      (0.88 + 0.11 * sin(5.4 * t)) * deep() +
      (0.57 + 0.24 * surge) * rumble() +
      (0.11 + 0.35 * surge) * impact()
    );
  });
}
function spray() {
  const body = band(400, 275, 1640),
    sheet = band(401, 1220, 4950),
    fine = band(402, 3420, 8320);
  const eddy = bursts(90, 0.28, 0.265),
    droplets = bursts(91, 0.025, 0.02);
  return texture(
    2.843,
    (t) => 0.73 * body() + (0.47 + 0.37 * eddy(t)) * sheet() + (0.12 + 0.27 * droplets(t)) * fine(),
  );
}
function wash() {
  const water = band(201, 166, 644),
    foam = band(203, 782, 2860);
  const ripple = bursts(872, 0.279, 0.233),
    draw = bursts(889, 0.73, 0.68);
  const air = bubbles(415),
    trap = bubbles(992);
  return texture(2.933, (t) => {
    const lap = ripple(t),
      swell = draw(t);
    const breakage = (0.51 + lap) * (air(t) + 0.64 * trap(t));
    return (
      (0.16 + 0.39 * lap + 0.35 * swell) * water() +
      (0.023 + 0.26 * lap * lap) * foam() +
      0.69 * breakage
    );
  });
}
function sluice() {
  const conduit = band(510, 47, 111),
    heavy = band(511, 99, 341),
    rough = band(512, 343, 2150);
  const valve = bursts(490, 0.81, 0.95);
  return texture(3.253, (t) => {
    const flow = valve(t);
    const vibration = sin(tau * 63.74 * t + 0.56 * sin(11.11 * t));
    return (
      (conduit() + 0.15 * vibration) * (0.95 - 0.27 * flow) +
      0.6 * heavy() +
      (0.13 + 0.49 * flow) * rough()
    );
  });
}
function traction() {
  const load = band(855, 34, 173),
    fan = band(856, 103, 530),
    armature = band(857, 547, 1320);
  return texture(2.677, (t) => {
    const phase = 47.19 * tau * t + 0.41 * sin(t * 9.3) + 0.19 * sin(t * 47.7);
    const orders = 0.17 * sin(phase) + 0.14 * sin(phase * 2) + 0.075 * sin(phase * 6.29);
    return (
      0.89 * load() + orders + 0.37 * fan() * (1 + 0.27 * sin(phase * 0.405)) + 0.053 * armature()
    );
  });
}
function axles() {
  const contact = band(958, 480, 5130),
    flange = band(959, 1250, 3510),
    rail = band(960, 169, 677);
  const speed = 36;
  // Two turning bogies per car, two wheelsets per bogie. The headstock
  // transfers a shorter impulse into the rail after each hard contact.
  return texture((3 * pitch) / speed, (t) => {
    const x = (t * speed + pitch * 3) % pitch;
    const d = x - (x >= wheelbase ? wheelbase : 0) - 2.4;
    const age = (d >= 3 ? d - 3 : d) / speed;
    const weight = 1 + 0.115 * sin(t * 23) + 0.079 * sin(t * 8);
    const tick = weight * strike(age, 0.016, 0.0008);
    const sustain = strike(age, 0.036);
    const ring = sin(2911 * age) + 0.35 * sin(8652 * age);
    return (
      contact() * (0.053 + 0.67 * tick) +
      rail() * (0.12 + 0.94 * tick) +
      0.088 * flange() +
      sustain * 0.36 * ring
    );
  });
}
function winch() {
  const pump = band(802, 65, 211),
    chain = band(803, 370, 1660);
  const grit = bursts(771, 0.122, 0.057);
  return texture(2.38, (t) => {
    const x = 51.41 * tau * t + 0.65 * sin(t * 18.05);
    const vibration = sin(x * 2) + 0.43 * sin(x * 4.8) + 0.2 * sin(x * 9.9);
    return (
      0.22 * vibration + pump() * (0.65 + 0.1 * sin(x * 0.35)) + (0.086 + 0.46 * grit(t)) * chain()
    );
  });
}
function reeds() {
  const stem = band(606, 649, 1990),
    blade = band(607, 1960, 7190);
  const stir = bursts(610, 0.52, 0.53),
    flick = bursts(611, 0.09, 0.054);
  return texture(2.317, (t) => {
    const lean = 0.33 + stir(t);
    return lean * (0.42 * stem() + (0.22 + 0.82 * flick(t)) * blade());
  });
}
function canopy() {
  const cloth = band(661, 110, 440),
    fray = band(662, 670, 3630);
  const draw = bursts(216, 0.613, 0.6),
    flutter = bursts(217, 0.074, 0.06);
  return texture(2.63, (t) => {
    const pull = 0.33 + draw(t);
    return pull * (0.51 * cloth() + (0.13 + 0.51 * flutter(t)) * fray());
  });
}
function insects() {
  const air = band(302, 2990, 5710),
    friction = band(303, 5250, 7660);
  const call = bursts(755, 0.36, 0.3);
  return texture(2.177, (t) => {
    const chatter = 0.5 + 0.5 * sin(235 * t + sin(14 * t) * 0.81);
    return (0.1 + call(t)) * (0.25 + chatter ** 3) * (air() + 0.46 * friction());
  });
}
function arcade() {
  const space = band(53, 118, 336),
    activity = band(49, 310, 762),
    steam = band(48, 980, 3320);
  const passage = bursts(800, 0.61, 0.54),
    shop = bursts(801, 0.37, 0.26);
  const rattle = bursts(854, 0.128, 0.024);
  return texture(3.134, (t) => {
    const sweep = passage(t),
      pressure = shop(t);
    const tap = rattle(t) * (0.46 + 0.68 * sweep);
    const counter = sin(1304 * t) + 0.45 * sin(1901 * t) + 0.31 * sin(3646 * t);
    return (
      0.46 * space() +
      (0.13 + 0.61 * sweep) * activity() +
      (0.034 + 0.29 * pressure) * steam() +
      tap * 0.8 * counter
    );
  });
}
function gust() {
  const veil = band(188, 46, 195),
    howl = band(189, 265, 405),
    rush = band(190, 301, 1901);
  const lift = bursts(191, 1.18, 1.37);
  return texture(3.203, (t) => {
    const force = lift(t);
    return (
      (0.62 + 0.28 * force) * veil() +
      (0.19 + 0.65 * force) * howl() +
      (0.1 + 0.31 * force) * rush()
    );
  });
}
export const beds = {
  plunge,
  spray,
  wash,
  sluice,
  traction,
  axles,
  winch,
  reeds,
  canopy,
  insects,
  arcade,
  gust,
};
export { accents } from "./accents.ts";
