interface Owned {
  destroy(): void;
}
type Contents<T extends object> = T & { destroy?: never; then?: never };

export class ResourceScope {
  readonly #release: Array<() => void> = [];
  #closed = false;

  static build<T extends object>(create: (scope: ResourceScope) => Contents<T>): T & Owned {
    const scope = new ResourceScope();
    try {
      return scope.#finish<T>(create(scope));
    } catch (error) {
      return scope.#fail(error);
    }
  }

  static async load<T extends object>(
    create: (scope: ResourceScope) => Promise<Contents<T>>,
  ): Promise<T & Owned> {
    const scope = new ResourceScope();
    try {
      return scope.#finish<T>(await create(scope));
    } catch (error) {
      return scope.#fail(error);
    }
  }

  #finish<T extends object>(value: Contents<T>): T & Owned {
    if (this.#closed || "destroy" in value || "then" in value)
      throw TypeError("Expected fresh resource scope contents");
    return Object.assign(value as T, { destroy: () => this.destroy() });
  }

  #fail(cause: unknown): never {
    const errors = this.#close();
    if (errors.length)
      throw new AggregateError([cause, ...errors], "Scene construction and cleanup failed");
    throw cause;
  }

  own<T extends Owned>(value: T): T {
    this.defer(() => value.destroy());
    return value;
  }

  defer(release: () => void) {
    if (this.#closed) {
      release();
      throw Error("Resource scope is closed");
    }
    this.#release.push(release);
  }

  #close() {
    const errors: unknown[] = [];
    if (this.#closed) return errors;
    this.#closed = true;
    for (let i = this.#release.length - 1; i >= 0; i--) {
      try {
        this.#release[i]();
      } catch (error) {
        errors.push(error);
      }
    }
    this.#release.length = 0;
    return errors;
  }

  destroy() {
    const errors = this.#close();
    if (errors.length === 1) throw errors[0];
    if (errors.length > 1) throw new AggregateError(errors, "Resource cleanup failed");
  }
}
