import { openLive, type SessionOptions } from "./live.ts";
import { serveStdio } from "./stdio.ts";

export interface LiveOptions extends SessionOptions {
  onPairing?: (code: string) => void;
}

export async function serveLive(options: LiveOptions) {
  const local = await openLive(options);
  process.stdin.once("end", local.stop);
  try {
    if (options.onPairing) options.onPairing(local.invitation);
    else
      console.error(
        `Pair the local game at ${options.origin} within 120 seconds: ${local.invitation}`,
      );
    await serveStdio(local.agent);
  } finally {
    process.stdin.off("end", local.stop);
    await local.close();
  }
}
