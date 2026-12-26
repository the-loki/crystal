export class Signal<T> {
  #subscriptions: { call: (value: T) => void }[] = [];

  subscribe(call: (value: T) => void) {
    const subscription = { call };
    this.#subscriptions = [...this.#subscriptions, subscription];
    return () => {
      this.#subscriptions = this.#subscriptions.filter((entry) => entry !== subscription);
    };
  }

  emit(value: T) {
    for (const subscriber of this.#subscriptions) subscriber.call(value);
  }
}
