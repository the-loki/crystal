export function finite(values: ArrayLike<number>, length: number, name: string) {
  if (values.length === length) {
    for (let i = 0; i < length; i++)
      if (!Number.isFinite(values[i]) || !Number.isFinite(Math.fround(values[i])))
        throw new RangeError(`Invalid ${name}`);
    return;
  }
  throw new RangeError(`Expected ${length} values for ${name}`);
}

export function positive(value: number, name: string) {
  if (!Number.isFinite(value) || value <= 0) throw new RangeError(`${name} must be positive`);
}

export function segments(value: number, min = 3) {
  if (!Number.isSafeInteger(value) || value < min)
    throw new RangeError(`Expected at least ${min} segments`);
}
