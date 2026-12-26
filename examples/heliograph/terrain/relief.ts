export function packRelief(data: Uint8Array) {
  if (data.length % 4) throw RangeError("Incomplete terrain texel");
  const packed = new Uint8Array(data.length / 2);
  const n = data.length / 4;
  for (let i = 0; i < n; i++) {
    const p = i * 4;
    packed[i] = (Math.round(data[p] / 17) << 4) | Math.round(data[p + 1] / 17);
    packed[i + n] = (Math.round(data[p + 2] / 17) << 4) | Math.round(data[p + 3] / 17);
  }
  return packed;
}

export function unpackRelief(bytes: Uint8Array) {
  if (bytes.length % 2) throw RangeError("Incomplete terrain texel");
  const out = new Uint8Array(bytes.length * 2);
  const n = bytes.length / 2;
  for (let i = 0; i < n; i++) {
    const a = bytes[i],
      b = bytes[i + n],
      p = i * 4;
    out[p] = (a >> 4) * 17;
    out[p + 1] = (a & 15) * 17;
    out[p + 2] = (b >> 4) * 17;
    out[p + 3] = (b & 15) * 17;
  }
  return out;
}
