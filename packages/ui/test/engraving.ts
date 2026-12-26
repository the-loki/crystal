type Pen = OffscreenCanvasRenderingContext2D;

export function plate(c: Pen) {
  const wash = c.createRadialGradient(640, 345, 55, 640, 345, 780);
  wash.addColorStop(0, "#182c3a");
  wash.addColorStop(0.56, "#0e1c28");
  wash.addColorStop(1, "#03080d");
  c.fillStyle = wash;
  c.fillRect(0, 0, 1280, 720);
  c.fillStyle = "#89a8b010";
  for (let x = 0; x < 1280; x += 3) for (let y = 0; y < 720; y += 3) c.fillRect(x, y, 1, 1);
  for (const x of [0, 1280]) {
    c.save();
    c.translate(x, 0);
    if (x) c.scale(-1, 1);
    c.fillStyle = "#040a10a6";
    c.fill(new Path2D("M0 79 H302 L356 128 V608 L302 658 H0Z"));
    c.strokeStyle = "#69849448";
    c.lineWidth = 1;
    c.stroke(new Path2D("M0 79 H302 L356 128 M356 608 L302 658 H0"));
    c.restore();
  }
  c.translate(640, 369);
  for (const [r, stroke, width] of [
    [297, "#0c1821", 14],
    [297, "#233c49", 1],
    [290, "#040b10", 6],
    [285, "#435866", 1],
    [282, "#061117", 3],
  ] as const) {
    c.beginPath();
    c.arc(0, 0, r, 0, Math.PI * 2);
    c.strokeStyle = stroke;
    c.lineWidth = width;
    c.stroke();
  }
  const face = c.createRadialGradient(0, 0, 90, 0, 0, 280);
  face.addColorStop(0, "#080f17");
  face.addColorStop(0.8, "#0f202b");
  face.addColorStop(1, "#03070a");
  c.fillStyle = face;
  c.beginPath();
  c.arc(0, 0, 280, 0, Math.PI * 2);
  c.fill();
  c.lineWidth = 0.56;
  c.strokeStyle = "#4e95a02b";
  for (let r = 195; r < 255; r += 3) {
    c.beginPath();
    c.arc(0, 0, r, 0, Math.PI * 2);
    c.stroke();
  }
}

export function course(c: Pen) {
  c.scale(1 / 24, 1 / 24);
  c.lineWidth = 1;
  for (let j = -18; j < 47; j++) {
    c.beginPath();
    for (let i = 0; i <= 100; i++) {
      const a = i / 100,
        b = j * 0.034;
      const x = a * 570;
      const y =
        495 * b +
        Math.sin(9 * a + b * 4.5) * 43 +
        Math.cos(a * 18 + b * 6) * 21 +
        47 * Math.sin(6 * a - 8 * b);
      c.lineTo(x, y);
    }
    c.strokeStyle = "#43738440";
    c.stroke();
  }
  const fade = c.createRadialGradient(285, 272, 158, 285, 272, 278);
  fade.addColorStop(0, "#fff");
  fade.addColorStop(1, "#ffffff00");
  c.globalCompositeOperation = "destination-in";
  c.fillStyle = fade;
  c.fillRect(0, 0, 576, 576);
  c.globalCompositeOperation = "source-over";
  const track = new Path2D(
    "M208 439 L80 366 Q29 340 51 299 L122 161 Q150 112 199 125 L357 172 C394 180 411 157 428 119 C453 62 534 87 525 143 L497 293 Q490 339 450 325 L371 296 Q330 281 336 330 L340 389 Q344 436 303 459 Q275 476 208 439Z",
  );
  for (const [width, color] of [
    [34, "#030b10"],
    [25, "#345664"],
    [17, "#0b1b22"],
    [10, "#99afb8"],
  ] as const) {
    c.lineWidth = width;
    c.strokeStyle = color;
    c.stroke(track);
  }
  c.lineWidth = 11;
  c.strokeStyle = "#67fff3";
  c.shadowColor = "#0bfde7";
  c.shadowBlur = 12;
  c.stroke(
    new Path2D(
      "M208 439 L80 366 Q29 340 51 299 L122 161 Q150 112 199 125 L357 172 C394 180 411 157 428 119 C453 62 534 87 525 143 L508 235",
    ),
  );
  c.fillStyle = "#50ffee55";
  c.beginPath();
  c.arc(508, 235, 52, 0, Math.PI * 2);
  c.fill();
  c.shadowBlur = 0;
  c.fillStyle = "#fff";
  c.fill(new Path2D("M499 267 L488 210 L510 224 L538 214Z"));
  c.translate(208, 439);
  c.rotate(0.52);
  c.fillStyle = "#fff";
  for (let i = 0; i < 16; i++)
    if (((i % 4) + Math.floor(i / 4)) % 2 === 0)
      c.fillRect(((i % 4) - 2) * 9, (Math.floor(i / 4) - 2) * 9, 9, 9);
}

export function chassis(c: Pen) {
  c.translate(12, 12);
  c.scale(0.046, 0.046);
  const body = c.createLinearGradient(-110, 0, 110, 0);
  for (const [at, color] of [
    [0, "#061420"],
    [0.08, "#84a6b6"],
    [0.18, "#283947"],
    [0.45, "#82a3af"],
    [0.62, "#546f7f"],
    [0.84, "#13242e"],
    [0.94, "#92a7a9"],
    [1, "#021423"],
  ] as const)
    body.addColorStop(at, color);
  for (const sign of [1, -1]) {
    c.save();
    c.scale(sign, 1);
    for (const [y, paint] of [
      [-137, "#60f1e0"],
      [130, "#f6ac54"],
    ] as const) {
      c.shadowColor = paint;
      c.shadowBlur = 19;
      c.fillStyle = paint;
      c.beginPath();
      c.roundRect(85, y - 50, 38, 100, 7);
      c.fill();
      c.shadowBlur = 0;
      c.fillStyle = "#05141c";
      for (let i = 0; i < 13; i++) c.fillRect(88, y - 45 + i * 7, 32, 2);
    }
    c.restore();
  }
  c.fillStyle = body;
  c.lineWidth = 1.2;
  c.strokeStyle = "#cfefff";
  const hull = new Path2D(
    "M0 -229 C81 -229 84 -186 90 -134 L95 -87 L81 -42 L76 22 L99 88 L101 177 Q92 222 0 224 Q-92 222 -101 177 L-99 88 L-76 22 L-81 -42 L-95 -87 L-90 -134 C-84 -186 -81 -229 0 -229 Z",
  );
  c.fill(hull);
  c.stroke(hull);
  for (const sign of [1, -1]) {
    c.save();
    c.scale(sign, 1);
    c.fillStyle = "#07141d";
    c.fill(
      new Path2D(
        "M78 -87 L69 64 L52 26 L57 -27Z M40 -200 L47 -147 L29 -131Z M68 71 L61 135 L89 93Z",
      ),
    );
    c.fillStyle = "#d0edf7";
    c.fill(new Path2D("M84 -75 L112 -68 L114 -58 L82 -64Z"));
    c.fillStyle = "#102933";
    c.fill(new Path2D("M85 -71 L110 -66 L110 -63 L85 -66Z M74 75 L93 151 L92 90Z"));
    c.strokeStyle = "#9bd8e466";
    c.lineWidth = 1;
    c.stroke(new Path2D("M78 -165 L64 -110 M49 -96 L33 -41 M83 -52 L82 31 L94 61"));
    c.fillStyle = "#c9ffff";
    c.shadowColor = "#71f5ff";
    c.shadowBlur = 16;
    c.fill(new Path2D("M21 -218 Q67 -221 80 -169 L60 -190Z"));
    c.shadowBlur = 0;
    c.strokeStyle = "#04121b";
    c.beginPath();
    c.moveTo(19, -194);
    c.lineTo(26, -114);
    c.stroke();
    c.restore();
  }
  c.fillStyle = "#07111e";
  c.fill(
    new Path2D("M-71 -99 Q0 -138 71 -99 L47 -26 Q0 -42 -47 -26Z M-46 64 L46 64 L58 155 H-58Z"),
  );
  c.fillStyle = "#111c28";
  c.fill(new Path2D("M-47 -14 Q0 -29 47 -14 L37 52 H-37Z"));
  c.fillStyle = "#86abb828";
  c.fill(new Path2D("M-64 -96 Q0 -124 51 -97 L23 -75 L-53 -56Z M-44 -10 Q-1 -30 38 -14 L-37 27Z"));
  c.fillStyle = "#c0dce0";
  c.fill(new Path2D("M-16 -172 L0 -186 L16 -172 L0 -180Z"));
  c.fillStyle = "#78d8de";
  for (let y = 82; y < 150; y += 10) c.fillRect(-39, y, 78, 2);
  c.fillStyle = "#ff633b";
  c.shadowColor = "#ff6534";
  c.shadowBlur = 12;
  c.fillRect(-76, 198, 152, 7);
  c.shadowBlur = 0;
  c.fillStyle = "#152633";
  c.fillRect(-111, 209, 222, 21);
  c.strokeStyle = "#879baf";
  c.strokeRect(-111, 209, 222, 21);
}
