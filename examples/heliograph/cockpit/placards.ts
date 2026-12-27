import type { MeshData } from "@crystal/geometry";
import { Frame } from "../solar/frame.ts";
import { basalt, carbon, gasket, housing, rim, softPanel } from "./case.ts";
import { stud } from "./hardware.ts";
import { label } from "./vectors.ts";

export function legend(text: string) {
  if (!text.length) throw RangeError("Missing stencil text");
  const cells = text.length * 5.5 - 0.5;
  const runs = [];
  for (let n = 0; n < text.length; n += 4) {
    const word = label(text.slice(n, n + 4));
    runs.push(`hrLabel(p-vec2f(${n * 5.5},0.),${word},1.,px)`);
  }
  return { cells, stencil: runs.join("+") };
}
const legends = [
  "HR-07",
  "HELIOGRAPH",
  "LOCK",
  "PWR",
  "V/S",
  "SCAN",
  "LINK",
  "LIFT",
  "COOL",
  "AUX",
  "HDG",
  "Z",
  "ALT",
  "GYRO",
  "HOLD",
  "RX",
  "TX",
  "DATA",
  "RET",
  "X",
  "Y",
  "OFF",
  "NAV",
] as const;
type Mark = (typeof legends)[number];
export function mark(name: Mark, height: number): MeshData {
  const id = legends.indexOf(name);
  return softPanel((legend(name).cells * height) / 6, height, [id / 64, 0.5, 0.5, 0.4]);
}
export const lettering = /*wgsl*/ `
fn hrMark(uv:vec2f,id:u32,footprint:f32)->f32 {
 let px=footprint*6.;
 ${legends
   .map((name, id) => {
     const { cells, stencil } = legend(name);
     return `if(id==${id}u){let p=vec2f(uv.x*${cells},(uv.y-.5)*6.);return ${stencil};}`;
   })
   .join("\n")}
 return 0.;
}
`;

export function numberPlate(frame: Frame) {
  const f = new Frame();
  housing(f, 0.151, 0.02, 0.043, 0.013, carbon, 0.005);
  rim(f, 0.15, 0.019, 0.004, 0.011, 0.005, 0.005, basalt);
  f.add(mark("HR-07", 0.016), [-0.075, 0, 0.004]);
  f.add(mark("HELIOGRAPH", 0.013), [0.044, 0, 0.004]);
  for (const i of [-1, 1]) stud(f, 0.126 * i, 0, 0.005, 0.006);
  f.block([-0.021, 0, 0.003], [0.006, 0.021, 0.006], gasket);
  frame.add(f.finish(), [0, -0.349, -1.077], [-0.166, 0, 0]);
}
