import { allocate, lifetimes } from "./slots.ts";
export interface Pass<T> {
  readonly name: string;
  readonly reads?: readonly string[];
  readonly writes?: readonly string[];
  readonly sideEffect?: boolean;
  run(context: T): void;
}

export interface GraphOptions {
  readonly inputs?: readonly string[];
  readonly outputs: readonly string[];
}

export interface PassTiming {
  name: string;
  cpuEncodeMs: number;
  failed: boolean;
}

type Observer = (timing: PassTiming) => void;
const observers: Observer[] = [];

// Encoding is synchronous. Never carry an observer across a promise or another frame.
export function tracePasses(observe: Observer, encode: () => void) {
  observers.push(observe);
  try {
    encode();
  } finally {
    observers.pop();
  }
}

function indexPasses<T>(passes: readonly Pass<T>[], inputs: Set<string>) {
  const names = new Set<string>();
  const producer = new Map<string, Pass<T>>();
  for (const pass of passes) {
    if (!pass.name || names.has(pass.name)) throw Error(`Invalid or duplicate pass: ${pass.name}`);
    names.add(pass.name);
    for (const name of pass.writes ?? []) {
      if (!name || inputs.has(name) || producer.has(name))
        throw Error(`Resource already defined or empty: ${name}`);
      producer.set(name, pass);
    }
  }
  return producer;
}

function orderPasses<T>(passes: readonly Pass<T>[], options: GraphOptions) {
  const inputs = new Set(options.inputs);
  const producer = indexPasses(passes, inputs);
  const visited = new Set<Pass<T>>();
  const active = new Set<string>();
  function visit(pass: Pass<T>) {
    if (visited.has(pass)) return;
    if (active.has(pass.name)) throw Error(`Pass cycle: ${[...active, pass.name].join(" -> ")}`);
    active.add(pass.name);
    for (const name of pass.reads ?? []) requireResource(name, pass.name);
    active.delete(pass.name);
    visited.add(pass);
  }
  function requireResource(name: string, reader: string) {
    if (inputs.has(name)) return;
    const pass = producer.get(name);
    if (!pass) throw Error(`Missing resource ${name} required by ${reader}`);
    visit(pass);
  }
  for (const output of options.outputs) requireResource(output, "output");
  for (const pass of passes) if (pass.sideEffect) visit(pass);
  const ordered = [...visited];
  // Validate dormant passes too, so toggling a feature cannot reveal a broken reference.
  for (const pass of passes) visit(pass);
  return ordered;
}

export function compileGraph<T>(passes: readonly Pass<T>[], options: GraphOptions) {
  const ordered = orderPasses(passes, options);
  const ranges = lifetimes(ordered, options.outputs);
  const culled = passes.filter((pass) => !ordered.includes(pass)).map((pass) => pass.name);
  return {
    slots: (formats: Readonly<Record<string, string>>) => allocate(ranges, formats),
    run(context: T) {
      const observe = observers.at(-1);
      if (!observe) {
        for (const pass of ordered) pass.run(context);
        return;
      }
      for (const pass of ordered) {
        const start = performance.now();
        let failed = true;
        try {
          pass.run(context);
          failed = false;
        } finally {
          observe({ cpuEncodeMs: performance.now() - start, name: pass.name, failed });
        }
      }
    },
    inspect: () => ({ culled: [...culled], passes: ordered.map((pass) => pass.name) }),
  };
}

export type RenderPlan<T> = ReturnType<typeof compileGraph<T>>;
