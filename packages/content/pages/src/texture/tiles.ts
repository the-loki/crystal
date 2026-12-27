export interface Tile {
  level: number;
  x: number;
  y: number;
}
export interface TileSource {
  tileSize: number;
  root(): Uint8Array;
  load(tile: Tile, signal: AbortSignal): Uint8Array | Promise<Uint8Array>;
}
export type Texel = (
  u: number,
  v: number,
  level: number,
) => readonly [number, number, number, number];

export function tileBytes(size: number) {
  if (!Number.isInteger(size) || size < 1 || size > 2048)
    throw RangeError("Invalid interior tile size");
  return (size + 2) ** 2 * 4;
}

export function proceduralTiles(tileSize: number, sample: Texel): TileSource {
  const bytes = tileBytes(tileSize);
  function build({ x, y, level }: Tile) {
    const data = new Uint8ClampedArray(bytes);
    const side = 2 ** level * tileSize;
    const coord = (index: number) => Math.min(1, Math.max(0, (index + 0.5) / side));
    let offset = 0;
    for (let j = -1; j <= tileSize; j++) {
      const v = coord(y * tileSize + j);
      for (let i = -1; i <= tileSize; i++) {
        const u = coord(x * tileSize + i);
        data.set(sample(u, v, level), offset);
        offset += 4;
      }
    }
    return new Uint8Array(data.buffer);
  }
  return { tileSize, root: () => build({ x: 0, y: 0, level: 0 }), load: build };
}
