export const commandLimit = 256 * 1024;
export const replyLimit = 8 * 1024 * 1024;
export const heartbeat = 10_000;

export function localOrigin(value: string) {
  const url = URL.parse(value);
  return (
    !!url &&
    url.origin === value &&
    ["localhost", "127.0.0.1"].includes(url.hostname) &&
    ["http:", "https:"].includes(url.protocol)
  );
}
