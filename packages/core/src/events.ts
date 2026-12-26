declare const payload: unique symbol;
export interface EventType<T> {
  readonly [payload]: T;
  readonly name: string;
}

export function event<T>(name: string): EventType<T> {
  if (!name.trim()) throw Error("An event needs a name");
  return Object.freeze({ name }) as EventType<T>;
}

interface Entry<T> {
  sequence: number;
  value: T;
}

export interface StepEvents {
  emit<T>(type: EventType<T>, value: NoInfer<T>): void;
  read<T>(type: EventType<T>): readonly (Entry<T> & { tick: number })[];
}

export class EventBatch implements StepEvents {
  #tick: number;
  #sequence = 0;
  #closed = false;
  #topics = new Map<string, { type: EventType<unknown>; items: Entry<unknown>[] }>();

  constructor(tick: number) {
    this.#tick = tick;
  }

  get count() {
    return this.#sequence;
  }

  #lookup<T>(type: EventType<T>) {
    if (this.#closed) throw Error("This event batch is closed");
    const topic = this.#topics.get(type.name);
    if (topic && topic.type !== type) throw Error(`Duplicate event: ${type.name}`);
    return topic;
  }

  emit<T>(type: EventType<T>, value: NoInfer<T>) {
    const topic = this.#lookup(type) ?? { type, items: [] as Entry<unknown>[] };
    const copy = structuredClone(value);
    topic.items.push({ sequence: ++this.#sequence, value: copy });
    this.#topics.set(type.name, topic);
  }

  read<T>(type: EventType<T>) {
    const items = this.#lookup(type)?.items;
    if (!items) return [];
    return items.map(({ sequence, value }) => ({
      tick: this.#tick,
      sequence,
      value: structuredClone(value) as T,
    }));
  }

  close() {
    this.#closed = true;
    const summary = Array.from(this.#topics, ([name, topic]) => ({
      name,
      count: topic.items.length,
    }));
    this.#topics.clear();
    return summary;
  }
}
