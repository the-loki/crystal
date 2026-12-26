import { serve } from "@crystal/jobs/worker";
import { bakeIrradiance, type IrradianceBake } from "@crystal/lightmap/volume";

serve((input: IrradianceBake) => {
  const value = bakeIrradiance(input);
  return { value, transfer: [value.pixels.buffer] };
});
