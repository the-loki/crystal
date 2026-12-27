import { compileGraph, type GraphOptions, type Pass, type RenderPlan } from "./plan.ts";

export type GraphSettings = Readonly<Record<string, string>>;
type Choices = Readonly<Record<string, readonly string[]>>;
type Builder<T> = (settings: GraphSettings) => readonly Pass<T>[];
export type GraphExtension<T> = (
  passes: readonly Pass<T>[],
  settings: GraphSettings,
) => readonly Pass<T>[];
export interface RenderGraphOptions extends GraphOptions {
  readonly choices?: Choices;
}

function defaults(choices: Choices) {
  return Object.fromEntries(
    Object.entries(choices).map(([key, values]) => {
      if (
        !/^[a-zA-Z][a-zA-Z0-9._-]{0,63}$/.test(key) ||
        Object.hasOwn(Object.prototype, key) ||
        !values.length ||
        new Set(values).size !== values.length ||
        values.some((v) => typeof v !== "string" || !v.trim() || v.length > 128)
      )
        throw RangeError(`Invalid graph choices: ${key}`);
      return [key, values[0]];
    }),
  );
}

function seal<T>(source: readonly Pass<T>[]) {
  return Object.freeze(
    source.map((p) =>
      Object.freeze({
        name: p.name,
        reads: Object.freeze([...(p.reads ?? [])]),
        writes: Object.freeze([...(p.writes ?? [])]),
        sideEffect: !!p.sideEffect,
        run: p.run.bind(p),
      }),
    ),
  );
}

export class RenderGraph<T> {
  readonly #build: Builder<T>;
  readonly #options: GraphOptions;
  readonly #choices: Choices;
  #extensions = new Map<string, GraphExtension<T>>();
  #plan: RenderPlan<T>;
  #selection: GraphSettings;
  #revision = 1;
  #state: "idle" | "compiling" | "executing" = "idle";

  constructor(options: RenderGraphOptions, build: Builder<T>) {
    this.#options = { inputs: [...(options.inputs ?? [])], outputs: [...options.outputs] };
    this.#build = build;
    this.#choices = structuredClone(options.choices ?? {});
    this.#selection = Object.freeze(defaults(this.#choices));
    this.#plan = this.#compile(this.#selection, this.#extensions);
  }

  #available() {
    if (this.#state !== "idle") throw Error(`Graph is ${this.#state}`);
  }

  #compile(settings: GraphSettings, extensions: ReadonlyMap<string, GraphExtension<T>>) {
    this.#available();
    this.#state = "compiling";
    try {
      let passes = seal(this.#build(settings));
      for (const transform of extensions.values()) passes = seal(transform(passes, settings));
      return compileGraph(passes, this.#options);
    } finally {
      this.#state = "idle";
    }
  }

  #change(extensions: Map<string, GraphExtension<T>>) {
    const plan = this.#compile(this.#selection, extensions);
    this.#extensions = extensions;
    this.#plan = plan;
    this.#revision++;
  }

  use(name: string, extension: GraphExtension<T>) {
    if (!name.trim() || this.#extensions.has(name))
      throw Error(`Empty or duplicate graph extension: ${name}`);
    this.#change(new Map(this.#extensions).set(name, extension));
    let installed = true;
    return () => {
      if (!installed) return;
      const next = new Map(this.#extensions);
      next.delete(name);
      this.#change(next);
      installed = false;
    };
  }

  #candidate(patch: Partial<GraphSettings>) {
    this.#available();
    const next = { ...this.#selection };
    let changed = false;
    for (const [key, value] of Object.entries(patch)) {
      if (
        value === undefined ||
        !Object.hasOwn(this.#choices, key) ||
        !this.#choices[key].includes(value)
      )
        throw RangeError(`Unknown graph choice: ${key}`);
      if (this.#selection[key] !== value) changed = true;
      next[key] = value;
    }
    if (!changed) return { selection: this.#selection, plan: this.#plan };
    const selection = Object.freeze(next);
    return { selection, plan: this.#compile(selection, this.#extensions) };
  }

  select(patch: Partial<GraphSettings>, revision = this.#revision) {
    if (revision !== this.#revision) throw Error("Graph revision changed");
    const { selection, plan } = this.#candidate(patch);
    if (plan !== this.#plan) {
      this.#plan = plan;
      this.#selection = selection;
      this.#revision++;
    }
    return this.inspect();
  }
  inspect() {
    return {
      revision: this.#revision,
      selection: { ...this.#selection },
      choices: structuredClone(this.#choices),
      extensions: [...this.#extensions.keys()],
      ...this.#plan.inspect(),
    };
  }
  preview(patch: Partial<GraphSettings> = {}) {
    const { selection, plan } = this.#candidate(patch);
    return {
      revision: this.#revision,
      selection: { ...selection },
      ...plan.inspect(),
      ...plan.explain(),
    };
  }
  get revision() {
    return this.#revision;
  }
  get selection() {
    return this.#selection;
  }
  slots(formats: Readonly<Record<string, string>>) {
    return this.#plan.slots(formats);
  }
  run(context: T) {
    this.#available();
    this.#state = "executing";
    try {
      this.#plan.run(context);
    } finally {
      this.#state = "idle";
    }
  }
}
