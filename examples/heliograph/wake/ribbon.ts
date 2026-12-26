import { transform } from "@crystal/geometry";
import type { Batch, MaterialOptions, Renderer } from "@crystal/renderer";
import { type Memory, ResourceScope } from "@crystal/resources";
import { Sheet } from "./sheet.ts";

export type Port = Pick<Renderer, "createDynamicMesh" | "createMaterial">;

export function ribbon(
  renderer: Port,
  name: string,
  capacity: number,
  material: MaterialOptions,
  memory?: Memory,
) {
  return ResourceScope.build((scope) => {
    const bill = memory?.reserve(name, { ram: capacity * 48 * 4 });
    if (bill) scope.defer(() => bill.release());
    const sheet = new Sheet(capacity);
    scope.defer(() => {
      sheet.vertices = new Float32Array(0);
    });
    const mesh = scope.own(renderer.createDynamicMesh(sheet.layout()));
    const pbr = scope.own(renderer.createMaterial(material));
    const model = transform();
    const batches: Batch[] = [
      {
        surface: "custom",
        mesh,
        pbr,
        transparent: true,
        castShadow: false,
        instances: [{ model }],
      },
    ];
    return {
      sheet,
      batches,
      upload() {
        model.set(sheet.center, 12);
        mesh.write(sheet.vertices);
      },
    };
  });
}
