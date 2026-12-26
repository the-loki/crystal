import type { Optional } from "@crystal/core";
import type { LocalLights } from "@crystal/renderer";
import type { Memory } from "@crystal/resources";
import { createGrid } from "./grid.ts";
import { copy, type Light, type LightOptions, limits } from "./lights.ts";

export type { Light, LightOptions, PointLight, SpotLight } from "./lights.ts";

export class ForwardPlus implements LocalLights {
  #grid: Optional<ReturnType<typeof createGrid>>;
  readonly #settings: Required<LightOptions>;
  #lights: Light[] = [];

  constructor(options: LightOptions = {}) {
    this.#settings = limits(options);
  }

  setLights(lights: readonly Light[]) {
    if (lights.length > this.#settings.maxLights) throw RangeError("Light list exceeds maxLights");
    this.#lights = Array.from(lights, copy);
  }

  create(device: GPUDevice, memory?: Memory) {
    if (this.#grid) throw Error("Forward+ lights already attached");
    this.#grid = createGrid(
      device,
      this.#settings,
      () => this.#lights,
      () => {
        this.#grid = undefined;
      },
      memory,
    );
    return this.#grid.pass;
  }

  async readStats() {
    if (!this.#grid) throw Error("Forward+ lights detached");
    return this.#grid.stats();
  }

  list() {
    return this.#lights.map(copy);
  }
}
