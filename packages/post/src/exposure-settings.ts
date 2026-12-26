export interface AutoExposureOptions {
  low?: number;
  high?: number;
  min?: number;
  max?: number;
  gray?: number;
  brighten?: number;
  darken?: number;
}

export interface ExposureFrame {
  dt?: number;
  preExposure?: number;
  reset?: boolean;
}

function gain(value: number) {
  return value >= 2 ** -16 && value <= 2 ** 16 && Number.isFinite(value);
}

export function exposureSettings({
  low = 0.1,
  high = 0.95,
  min = 0.25,
  max = 4,
  gray = 0.18,
  brighten = 1,
  darken = 0.25,
}: AutoExposureOptions) {
  if (!gain(min) || !gain(max) || max < min || !gain(gray) || gray > 1)
    throw RangeError("Invalid automatic exposure range");
  if (
    !(
      Number.isFinite(low) &&
      Number.isFinite(high) &&
      low >= 0 &&
      high <= 1 &&
      high - low >= 2 ** -16
    )
  )
    throw RangeError("Invalid histogram percentiles");
  if (![brighten, darken].every((n) => Number.isFinite(n) && n > 0))
    throw RangeError("Expected positive adaptation times");
  return { low, high, min, max, gray, brighten, darken };
}

export function frameFactors(
  { brighten, darken }: Required<AutoExposureOptions>,
  { dt = 1 / 60, preExposure = 1 }: ExposureFrame,
  locked: boolean,
): readonly [number, number] {
  if (!Number.isFinite(dt) || dt < 0 || !gain(preExposure))
    throw RangeError("Invalid exposure interval or pre-exposure");
  if (locked || !dt) return [0, 0];
  return [-Math.expm1(-dt / brighten), -Math.expm1(-dt / darken)];
}
