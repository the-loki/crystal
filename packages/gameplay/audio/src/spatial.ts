import type { Optional } from "@crystal/core";

export type Point = readonly [number, number, number];
export interface Listener {
  position: Point;
  forward?: Point;
  up?: Point;
}
export interface Placement {
  pan?: number;
  position?: Point;
  refDistance?: number;
  maxDistance?: number;
}
export type Panner = PannerNode | StereoPannerNode;

function vector(value: Point) {
  if (value.length !== 3 || !value.every((n) => Number.isFinite(Math.fround(n))))
    throw RangeError("Invalid audio position");
}

function place(node: PannerNode | AudioListener, point: Point, at: number) {
  node.positionX.setValueAtTime(point[0], at);
  node.positionY.setValueAtTime(point[1], at);
  node.positionZ.setValueAtTime(point[2], at);
}

export function move(node: Optional<Panner>, value: Point | number, at: number) {
  if (!node) return false;
  if ("pan" in node) {
    if (typeof value !== "number" || !Number.isFinite(value) || Math.abs(value) > 1)
      throw RangeError("Expected stereo pan");
    node.pan.setValueAtTime(value, at);
  } else {
    if (typeof value === "number") throw RangeError("Expected a 3D position");
    vector(value);
    place(node, value, at);
  }
  return true;
}

export function panner(
  context: BaseAudioContext,
  { pan, position, refDistance, maxDistance }: Placement,
  at: number,
) {
  if (position === undefined) {
    if (refDistance !== undefined || maxDistance !== undefined)
      throw RangeError("Distance needs a 3D position");
    if (pan === undefined) return;
    const stereo = context.createStereoPanner();
    move(stereo, pan, at);
    return stereo;
  }
  const near = refDistance ?? 1,
    far = maxDistance ?? 100;
  if (
    pan !== undefined ||
    !Number.isFinite(near) ||
    !Number.isFinite(far) ||
    near < 0 ||
    far <= near
  )
    throw RangeError("Expected one spatial mode with increasing distances");
  const node = context.createPanner();
  node.panningModel = "equalpower";
  node.distanceModel = "linear";
  node.refDistance = near;
  node.maxDistance = far;
  move(node, position, at);
  return node;
}

export function listen(
  listener: AudioListener,
  { position, forward = [0, 0, -1], up = [0, 1, 0] }: Listener,
  at: number,
) {
  vector(position);
  vector(forward);
  vector(up);
  const [x, y, z] = forward,
    [u, v, w] = up;
  if (Math.hypot(y * w - z * v, z * u - x * w, x * v - y * u) === 0)
    throw RangeError("Listener directions must be independent");
  place(listener, position, at);
  listener.forwardX.setValueAtTime(x, at);
  listener.forwardY.setValueAtTime(y, at);
  listener.forwardZ.setValueAtTime(z, at);
  listener.upX.setValueAtTime(u, at);
  listener.upY.setValueAtTime(v, at);
  listener.upZ.setValueAtTime(w, at);
}
