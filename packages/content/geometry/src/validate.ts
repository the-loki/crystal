export function positive(value: number, name: string) {
  if (!Number.isFinite(value) || value <= 0) throw new RangeError(`${name} must be positive`);
}

export function segments(value: number, min = 3) {
  if (!Number.isSafeInteger(value) || value < min)
    throw new RangeError(`Expected at least ${min} segments`);
}
