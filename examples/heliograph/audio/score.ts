const lines = [
  [0, 7, 14, 15, 12, 10],
  [3, 15, 10, 0, 12, 14],
  [5, 0, 7, 10, 14, 19],
  [-2, 10, 5, 7, 0, 15],
  [-5, 2, 3, 10, 0, 7],
  [0, 14, 19, 10, 7, 15],
] as const;
const pulse = [0, 3, 7, 11, 14, 16, 19, 22, 26, 29];
const root = [0, -5, 3, -2, 0, 7, -2, -5];
export function music(tick: number, leg: number, drive: number) {
  const beat = Math.floor(tick / 20);
  const chord = Math.floor(beat / 8);
  const line = lines[leg];
  const row = (clip: string, note: number, volume: number, pan = 0) => ({
    clip,
    group: "music",
    priority: 44,
    volume,
    pan,
    rate: 2 ** (note / 12),
  });
  const sounds: ReturnType<typeof row>[] = [];
  if (tick % 20) return sounds;
  const base = root[(chord + leg) % 8];
  if (beat % 8 === 0) sounds.push(row("strings", base, 0.17), row("strings", base + 7, 0.09));
  const index = pulse.indexOf(beat % 32);
  if (index !== -1) {
    const n = line[(index + 3 * Math.floor(chord / 4)) % line.length];
    sounds.push(
      row(
        "mallet",
        n + (chord % 3 === 0 ? -12 : 0),
        (0.06 + 0.087 * drive) * (index % 2 ? 0.74 : 1),
        0.48 * Math.sin(beat),
      ),
    );
  }
  if (drive > 0.51 && (beat % 8 === 0 || beat % 16 === 13))
    sounds.push(row("beat", base, 0.25 * drive));
  return sounds;
}
