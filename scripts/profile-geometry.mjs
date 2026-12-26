import assert from "node:assert/strict";

function counter(value) {
  assert.ok(Number.isSafeInteger(value) && value >= 0, "Invalid geometry counter");
  return value;
}

function sum(parts, get) {
  return parts.reduce((total, part) => total + counter(get(part)), 0);
}

function selected(snapshots, side) {
  const metrics = {};
  for (const key of ["triangles", "pages", "meshlets", "fallback"])
    metrics[key] = snapshots.map(({ parts }) => sum(parts, (p) => p[side][key]));
  return metrics;
}

function validate({ parts, io }) {
  assert.ok(parts?.length && io, "Missing virtual geometry stats");
  assert.equal(io.errors, 0, "Geometry download failed");
  for (const part of parts) {
    assert.equal(part.display, "shaded", "Expected shaded geometry");
    assert.ok(
      part.errorPixels > 0 && part.shadowErrorPixels > 0,
      "Invalid geometry error settings",
    );
    assert.equal(Object.keys(part.failed ?? {}).length, 0, "Geometry page load failed");
    assert.equal(part.feedback?.errors ?? 0, 0, "Geometry feedback failed");
    assert.ok(
      part.residentBytes <= part.maxBytes && part.resident <= part.pages,
      "Geometry heap overflow",
    );
  }
}

export function geometryMetrics(mode, start, end) {
  const snapshots = [start, end];
  if (mode !== "default")
    return {
      mode,
      camera: { triangles: snapshots.map((s) => counter(s?.camera?.triangles)) },
    };
  snapshots.forEach(validate);
  assert.equal(start.parts.length, end.parts.length, "Geometry changed during replay");
  const { parts, io } = end;
  for (const snapshot of snapshots) {
    for (const part of snapshot.parts) {
      assert.equal(part.errorPixels, parts[0].errorPixels, "Mixed geometry error targets");
      assert.equal(
        part.shadowErrorPixels,
        parts[0].shadowErrorPixels,
        "Mixed shadow error targets",
      );
    }
  }
  return {
    mode,
    errorPixels: parts[0].errorPixels,
    shadowErrorPixels: parts[0].shadowErrorPixels,
    skippedFeedback: counter(
      sum(parts, (p) => p.feedback.skipped) - sum(start.parts, (p) => p.feedback.skipped),
    ),
    camera: selected(snapshots, "camera"),
    shadow: selected(snapshots, "shadow"),
    heap: {
      parts: parts.length,
      pages: sum(parts, (p) => p.pages),
      leaves: sum(parts, (p) => p.leaves),
      maxBytes: sum(parts, (p) => p.maxBytes),
      budgetLimited: snapshots.map((s) => sum(s.parts, (p) => p.budgetLimited)),
      resident: snapshots.map((s) => sum(s.parts, (p) => p.resident)),
      residentBytes: snapshots.map((s) => sum(s.parts, (p) => p.residentBytes)),
    },
    io: {
      downloaded: counter(io.downloaded),
      loads: counter(io.loads),
      cachedBytes: counter(io.cachedBytes),
      compressedBytes: counter(io.compressedBytes),
      compressedHits: counter(io.compressedHits),
      windowDecodes:
        counter(io.loads - start.io.loads) +
        counter(io.compressedHits - counter(start.io.compressedHits)),
      windowBytes: counter(io.downloaded - counter(start.io.downloaded)),
      windowLoads: counter(io.loads - counter(start.io.loads)),
    },
  };
}

export function versusClassic(baseline, sample) {
  assert.deepEqual(
    sample.playback,
    baseline.playback,
    "Replay states, camera or resolution changed",
  );
  const a = baseline.row,
    b = sample.row;
  const delta = (key) => Number((b.gpuMs[key] - a.gpuMs[key]).toFixed(4));
  return {
    cameraTriangles: b.geometry.camera.triangles.map((n, i) => n - a.geometry.camera.triangles[i]),
    vramBytes: b.vram.max - a.vram.max,
    gpuMs: a.gpuMs && b.gpuMs ? { p50: delta("p50"), p95: delta("p95") } : null,
  };
}

export function transfers(entries) {
  const glb = { requests: 0, bytes: 0 },
    blocks = { requests: 0, bytes: 0 };
  for (const { name, encodedBodySize } of entries) {
    const path = new URL(name).pathname;
    const group = path.endsWith(".glb.gz") ? glb : path.endsWith(".cgb") ? blocks : null;
    if (!group) continue;
    group.requests++;
    group.bytes += counter(encodedBodySize);
  }
  const bytes = glb.bytes + blocks.bytes;
  assert.ok(bytes > 0, "No geometry payloads in resource timings");
  return { glb, blocks, requests: glb.requests + blocks.requests, bytes };
}
