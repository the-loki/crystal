import { amber, ceramic, concrete, Frame, glass, iron, ivory, orange, type Site } from "./frame.ts";
export function control(site: Site) {
  const f = new Frame();
  f.drum([0, 4, 390], 38, 13, concrete, 32);
  f.drum([0, 27, 390], 22, 37, ivory, 16);
  f.drum([0, 46, 390], 18, 5, orange);
  f.drum([0, 51, 390], 17, 8, iron, 33);
  f.drum([0, 59, 390], 33, 8, glass, 36);
  f.drum([0, 65, 390], 37, 4, ceramic, 36);
  f.drum([0, 67.6, 390], 35, 1.6, amber);
  f.drum([0, 70, 390], 36, 4, iron, 34);
  site.add(f.finish());
}
