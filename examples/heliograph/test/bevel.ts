import { type Color, camera, surface, transform, type Vec3 } from "@crystal/geometry";
import type { Batch, Renderer } from "@crystal/renderer";
import type { ResourceScope } from "@crystal/resources";

export async function checkBevel(
  scope: ResourceScope,
  renderer: Renderer,
  scan: (lens: ReturnType<typeof camera>, batches: readonly Batch[]) => Promise<Uint8Array>,
  variant: number,
  target: Vec3,
  color: Color,
) {
  const finish = scope.own(renderer.createMaterial({ variant }));
  const windowView = camera({
    position: [target[0] + 2, target[1], target[2] + 2],
    target,
    aspect: 1,
    fovY: 0.667,
    near: 0.1,
    far: 500,
  });
  // An imperceptible difference between the X and Z normals of a 45° bevel
  // must not move the painted detail or change its projection.
  function pane(tilt: number) {
    const plane = surface(
      1,
      1,
      (u, v) => [2 * u - 1, 2 * v - 1, 1 - 2 * u],
      color,
      () => [1 + tilt, 0, 1],
    );
    const mesh = scope.own(renderer.createMesh(plane));
    return scan(windowView, [
      { mesh, pbr: finish, surface: "custom", instances: [{ model: transform(target) }] },
    ]);
  }
  const left = await pane(-0.0001),
    right = await pane(0.0001);
  let unstable = 0,
    low = 255,
    high = 0;
  for (let i = 0; i < left.length; i += 4) {
    low = Math.min(low, left[i]);
    high = Math.max(high, left[i]);
    if (Math.abs(left[i] - right[i]) > 4) unstable++;
  }
  if (high - low < 20) throw Error("Expected visible detail on the bevel");
  if (unstable > 16) throw Error(`Bevel changed projection on ${unstable} pixels`);
}
