// Test scenes face +Z, with the near and far planes at world z=0 and z=1.
export function projection(x = 0) {
  return new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, -1, 0, x, 0, 1, 1]);
}
