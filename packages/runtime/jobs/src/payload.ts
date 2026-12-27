// Walk only records, arrays and binary views. Enumerating typed arrays would visit each sample.
function buffers(input: unknown) {
  const found = new Set<ArrayBuffer>();
  const objects = new Set<unknown>([input]);
  for (const value of objects) {
    if (!value || typeof value !== "object") continue;
    if (value instanceof ArrayBuffer || ArrayBuffer.isView(value)) {
      const data = ArrayBuffer.isView(value) ? value.buffer : value;
      if (!(data instanceof ArrayBuffer)) throw TypeError("Jobs cannot snapshot shared buffers");
      found.add(data);
      continue;
    }
    const prototype = Object.getPrototypeOf(value);
    if (!Array.isArray(value) && prototype !== Object.prototype && prototype !== null)
      throw TypeError("Expected plain job data without shared buffers");
    for (const key of Object.keys(value)) {
      const property = Object.getOwnPropertyDescriptor(value, key);
      if (!property || !("value" in property)) throw TypeError("Job inputs cannot use accessors");
      if (typeof property.value === "object") objects.add(property.value);
    }
  }
  return found;
}

export function measure(input: unknown, transfer: readonly ArrayBuffer[], extra = 0) {
  const data = buffers(input);
  if (new Set(transfer).size !== transfer.length) throw TypeError("Duplicate job transfer");
  for (const buffer of transfer)
    if (!data.has(buffer)) throw TypeError("Transfer must be an ArrayBuffer in the input");
  let bytes = extra;
  for (const buffer of data) bytes += buffer.byteLength;
  return { bytes, buffers: [...data] };
}
