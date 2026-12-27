import { filmShader } from "./film-shader.ts";

type RGB = readonly [number, number, number];

export interface FilmOptions {
  stops?: number;
  kelvin?: number;
  tint?: number;
  toe?: number;
  shoulder?: number;
  saturation?: number;
  bleach?: number;
  shadows?: RGB;
  highlights?: RGB;
  vignette?: number;
  grain?: number;
}

type Look = Readonly<Required<FilmOptions>>;

function range(n: number, min = 0, max = 1) {
  if (!Number.isFinite(n) || n < min || n > max) throw RangeError("Invalid film control");
  return n;
}
function color(rgb: RGB): RGB {
  if (!Array.isArray(rgb) || rgb.length !== 3) throw RangeError("Expected RGB stops");
  return Object.freeze([range(rgb[0], -1), range(rgb[1], -1), range(rgb[2], -1)] as const);
}

function look({
  stops = 0,
  kelvin = 6500,
  tint = 0,
  toe = 0.5,
  shoulder = 0.5,
  saturation = 1,
  bleach = 0.5,
  shadows = [0, 0, 0],
  highlights = [0, 0, 0],
  vignette = 0,
  grain = 0,
}: FilmOptions): Look {
  return Object.freeze({
    stops: range(stops, -8, 8),
    kelvin: range(kelvin, 4000, 25000),
    tint: range(tint, -1),
    toe: range(toe),
    shoulder: range(shoulder),
    saturation: range(saturation, 0, 2),
    bleach: range(bleach),
    shadows: color(shadows),
    highlights: color(highlights),
    vignette: range(vignette),
    grain: range(grain),
  });
}

function daylight(kelvin: number): RGB {
  const t = 1000 / kelvin;
  const x =
    kelvin < 7000
      ? 0.244063 + t * (0.09911 + t * (2.9678 - 4.607 * t))
      : 0.23704 + t * (0.24748 + t * (1.9018 - 2.0064 * t));
  const y = x * (2.87 - 3 * x) - 0.275;
  const X = x / y,
    Z = (1 - x - y) / y;
  return [
    3.24097 * X - 1.53738 - 0.49861 * Z,
    -0.96924 * X + 1.87597 + 0.04156 * Z,
    0.05563 * X - 0.20398 + 1.05697 * Z,
  ];
}

function balance(s: Look): RGB {
  const neutral = daylight(6500);
  const white = daylight(s.kelvin);
  const r = neutral[0] / white[0];
  const g = (neutral[1] / white[1]) * 2 ** -s.tint;
  const b = neutral[2] / white[2];
  const y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return [r / y, g / y, b / y];
}

function pack(s: Look) {
  return Object.freeze([
    1.08 + 0.72 * s.toe,
    1.84 - 0.8 * s.shoulder,
    s.saturation,
    2 * s.bleach,
    ...balance(s),
    2 ** s.stops,
    ...s.shadows.map((ev) => 2 ** ev - 1),
    s.vignette,
    ...s.highlights.map((ev) => 2 ** ev - 1),
    s.grain,
  ]);
}

export class FilmGrade {
  readonly wgsl: string = filmShader;
  readonly #authored: Look;
  #current: Look;
  #values: readonly number[];

  constructor(options: FilmOptions = {}) {
    this.#authored = look(options);
    this.#current = this.#authored;
    this.#values = pack(this.#current);
  }

  get values() {
    return this.#values;
  }

  inspect() {
    return this.#current;
  }

  configure(patch: FilmOptions) {
    this.#current = look({ ...this.#current, ...patch });
    this.#values = pack(this.#current);
  }

  reset() {
    this.configure(this.#authored);
  }
}
