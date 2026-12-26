import type { Pixels } from "@crystal/gpu";

function base64(blob: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1]);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

export async function preview(frame: Pixels, maxWidth = 640, maxHeight = 640) {
  const scale = Math.min(1, maxWidth / frame.width, maxHeight / frame.height);
  const width = Math.max(1, Math.round(frame.width * scale));
  const height = Math.max(1, Math.round(frame.height * scale));
  const pixels = new ImageData(new Uint8ClampedArray(frame.data), frame.width, frame.height);
  const canvas = new OffscreenCanvas(width, height);
  const target = canvas.getContext("bitmaprenderer");
  if (!target) throw Error("PNG encoding is unavailable");
  const bitmap = await createImageBitmap(pixels, {
    resizeWidth: width,
    resizeHeight: height,
    resizeQuality: "high",
  });
  target.transferFromImageBitmap(bitmap);
  const mimeType = "image/png";
  const data = await base64(await canvas.convertToBlob({ type: mimeType }));
  return { type: "image", mimeType, width, height, data };
}
