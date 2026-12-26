export interface GPUIssue {
  frame: number;
  label: string;
  message: string;
}

export function diagnostics(device: GPUDevice, frame: () => number, onLost: () => void) {
  const issues: GPUIssue[] = [];
  const report = (label: string, message: string, at = frame()) => {
    if (issues.length >= 32) issues.shift();
    issues.push({ frame: at, label, message });
    return Error(`${label} at frame ${at}: ${message}`);
  };
  device.addEventListener("uncapturederror", (event) => report("uncaptured", event.error.message));
  void device.lost.then((info) => {
    if (info.reason !== "destroyed") report("lost", info.message);
    onLost();
  });

  async function validate<T>(label: string, build: () => T) {
    const at = frame();
    device.pushErrorScope("validation");
    let result: T;
    try {
      result = build();
    } catch (error) {
      await device.popErrorScope();
      throw report(label, String(error), at);
    }
    // Pop before awaiting anything else so simultaneous validations cannot exchange scopes.
    const error = await device.popErrorScope();
    if (error) throw report(label, error.message, at);
    return result;
  }

  async function shader(label: string, code: string) {
    const at = frame();
    device.pushErrorScope("validation");
    let module: GPUShaderModule;
    try {
      module = device.createShaderModule({ label, code });
    } catch (error) {
      await device.popErrorScope();
      throw report(label, String(error), at);
    }
    const [scope, info] = await Promise.all([device.popErrorScope(), module.getCompilationInfo()]);
    const errors = info.messages
      .filter((m) => m.type === "error")
      .map((m) => `${m.lineNum}:${m.linePos} ${m.message}`);
    if (errors.length || scope)
      throw report(label, errors.join("\n") || scope?.message || "Invalid shader", at);
    return module;
  }

  return { validate, shader, snapshot: () => issues.map((issue) => ({ ...issue })) };
}
