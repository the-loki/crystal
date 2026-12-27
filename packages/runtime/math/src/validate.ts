export function finite(values: ArrayLike<number>, length: number, name: string) {
  if (values.length === length) {
    for (let i = 0; i < length; i++)
      if (!Number.isFinite(values[i]) || !Number.isFinite(Math.fround(values[i])))
        throw new RangeError(`Invalid ${name}`);
    return;
  }
  throw new RangeError(`Expected ${length} values for ${name}`);
}
