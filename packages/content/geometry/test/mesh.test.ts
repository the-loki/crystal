import assert from "node:assert/strict";
import { test } from "node:test";
import * as g from "@crystal/geometry";

function checkMesh({ indices, vertices }: g.MeshData) {
  assert.ok(vertices instanceof Float32Array && indices instanceof Uint32Array);
  assert.ok(indices.length >= 3 && indices.length % 3 === 0 && vertices.length % 12 === 0);
  assert.ok(vertices.every(Number.isFinite));
  for (let i = 0; i < vertices.length; i += 12) {
    const n = vertices.subarray(i + 3, i + 6);
    assert.ok(Math.abs(Math.hypot(...n) - 1) < 1e-5);
  }
  for (let i = 0; i < indices.length; i += 3) {
    const [a, b, c] = Array.from(indices.subarray(i, i + 3), (x) => x * 12);
    assert.ok(Math.max(a, b, c) < vertices.length);
    const u = [0, 1, 2].map((d) => vertices[b + d] - vertices[a + d]);
    const v = [0, 1, 2].map((d) => vertices[c + d] - vertices[a + d]);
    const face = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const dot = face.reduce(
      (sum, t, d) => sum + t * (vertices[a + 3 + d] + vertices[b + 3 + d] + vertices[c + 3 + d]),
      0,
    );
    assert.ok(dot > 0, `Triangle ${i / 3} must face its shading normals`);
  }
}

test("Box faces have separate normals, full dimensions and linear color with AO", () => {
  const mesh = g.box([2, 4, 6], [0.5, 0.25, 1, 0.75]);
  checkMesh(mesh);
  assert.equal(mesh.vertices.length, 24 * 12);
  assert.equal(mesh.indices.length, 36);
  for (let i = 0; i < mesh.vertices.length; i += 12) {
    assert.deepEqual([...mesh.vertices.slice(i, i + 3)].map(Math.abs), [1, 2, 3]);
    assert.deepEqual([...mesh.vertices.slice(i + 8, i + 12)], [0.5, 0.25, 1, 0.75]);
  }
  assert.throws(() => g.box([0, 1, 1]));
});

test("A centered XZ plane faces up and accepts per-vertex color", () => {
  const mesh = g.plane(4, 6, (u, v) => [u, v, 1]);
  checkMesh(mesh);
  assert.equal(mesh.indices.length, 6);
  for (let i = 0; i < mesh.vertices.length; i += 12) {
    const [x, y, z, nx, ny, nz, u, v, r, b, , ao] = mesh.vertices.subarray(i, i + 12);
    assert.deepEqual([Math.abs(x), y, Math.abs(z), nx, ny, nz], [2, 0, 3, 0, 1, 0]);
    assert.deepEqual([u, v, ao], [r, b, 1]);
  }
});

test("Baking a reflected nonuniform transform corrects winding and inverse-transpose normals", () => {
  const panel = g.plane(2, 2, [0.5, 1, 1, 0.5]);
  const original = structuredClone(panel);
  const rotation = g.transform([0, 0, 0], [0, 0, Math.PI / 4]);
  const stretch = g.transform([3, 2, 1], undefined, [-2, 1, 0.5]);
  const mesh = g.bake(panel, g.multiply(stretch, rotation), [0.5, 1, 1, 0.5]);
  checkMesh(mesh);
  const [x, y, z, nx, ny, nz] = mesh.vertices;
  assert.ok(Math.abs(x - 3 - Math.SQRT2) < 1e-5 && Math.abs(y - 2 + Math.SQRT1_2) < 1e-5);
  assert.equal(z, 1.5);
  assert.ok(Math.abs(nx - 1 / Math.sqrt(5)) < 1e-5 && Math.abs(ny - 2 / Math.sqrt(5)) < 1e-5);
  assert.equal(Math.abs(nz), 0);
  assert.deepEqual([...mesh.vertices.slice(8, 12)], [0.25, 1, 1, 0.25]);
  assert.deepEqual(panel, original);
  assert.throws(() => g.bake(panel, g.transform([0, 0, 0], undefined, [0, 1, 1])), /singular/i);
});

test("Merging repeated beams uses full 32-bit indices and preserves per-part transforms", () => {
  const beam = g.box([2, 1, 1]);
  const parts = Array.from({ length: 3000 }, (_, i) => ({
    mesh: beam,
    model: g.transform([i, 0, 0]),
  }));
  const scene = g.merge(parts);
  assert.equal(scene.vertices.length, 3000 * 24 * 12);
  assert.equal(scene.indices.length, 3000 * 36);
  assert.equal(Math.max(...scene.indices.slice(-36)), 71999);
  assert.equal(scene.vertices[2999 * 24 * 12], 2998);
  assert.throws(
    () => g.merge([{ mesh: { vertices: beam.vertices, indices: new Uint32Array([0, 1, 24]) } }]),
    /index/i,
  );
});

test("A sampled roof uses normalized UVs, finite-difference normals and optional overrides", () => {
  const roof = (u: number, v: number): g.Vec3 => [u, 2 * u + v, -v];
  const panel = g.surface(4, 2, roof, (u, v, p) => [u, v, p[1], 0.5]);
  checkMesh(panel);
  assert.equal(panel.vertices.length, 15 * 12);
  assert.equal(panel.indices.length, 4 * 2 * 6);
  for (let i = 0; i < panel.vertices.length; i += 12) {
    const [x, y, z, nx, ny, nz, u, v, r, green, b, ao] = panel.vertices.slice(i, i + 12);
    assert.deepEqual([x, y, z], [u, 2 * u + v, -v]);
    assert.deepEqual([r, green, b, ao], [u, v, y, 0.5]);
    assert.ok(Math.abs(nx + 2 / Math.sqrt(6)) < 1e-6);
    assert.ok(Math.abs(ny - 1 / Math.sqrt(6)) < 1e-6);
    assert.ok(Math.abs(nz - 1 / Math.sqrt(6)) < 1e-6);
  }
  const custom = g.surface(1, 1, roof, undefined, () => [0, 3, 0]);
  assert.deepEqual([...custom.vertices.slice(3, 6)], [0, 1, 0]);
  assert.throws(() => g.surface(0, 2, roof));
  assert.throws(() => g.surface(1, 1, () => [0, 0, 0]));
});

test("Sphere poles and torus seams retain unit outward normals without zero-area triangles", () => {
  const ball = g.sphere(2, 12, 6);
  checkMesh(ball);
  assert.equal(ball.indices.length, 12 * 5 * 6);
  for (let i = 0; i < ball.vertices.length; i += 12) {
    const [x, y, z, nx, ny, nz] = ball.vertices.slice(i, i + 6);
    assert.ok(Math.abs(x * nx + y * ny + z * nz - 2) < 1e-5);
  }
  const ring = g.torus(3, 1, 12, 8);
  checkMesh(ring);
  assert.equal(ring.indices.length, 12 * 8 * 6);
  for (let i = 0; i < ring.vertices.length; i += 12) {
    const [x, y, z] = ring.vertices.slice(i, i + 3);
    assert.ok(Math.abs(Math.hypot(Math.hypot(x, z) - 3, y) - 1) < 1e-5);
  }
  assert.deepEqual(ring.vertices.slice(0, 6), ring.vertices.slice(12 * 12, 12 * 12 + 6));
  assert.equal(ring.vertices[12 * 12 + 6], 1);
  assert.throws(() => g.sphere(-1));
  assert.throws(() => g.torus(1, 0));
});

test("Tapered columns and cones have separate cap normals and no collapsed tip triangles", () => {
  const column = g.cylinder(2, 1, 4, 8);
  checkMesh(column);
  assert.equal(column.indices.length, 8 * 4 * 3);
  assert.ok(Math.abs(column.vertices[4] - 1 / Math.sqrt(17)) < 1e-5);
  assert.ok(column.vertices.some((v, i) => i % 12 === 4 && v === -1));
  assert.ok(column.vertices.some((v, i) => i % 12 === 4 && v === 1));
  for (const cone of [g.cone(2, 4, 8), g.cylinder(0, 2, 4, 8)]) {
    checkMesh(cone);
    assert.equal(cone.indices.length, 8 * 2 * 3);
  }
  assert.throws(() => g.cylinder(0, 0, 1, 8));
  assert.throws(() => g.cylinder(1, 1, 1, 2));
});

test("A lathe follows a radius-height profile with intentional sharp corners", () => {
  const profile: g.Vec2[] = [
    [0, 0],
    [2, 0],
    [2, 0],
    [2, 1],
    [1, 2],
    [0, 3],
  ];
  const vase = g.lathe(profile, 8);
  checkMesh(vase);
  assert.equal(vase.indices.length, 6 * 8 * 3);
  const stride = 9 * 12;
  assert.equal(vase.vertices[stride + 4], -1);
  assert.equal(vase.vertices[2 * stride + 3], 1);
  assert.throws(() => g.lathe([[1, 1]]));
  assert.throws(() =>
    g.lathe([
      [1, 0],
      [-1, 2],
    ]),
  );
});

test("Tube radius and UVs track physical distance, with normals tilted along the taper", () => {
  const pipe = g.tube(
    [
      [0, 0, 0],
      [0, 1, 0],
      [0, 4, 0],
    ],
    (t) => 1 + t * 0.5,
    8,
    undefined,
    false,
  );
  checkMesh(pipe);
  assert.equal(pipe.indices.length, 8 * 2 * 6);
  const [x, y, z, , ny, , , v] = pipe.vertices.slice(9 * 12, 9 * 12 + 8);
  assert.equal(y, 1);
  assert.equal(v, 0.25);
  assert.ok(Math.abs(Math.hypot(x, z) - 1.125) < 1e-6);
  assert.ok(Math.abs(ny + 1 / Math.sqrt(65)) < 1e-6);
});

test("A bent, capped tube smoothly transports its frame through a vertical tangent", () => {
  const path: g.Vec3[] = [
    [0, 0, 0],
    [0, 1, 0],
    [0.02, 2, 0],
    [0.5, 2.8, 0.2],
    [1.5, 3, 1],
  ];
  const pipe = g.tube(path, 0.1, 10);
  checkMesh(pipe);
  assert.equal(pipe.indices.length, (2 * 4 + 2) * 10 * 3);
  for (let i = 1; i < path.length; i++) {
    const prev = (i - 1) * 11 * 12,
      next = i * 11 * 12;
    const dot = [3, 4, 5].reduce(
      (sum, k) => sum + pipe.vertices[prev + k] * pipe.vertices[next + k],
      0,
    );
    assert.ok(dot > 0.5);
  }
  const tip = g.tube(
    [
      [0, 0, 0],
      [1, 0, 0],
    ],
    (t) => 1 - t,
    8,
  );
  checkMesh(tip);
  assert.equal(tip.indices.length, 2 * 8 * 3);
  assert.throws(() =>
    g.tube(
      [
        [0, 0, 0],
        [0, 0, 0],
      ],
      1,
    ),
  );
  assert.throws(() => g.tube([[0, 0, 0]], 1));
});

test("A non-planar closed tube meets at the same ring without end caps or a twist", () => {
  const path: g.Vec3[] = Array.from({ length: 24 }, (_, i) => {
    const a = (i * Math.PI) / 12;
    return [2 * Math.cos(a), Math.sin(2 * a) + 0.1 * Math.cos(3 * a), 2 * Math.sin(a)];
  });
  path.push(path[0]);
  const mesh = g.tube(path, 0.08, 8);
  checkMesh(mesh);
  assert.equal(mesh.indices.length, 24 * 8 * 6);
  for (let i = 0; i < 9; i++) {
    const first = i * 12,
      last = (24 * 9 + i) * 12;
    assert.deepEqual(mesh.vertices.slice(first, first + 6), mesh.vertices.slice(last, last + 6));
    assert.equal(mesh.vertices[last + 7], 1);
  }
});

test("Rounded beams keep their outer dimensions, flat centers and continuous corner normals", () => {
  const mesh = g.roundedBox([4, 2, 6], 0.5, 2);
  checkMesh(mesh);
  const limits = [0, 0, 0];
  let corners = 0;
  for (let i = 0; i < mesh.vertices.length; i += 12) {
    const [x, y, z, nx, ny, nz] = mesh.vertices.slice(i, i + 6);
    limits[0] = Math.max(limits[0], x);
    limits[1] = Math.max(limits[1], y);
    limits[2] = Math.max(limits[2], z);
    if (Math.abs(x - 1.5 - 0.5 / Math.sqrt(3)) < 1e-5 && y > 0.7 && z > 2.7) {
      for (const n of [nx, ny, nz]) assert.ok(Math.abs(n - 1 / Math.sqrt(3)) < 1e-5);
      corners++;
    }
  }
  assert.deepEqual(limits, [2, 1, 3]);
  assert.equal(corners, 3);
  assert.throws(() => g.roundedBox([1, 2, 3], 0.8));
});

test("A tapered sampled surface can terminate at a single apex", () => {
  const apex = g.surface(3, 4, (u, v) => [u * (1 - v), 0, -v]);
  checkMesh(apex);
  assert.equal(apex.indices.length, 3 * 7 * 3);
  for (let i = 4; i < apex.vertices.length; i += 12) assert.equal(apex.vertices[i], 1);
});

test("Invalid attributes cannot silently overflow a float32 vertex buffer", () => {
  assert.throws(() => g.box([1e100, 1, 1]));
  assert.throws(() => g.sphere(1, 8, 4, [1, 1, 1, 2]));
  assert.throws(() => g.plane(1, 1, [-1, 0, 0]));
  assert.throws(() => g.merge([{ mesh: g.plane(), model: g.perspective(1, 1, 1, 10) }]));
});
