import type { SpriteTextures } from "@crystal/2d";
import { randomStream } from "@crystal/engine";
import { type Dice, glow, halo, line, oval, type Pen, path, wash } from "./paint.ts";

function sunlight(c: Pen, r: Dice) {
  const gradient = wash(c, 0, 0, 0, 1000, [
    [0, "#083757"],
    [0.1, "#1086a5"],
    [0.3, "#127fad"],
    [0.56, "#0b5f9c"],
    [0.78, "#113770"],
    [1, "#0c1942"],
  ]);
  c.fillStyle = gradient;
  c.fillRect(0, 0, 1000, 1000);
  c.save();
  c.globalCompositeOperation = "screen";
  c.scale(1, 1.17);
  oval(
    c,
    528,
    -10,
    675,
    675,
    halo(c, 528, -10, 675, [
      [0, "#d7fff9"],
      [0.24, "#63ffe7c7"],
      [0.62, "#05e1e06b"],
      [1, "#00a4db00"],
    ]),
  );
  c.restore();
  for (let i = 0; i < 48; i++) {
    const x = r() * 1050 - 25,
      y = r() * 110;
    const w = (0.5 + r() ** 3 * 100) * (0.4 + r() * 0.8);
    const dx = (x - 515) * 0.65 - 195;
    const alpha = r() * 0.12 + 0.018;
    c.globalAlpha = alpha;
    path(
      c,
      `M${x} 0l${w} 0 L${x + dx + w * 3} 1040 L${x + dx} 1040 Z`,
      wash(c, 0, y, 0, 400 + r() * 720, ["#e4fff8", "#8fffef00"]),
    );
  }
  c.globalAlpha = 1;
}

function surface(c: Pen, r: Dice) {
  for (let i = 0; i < 1800; i++) {
    const y = 20 + r() ** 1.5 * 168;
    const x = r() * 1100 - 50;
    const w = (0.04 + r() ** 2) * 60 * (0.2 + y / 110);
    const h = (r() + 0.15) * (0.8 + y / 22);
    const light = (1 - y / 216) * (0.5 + r() * 0.7);
    c.globalAlpha = light * (1 - (0.8 * Math.abs(x - 500)) / 500);
    const tone = r() < 0.52 ? "#92ffefe3" : "#00aabda6";
    path(
      c,
      `M${x} ${y}
    q${w * 0.22} ${-h * 0.6} ${w * 0.4} ${-h * 0.28}
    q${w * 0.19} ${h * 0.3} ${w * 0.6} ${-h * 0.24}
    q${-w * 0.23} ${h} ${-w * 0.4} ${h}
    q${-w * 0.27} ${h * 0.05} ${-w * 0.6} ${-h * 0.48}`,
      tone,
    );
  }
  c.globalAlpha = 1;
  c.fillStyle = wash(c, 0, 0, 0, 190, ["#041937e3", "#0a456246", "#12427900"]);
  c.fillRect(0, 0, 1000, 190);
}

function ridge(c: Pen, r: Dice, level: number) {
  const d = level * 55;
  const base = 650 + d;
  let shape = "M0 1080 ";
  for (let x = -60; x <= 1060; ) {
    const h = base + Math.sin(x * 0.014 + level * 1.9) * 62 - (Math.abs(x - 535) / 520) ** 2 * 270;
    const w = 15 + r() * 100,
      peak = h - r() ** 3 * 240;
    shape += `L${x} ${h} Q${x + w * 0.1} ${peak + 10} ${x + w * 0.16} ${peak}
          Q${x + w * 0.44} ${peak - 22} ${x + w * 0.67} ${peak - 4}
          Q${x + w * 0.79} ${peak} ${x + w * 0.82} ${peak + 42} L${x + w} ${h + 42} `;
    x += w;
  }
  const shade = ["#207b9e60", "#155b8d88", "#104783ab", "#0c3370c0"][level];
  path(c, `${shape}L1100 1090Z`, wash(c, 0, 300, 0, 1000, [shade, "#052359"]));
}

function arches(c: Pen, r: Dice) {
  c.save();
  c.globalAlpha = 0.42;
  const stone = wash(c, 0, 255, 0, 786, ["#1187a3", "#125384", "#122e69"]);
  path(
    c,
    `M686 840 C694 683 708 603 760 536 Q780 514 775 485
  L781 436 L808 434 L820 456 Q858 457 871 366 L879 334 L928 348
  Q936 444 1004 461 L1010 908Z
  M767 801 C853 842 908 816 913 702 Q903 643 896 601
  C870 491 797 551 791 625 Q778 658 767 801Z`,
    stone,
  );
  c.fillStyle = stone;
  for (const [x, y, w, h] of [
    [109, 367, 40, 210],
    [181, 404, 32, 143],
    [837, 263, 32, 168],
    [753, 386, 22, 87],
  ]) {
    path(c, `M${x} ${y} h${w} l${w * 0.1} ${h} h${-w * 1.14}Z`, stone);
    for (let i = 0; i < 3; i++) c.fillRect(x - 3 - i, y - i * 6, w + 6 + i * 2, 5);
    line(c, `M${x + 6} ${y + 3}v${h - 6}`, "#4cd3c4", 2);
  }
  for (let i = 0; i < 17; i++) {
    const x = r() * 1000;
    if (x > 160 && x < 835) continue;
    const y = 400 + r() * 280;
    path(c, `M${x} ${y} q-18 -60 -12 -125 Q${x + 22} ${y - 90} ${x} ${y}`, stone);
  }
  c.restore();
}

function dust(c: Pen, r: Dice) {
  for (let i = 0; i < 1150; i++) {
    const x = r() * 1000,
      y = r() * 1000;
    const radius = r() ** 4 * 1.7 + 0.18;
    if (radius > 1.6) glow(c, x, y, 9, "#35ffe344");
    oval(c, x, y, radius * 0.68, radius, "#9fffe966");
  }
  const shade = halo(c, 515, 430, 610, ["#020b3700", "#020b3700", "#01113773"]);
  c.fillStyle = shade;
  c.fillRect(0, 0, 1000, 1000);
}

export function water(textures: SpriteTextures, width: number, height: number) {
  return textures.paint("The blue shelf", width, height, (c) => {
    c.scale(width / 1000, height / 1000);
    const r = randomStream(43);
    sunlight(c, r);
    surface(c, r);
    ridge(c, r, 0);
    arches(c, r);
    for (let i = 1; i < 4; i++) ridge(c, r, i);
    dust(c, r);
  });
}

export const current = `
fn shade(texel:vec4f,uv:vec2f,tint:vec4f,data:vec4f)->vec4f {
 let time=data.x;
 let x=uv.x;
 let y=uv.y;
 let shift=vec2f(sin(y*78.-time*1.3+x*22.),sin(38.*x-time+y*16.));
 let base=textureSampleLevel(atlas,sampling,uv+shift*vec2f(0.001,0.002),0.).rgb;
 let stream=x+y*(0.18+(0.5-x)*0.48);
 let stripe=sin(stream*133.+time)*0.44+sin(stream*48.-time*0.8)*0.43+sin(stream*274.-time*1.3)*0.13;
 let pierce=smoothstep(0.08,0.22,y)*(1.-smoothstep(0.2,0.86,y));
 let lit=base+max(0.,stripe)*pierce*vec3f(0.115,0.14,0.075);
 let dusk=vec3f(lit.g*0.75,lit.g*0.6,lit.b+0.1);
 let night=vec3f(lit.r*0.38,lit.g*0.46,lit.b*0.81);
 return vec4f(mix(mix(lit,dusk,data.y),night,data.z),1.);
}`;
