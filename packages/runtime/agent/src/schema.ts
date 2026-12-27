import type { Optional } from "@crystal/core";
import { type Failure, failure } from "./result.ts";

declare const value: unique symbol;

interface Typed<T> {
  readonly [value]?: T;
}
type Bounds = { minimum?: number; maximum?: number };
type NumberRule = { type: "number" | "integer" } & Bounds;
type Length = { minLength?: number; maxLength?: number };
type Count = { minItems?: number; maxItems?: number };
type StringRule = { type: "string"; enum?: readonly string[] } & Length;
type ArrayRule = { type: "array"; items: Schema } & Count;
type ChoiceRule = { type?: never; anyOf: readonly Schema[] };

interface ObjectRule {
  type: "object";
  properties: Record<string, Schema>;
  required: string[];
  additionalProperties: false;
}

export type Schema<T = unknown> = (
  | NumberRule
  | ObjectRule
  | StringRule
  | ArrayRule
  | ChoiceRule
  | { type: "boolean" }
) &
  Typed<T>;
export type ObjectSchema<T extends object = object> = ObjectRule & Typed<T>;

type OptionalField<T> = { optional: Schema<T> };
type Fields = Record<string, Schema | OptionalField<unknown>>;
type Infer<S> = S extends OptionalField<infer T> ? T : S extends Typed<infer T> ? T : never;
type OptionalKeys<F> = { [K in keyof F]: F[K] extends OptionalField<unknown> ? K : never }[keyof F];
type Input<F extends Fields> = {
  [K in Exclude<keyof F, OptionalKeys<F>>]: Infer<F[K]>;
} & { [K in OptionalKeys<F>]?: Infer<F[K]> };

type Vectors = {
  2: readonly [number, number];
  3: readonly [number, number, number];
  4: readonly [number, number, number, number];
};
export const schema = {
  vector<N extends keyof Vectors>(size: N, bounds: Bounds = {}): Schema<Vectors[N]> {
    return { type: "array", items: { ...bounds, type: "number" }, minItems: size, maxItems: size };
  },
  number(bounds: Bounds = {}): Schema<number> {
    return { ...bounds, type: "number" };
  },
  integer(bounds: Bounds = {}): Schema<number> {
    return { ...bounds, type: "integer" };
  },
  string(length: Length = {}): Schema<string> {
    return { ...length, type: "string" };
  },
  enum<const S extends string>(choices: readonly S[]): Schema<S> {
    return { type: "string", enum: choices };
  },
  anyOf<const S extends readonly Schema[]>(anyOf: S): Schema<Infer<S[number]>> {
    return { anyOf };
  },
  boolean(): Schema<boolean> {
    return { type: "boolean" };
  },
  array<T>(items: Schema<T>, count: Count = {}): Schema<T[]> {
    return { ...count, type: "array", items };
  },
  optional<T>(field: Schema<T>): OptionalField<T> {
    return { optional: field };
  },
  object<F extends Fields>(fields: F): ObjectSchema<Input<F>> {
    const required: string[] = [];
    const properties = Object.fromEntries(
      Object.entries(fields).map(([key, field]) => {
        if ("optional" in field) return [key, field.optional];
        required.push(key);
        return [key, field];
      }),
    );
    return { type: "object", properties, required, additionalProperties: false };
  },
};
export function isRecord(data: unknown): data is Record<string, unknown> {
  if (data === null || typeof data !== "object") return false;
  const proto = Object.getPrototypeOf(data);
  return proto === Object.prototype || proto === null;
}

function fieldPath(path: string, key: string) {
  return `${path}/${key.replaceAll("~", "~0").replaceAll("/", "~1")}`;
}

function checkProperties(rule: ObjectRule, data: unknown, path: string): Optional<Failure> {
  if (!isRecord(data)) return failure("INVALID_ARGUMENT", "Expected an object.", path);
  for (const key of rule.required) {
    if (!Object.hasOwn(data, key))
      return failure("INVALID_ARGUMENT", "Required property is missing.", fieldPath(path, key));
  }
  for (const key of Object.keys(data)) {
    const next = fieldPath(path, key);
    if (!Object.hasOwn(rule.properties, key))
      return failure("INVALID_ARGUMENT", "Unexpected property.", next);
    const error = validate(rule.properties[key], data[key], next);
    if (error) return error;
  }
}

function checkArray(rule: ArrayRule, data: unknown, path: string): Optional<Failure> {
  if (!Array.isArray(data)) return failure("INVALID_ARGUMENT", "Expected an array.", path);
  if (data.length < (rule.minItems ?? 0) || data.length > (rule.maxItems ?? Infinity))
    return failure("INVALID_ARGUMENT", "Array length is out of range.", path);
  for (let i = 0; i < data.length; i++) {
    const error = validate(rule.items, data[i], `${path}/${i}`);
    if (error) return error;
  }
}

function checkText(rule: StringRule, data: unknown, path: string): Optional<Failure> {
  if (typeof data !== "string") return failure("INVALID_ARGUMENT", "Expected a string.", path);
  const length = Array.from(data).length;
  if (length < (rule.minLength ?? 0) || length > (rule.maxLength ?? Infinity))
    return failure("INVALID_ARGUMENT", "String length is out of range.", path);
  if (rule.enum && !rule.enum.includes(data))
    return failure("INVALID_ARGUMENT", "Unknown choice.", path);
}

export function validate(rule: Schema, data: unknown, path = ""): Optional<Failure> {
  switch (rule.type) {
    case undefined:
      if (!rule.anyOf.some((item) => !validate(item, data, path)))
        return failure("INVALID_ARGUMENT", "No allowed variant matched.", path);
      return;
    case "object":
      return checkProperties(rule, data, path);
    case "array":
      return checkArray(rule, data, path);
    case "string":
      return checkText(rule, data, path);
    case "boolean":
      return typeof data === "boolean"
        ? undefined
        : failure("INVALID_ARGUMENT", "Expected a boolean.", path);
    case "integer":
    case "number":
      if (typeof data !== "number" || !Number.isFinite(data))
        return failure("INVALID_ARGUMENT", "Expected a finite number.", path);
      if (rule.type === "integer" && !Number.isSafeInteger(data))
        return failure("INVALID_ARGUMENT", "Expected a safe integer.", path);
      if (data < (rule.minimum ?? -Infinity) || data > (rule.maximum ?? Infinity))
        return failure(
          "INVALID_ARGUMENT",
          `Expected a number within [${rule.minimum ?? "-∞"}, ${rule.maximum ?? "∞"}].`,
          path,
        );
  }
}

function validRange(minimum: Optional<number>, maximum: Optional<number>, count = false) {
  const valid = (n: Optional<number>) =>
    n === undefined || (count ? Number.isSafeInteger(n) && n >= 0 : Number.isFinite(n));
  return valid(minimum) && valid(maximum) && (minimum ?? -Infinity) <= (maximum ?? Infinity);
}

function choicesValid(choices: Optional<readonly string[]>) {
  return (
    choices === undefined ||
    (Array.isArray(choices) &&
      choices.length > 0 &&
      new Set(choices).size === choices.length &&
      choices.every((c) => typeof c === "string"))
  );
}

export function supported(rule: Schema, depth = 0): boolean {
  if (depth > 24 || !isRecord(rule)) return false;
  const only = (...keys: string[]) =>
    Object.keys(rule).every((key) => key === "type" || keys.includes(key));
  switch (rule.type) {
    case undefined:
      return (
        Object.keys(rule).length === 1 &&
        Array.isArray(rule.anyOf) &&
        rule.anyOf.length > 0 &&
        rule.anyOf.every((variant) => supported(variant, depth + 1))
      );
    case "object":
      return (
        only("properties", "required", "additionalProperties") &&
        isRecord(rule.properties) &&
        rule.additionalProperties === false &&
        Array.isArray(rule.required) &&
        new Set(rule.required).size === rule.required.length &&
        rule.required.every(
          (key) => typeof key === "string" && Object.hasOwn(rule.properties, key),
        ) &&
        Object.values(rule.properties).every((field) => supported(field, depth + 1))
      );
    case "array":
      return (
        only("items", "minItems", "maxItems") &&
        validRange(rule.minItems, rule.maxItems, true) &&
        supported(rule.items, depth + 1)
      );
    case "number":
    case "integer":
      return only("minimum", "maximum") && validRange(rule.minimum, rule.maximum);
    case "string":
      return (
        only("minLength", "maxLength", "enum") &&
        validRange(rule.minLength, rule.maxLength, true) &&
        choicesValid(rule.enum)
      );
    case "boolean":
      return only();
    default:
      return false;
  }
}
