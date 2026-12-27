const planet = 6360;
const lunar = [0.45, 0.67, 1];
const ray = [0.005802, 0.013558, 0.0331];
const absorption = [0.00065, 0.001881, 0.000085];
const dust = [0.947, 1, 1.066];
const bands = [0, 2.25, 9.6, 22];
const fractions = [0, 0.47, 0.41, 0.12];

// Integrate the direct beam in kilometres, matching the spherical-shell shader.
export function illuminate(data: Float32Array, offset: number, body: number, h: number) {
  const r = planet + h;
  let b = r * data[body + 1];
  const horizon = -Math.sqrt(h * (2 * planet + h));
  const radius = data[56] * data[23 + body] * planet;
  let visible = b < horizon ? 0 : 1;
  if (radius > 0 && Math.abs(b - horizon) < radius) {
    const t = 0.5 + (b - horizon) / (2 * radius);
    visible = t * t * (3 - 2 * t);
    // Shift the sampled beam towards the visible cap of a rising source.
    b += radius * (1 - t);
  }
  const irradiance = visible * data[body + 3];
  let rayDepth = 0,
    mieDepth = 0,
    ozoneDepth = 0,
    dustDepth = 0;
  if (irradiance > 0) {
    const length = Math.sqrt(b * b + (100 - h) * (2 * planet + 100 + h)) - b;
    const closest = Math.max(0, -b / length);
    for (let i = 0; i < 24; i++) {
      const u = (i + 0.5) / 24;
      const t = length * u ** 2;
      const step = (length * (2 * i + 1)) / 576;
      const y = Math.max(0, Math.sqrt(r * r + t * (t + 2 * b)) - planet);
      rayDepth += step * Math.exp(-y / 8);
      mieDepth += step * Math.exp(-y / 1.2);
      ozoneDepth += step * Math.max(0, 1 - Math.abs(y - 25) / 15);
      if (data[57]) {
        // Integrate dust separately so a thin layer never changes the
        // optical depth of the other media as its strength fades to zero.
        const delta = u - closest;
        const slope = (delta / (delta < 0 ? closest : 1 - closest)) ** 2;
        const d = length * (closest + delta * slope);
        const height = Math.max(0, Math.sqrt(r * r + d * (d + 2 * b)) - planet);
        dustDepth += ((length * slope) / 8) * Math.exp(-height / data[58]);
      }
    }
  }
  for (let i = 0; i < 3; i++) {
    const tau =
      data[8] * ray[i] * rayDepth +
      data[9] * 0.00444 * mieDepth +
      data[10] * absorption[i] * ozoneDepth +
      (data[57] * dust[i] * dustDepth) / data[58];
    data[offset + i] = (body === 0 ? data[12 + i] : lunar[i]) * irradiance * Math.exp(-tau);
  }
}

// Approximate hemispheric fill without a GPU readback. Sample each band near
// its optical centroid so that the upper air stays lit after the ground darkens.
export function diffuseLight(data: Float32Array) {
  const h = data[15];
  const result = [0, 0, 0];
  const molecular = data[8] * 8 * Math.exp(-h / 8);
  const aerosol = data[9] * 0.003996 * 1.2 * Math.exp(-h / 1.2);
  const sand = data[57] * Math.exp(-h / data[58]);
  const boundary = (0.75 * (1.2 * aerosol + data[58] * sand)) / Math.max(1e-8, aerosol + sand);
  for (let level = 0; level < 4; level++) {
    const y = h + (level ? bands[level] : boundary);
    illuminate(data, 28, 0, Math.min(99, y));
    for (let i = 0; i < 3; i++) {
      const tau =
        level === 0
          ? aerosol + sand * dust[i] * (0.98 - i * 0.024)
          : molecular * ray[i] * fractions[level];
      result[i] += tau * data[28 + i];
    }
  }
  // Approximate the daylight arriving from sunlit upper columns. For
  // shallow solar depression the Earth's shadow rises by R * sin(e)^2 / 2.
  const shadow = 0.5 * planet * Math.min(0, data[1]) ** 2;
  const twilight =
    0.037 * Math.exp(-shadow / 18 - 190 * Math.max(0, data[1] + 0.012) ** 2 - sand * 2.9);
  const fill = 0.12 + 0.78 / (1 + Math.exp(95 * (data[1] + 0.021)));
  for (let i = 0; i < 3; i++) {
    const tau = molecular * ray[i] + aerosol + sand;
    const transfer = (0.245 * (1 + data[16 + i] * 0.6)) / (1 + tau * 0.48);
    const twilightLight =
      twilight *
      data[3] *
      data[12 + i] *
      (1 - Math.exp(-molecular * ray[i])) *
      Math.exp(-data[10] * absorption[i] * 68);
    data[60 + i] = twilightLight * data[56] * (1 - data[55]);
    result[i] =
      result[i] * transfer +
      twilightLight * fill +
      (0.012 + 0.018 * i) * data[7] +
      data[19] * (0.001 + i * 0.002);
  }
  return result;
}
