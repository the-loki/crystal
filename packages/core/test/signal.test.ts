import assert from "node:assert/strict";
import { test } from "node:test";
import { Signal } from "../src/index.ts";

test("Emissions use a stable snapshot, nested emissions see new subscriptions", () => {
  const events = new Signal<number>();
  const log: string[] = [];
  const off = events.subscribe((n) => {
    log.push(`a${n}`);
    off();
    events.subscribe((v) => log.push(`c${v}`));
    if (n === 1) events.emit(2);
  });
  events.subscribe((n) => log.push(`b${n}`));
  events.emit(1);
  off();
  events.emit(3);
  assert.deepEqual(log, ["a1", "b2", "c2", "b1", "b3", "c3"]);
});
