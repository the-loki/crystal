import { type Color, transform } from "@crystal/geometry";
import { joint } from "../craft/joint.ts";
import { sign } from "../quarry/sign.ts";
import { coal, Frame, iron, ivory, orange, steel, tau } from "../solar/frame.ts";
import { radial } from "./deck.ts";
import { mount, type Port, portSite, signs } from "./site.ts";

const split: Color = [0.832, 0.768, 0.552, 1];
const lamp: Color = [0.21, 0.865, 1, 0.2];

function grates() {
  const d = new Frame();
  for (const s of signs) {
    const x = s * 1.618;
    d.block([x, -0.0075, 3.761], [1.246, 0.037, 1.962], iron, 0.008);
    d.block([x, 0.012, 3.761], [1.083, 0.016, 1.843], coal, 0.007);
    for (const e of signs) {
      const side = x + e * 0.579;
      d.block([side, 0.017, 3.761], [0.053, 0.039, 1.912], steel);
      for (let i = 0; i < 6; i++)
        d.drum([side, 0.038, 2.949 + i * 0.328], 0.022, 0.017, coal, 0.022, 6);
    }
    d.block([x, 0.018, 4.712], [0.988, 0.026, 0.047], orange);
  }
  d.add(sign("07", 0.872, split), [0, -0.002, 5.343], [-Math.PI / 2, 0, 0]);
  for (const s of signs) {
    for (let i = 0; i < 4; i++) {
      const a = (i * 0.057 + 0.238) * s;
      d.block(radial(a, 5.551, 0.004), [0.131, 0.015, 0.625], i === 0 ? ivory : orange, 0, [
        0,
        a,
        0.0,
      ]);
    }
  }
  return d.finish();
}
function shutter() {
  const d = new Frame();
  d.block([0, 0, 0], [1.096, 0.026, 0.115], iron, 0.011);
  d.block([0, 0.014, 0.037], [1.071, 0.015, 0.019], steel);
  return d.finish();
}
function approach() {
  const d = new Frame();
  for (let i = 0; i < 48; i++) {
    const a = (i * tau) / 48;
    d.block(radial(a, 6.836, -0.003), [0.596, 0.027, 0.091], lamp, 0, [0, a, 0]);
    if (i % 12 === 6) {
      d.add(sign("HR-07", 0.516, ivory), radial(a, 5.271, -0.004), [-Math.PI / 2, a, 0]);
    }
  }
  return d.finish();
}
export function exhaust(port: Port) {
  port.add(grates(), undefined, { range: 380, shadow: false });
  const shutters = signs.flatMap(() => Array.from({ length: 14 }, () => mount(0, 0, 0)));
  port.add(shutter(), shutters, { range: 312, moving: true, shadow: false });
  const ring = { model: transform(portSite), parameter: 0 };
  port.add(approach(), [ring], { moving: true, shadow: false });
  const root = transform(portSite);
  return (thrust: number, active: number) => {
    for (const [i, slat] of shutters.entries()) {
      const a = 1.09 * thrust;
      joint(slat.model, root, 0, a, i < 14 ? -1.618 : 1.618, 0.033, 2.928 + (i % 14) * 0.128);
    }
    ring.parameter = Math.max(thrust, active);
  };
}
