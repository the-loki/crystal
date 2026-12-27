import { serve } from "@crystal/jobs/worker";
import { bakeIrradiance, type IrradianceBake } from "@crystal/lights/baked/volume";

serve((input: IrradianceBake) => {
  const value = bakeIrradiance(input);
  return { value, transfer: [value.pixels.buffer] };
});
