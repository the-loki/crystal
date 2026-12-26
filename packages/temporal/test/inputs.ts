import type { NativeDevice, Provider, TemporalFrame, Texture } from "@crystal/temporal";
import { selectTemporal } from "@crystal/temporal";

export function matrix(x = 0) {
  return new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, 0, 0, 1]);
}

export function texture(
  id: string,
  format: Texture["format"],
  width = 1280,
  height = 720,
): Texture {
  return { id, format, width, height, samples: 1, device: "gpu0", state: "GENERAL" };
}
export function frame(view = "main", index = 1): TemporalFrame {
  return {
    view,
    index,
    quality: "quality",
    deltaMs: 16,
    preExposure: 2,
    colorSpace: "linear-scRGB",
    jitter: [0.25, -0.375],
    command: {
      id: "list",
      device: "gpu0",
      inputsReady: `input${index}`,
      outputReady: `output${index}`,
    },
    camera: {
      view: matrix(),
      projection: matrix(),
      near: 0.1,
      far: 500,
      fovY: 1,
      invertedDepth: false,
    },
    color: texture("color", "rgba16float"),
    output: texture("out", "rgba16float", 1920, 1080),
    motion: {
      ...texture("motion", "rg16float"),
      space: "render-pixels",
      direction: "current-to-previous",
      jittered: false,
      includesCamera: true,
      dilated: false,
    },
    depth: texture("depth", "depth32float"),
  };
}
export function select(provider: Provider, api: NativeDevice["api"] = "vulkan") {
  const render = { width: 1280, height: 720 };
  const output = { width: 1920, height: 1080 };
  const modes = [
    { quality: "quality", render, output },
    { quality: "native", render: output, output },
  ];
  const chosen = selectTemporal(
    {
      api,
      id: "gpu0",
      providers: { [provider]: { supported: true, version: "test", modes } },
    },
    [provider],
  );
  if (!chosen.available) throw Error("Expected a supported test configuration");
  return chosen;
}
