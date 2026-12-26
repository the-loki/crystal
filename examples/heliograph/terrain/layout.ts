export const spacing = 8;
export const border = 128;
export const side = 4097 + 2 * border;
export const limit = 16000;

export function samplePosition(i: number) {
  const n = i - (side - 1) / 2;
  const k = Math.max(0, Math.abs(n) - 2048);
  return (n + Math.sign(n) * ((k * (k - 1)) / 2)) * spacing;
}
export const plateau = {
  width: side,
  height: side,
  spacing,
  border,
  origin: [samplePosition(0), samplePosition(0)],
} as const;
