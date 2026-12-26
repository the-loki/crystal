export function invert(values: Float32Array) {
  const rows = Array.from({ length: 4 }, (_, r) =>
    Array.from({ length: 8 }, (_, c) => (c < 4 ? values[c * 4 + r] : Number(c - 4 === r))),
  );
  for (let col = 0; col < 4; col++) {
    let pivot = col;
    for (let r = col + 1; r < 4; r++)
      if (Math.abs(rows[r][col]) > Math.abs(rows[pivot][col])) pivot = r;
    [rows[col], rows[pivot]] = [rows[pivot], rows[col]];
    const scale = rows[col][col];
    if (!scale) throw RangeError("Singular camera matrix");
    for (let c = 0; c < 8; c++) rows[col][c] /= scale;
    for (let r = 0; r < 4; r++) {
      if (col === r) continue;
      const factor = rows[r][col];
      for (let c = 0; c < 8; c++) rows[r][c] -= factor * rows[col][c];
    }
  }
  const inverse = Float32Array.from({ length: 16 }, (_, i) => rows[i % 4][4 + Math.floor(i / 4)]);
  if (!inverse.every(Number.isFinite)) throw RangeError("Invalid inverse camera matrix");
  return inverse;
}

export function multiply(a: Float32Array, b: Float32Array) {
  const out = new Float32Array(16);
  for (let c = 0; c < 4; c++) {
    for (let row = 0; row < 4; row++) {
      let sum = 0;
      for (let k = 0; k < 4; k++) sum += a[k * 4 + row] * b[c * 4 + k];
      out[c * 4 + row] = sum;
    }
  }
  return out;
}
