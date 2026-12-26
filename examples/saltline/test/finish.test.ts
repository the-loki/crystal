import assert from "node:assert/strict";
import { test } from "node:test";
import { circuitGeometry } from "../circuit.ts";
import { laneWidth, roadStart, trackPosition } from "../road.ts";

test("curbs meet the asphalt on both banks without a second surface under them", () => {
  const circuit = circuitGeometry();
  for (const { variant, mesh } of circuit) {
    if (variant !== 1) continue;
    const next = circuit.next();
    assert.ok(!next.done && next.value.variant === 2);
    const curb = next.value.mesh.vertices;
    const positions = new Set<string>();
    for (let i = 0; i < curb.length; i += 12) positions.add(curb.subarray(i, i + 3).join());
    const deck = mesh.vertices;
    let count = 0;
    for (let i = 0; i < deck.length; i += 12)
      if (positions.has(deck.subarray(i, i + 3).join())) count++;
    assert.equal(count, 402, "Both 200 m edges should share every curb position");
  }
});

test("warm town aggregate, mountain asphalt and the pale bridge mix stay distinct at distance", () => {
  const deck = Array.from(circuitGeometry()).filter((p) => p.variant === 1);
  function color(d: number) {
    const start = Math.floor((d - roadStart) / 200);
    const i = (3 * 201 + d - roadStart - start * 200) * 12;
    return deck[start].mesh.vertices.slice(i + 8, i + 11);
  }
  const [portRed, , portBlue] = color(33);
  const [hillRed, , hillBlue] = color(346);
  const [deckRed, , deckBlue] = color(570);
  assert.ok(portRed > portBlue && hillRed < hillBlue);
  assert.ok(deckBlue > deckRed && deckRed > hillRed * 1.15);
  for (let i = 1; i < deck.length; i++) {
    const previous = deck[i - 1].mesh.vertices,
      current = deck[i].mesh.vertices;
    for (let row = 0; row < 7; row++) {
      const a = (row * 201 + 200) * 12 + 8,
        b = row * 201 * 12 + 8;
      assert.deepEqual(previous.slice(a, a + 4), current.slice(b, b + 4));
    }
  }
});

test("physical markings stay in metres when the asphalt ends at the curb", () => {
  const first = circuitGeometry().next();
  assert.ok(!first.done);
  const deck = first.value.mesh.vertices;
  const [x, , z] = trackPosition(roadStart);
  const distance = Math.hypot(deck[0] - x, deck[2] - z);
  assert.ok(Math.abs(distance + deck[6] * laneWidth) < 0.0001);
});

test("the painted shoulder drops into a continuous drainage channel before the upstand", () => {
  const circuit = circuitGeometry();
  circuit.next();
  const curb = circuit.next();
  assert.ok(!curb.done && curb.value.variant === 2);
  const { vertices } = curb.value.mesh;
  const base = trackPosition(roadStart);
  let crest = 0,
    drain = 1,
    wall = 0;
  for (let i = 0; i < vertices.length; i += 12) {
    if (vertices[i + 6] !== roadStart) continue;
    const x = Math.hypot(vertices[i] - base[0], vertices[i + 2] - base[2]);
    const h = vertices[i + 1] - base[1];
    if (x < 7.62) crest = Math.max(h, crest);
    if (x > 7.65 && x < 7.86) drain = Math.min(h, drain);
    if (x > 7.9) wall = Math.max(h, wall);
  }
  assert.ok(crest - drain > 0.04 && drain >= 0 && wall > 0.19);
});
