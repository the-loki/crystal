// Two byte planes keep small differences together for gzip. Only one row is needed as history.
function predict(left: number, up: number, corner: number) {
  return Math.max(Math.min(left, up), Math.min(Math.max(left, up), left + up - corner));
}
function check(samples: number, width: number) {
  if (!Number.isSafeInteger(width) || width < 1 || samples < width || samples % width)
    throw RangeError("Incomplete terrain row");
}
export function encodeRelief(values: Float32Array, width: number) {
  check(values.length, width);
  const size = values.length;
  const bytes = new Uint8Array(2 * size),
    row = new Uint16Array(width);
  for (let i = 0; i < size; ) {
    let left = 0,
      corner = 0;
    for (let j = 0; j < width; j++, i++) {
      const h = values[i];
      if (!(h >= -32 && h <= 3615)) throw RangeError("Elevation outside the survey range");
      const n = Math.round(h < 32 ? (h + 32) * 128 : 8192 + (h - 32) * 16);
      const up = row[j];
      const delta = ((n - predict(left, up, corner)) << 16) >> 16;
      const code = (delta << 1) ^ (delta >> 15);
      bytes[i] = code;
      bytes[i + size] = code >> 8;
      corner = up;
      row[j] = left = n;
    }
  }
  return bytes;
}
export function decodeRelief(bytes: Uint8Array, width: number) {
  const size = bytes.length / 2;
  check(size, width);
  const values = new Float32Array(size),
    row = new Uint16Array(width);
  for (let i = 0; i < size; ) {
    let left = 0,
      corner = 0;
    for (let j = 0; j < width; j++, i++) {
      const up = row[j],
        code = bytes[i] | (bytes[i + size] << 8);
      const n = (predict(left, up, corner) + ((code >> 1) ^ -(code & 1))) & 65535;
      values[i] = n < 8192 ? n / 128 - 32 : 32 + (n - 8192) / 16;
      corner = up;
      row[j] = left = n;
    }
  }
  return values;
}
