import assert from "node:assert/strict";
import { test } from "node:test";
import { BudgetError, Memory } from "@crystal/resources";
import { parseGLB } from "../src/index.ts";
import { fixture } from "./fixture.ts";

test("Shared interleaved primitives preserve normalized colors, UVs, material and node transforms", () => {
  const data = fixture().build();
  const padded = new Uint8Array(data.length + 7);
  padded.set(data, 3);
  const scene = parseGLB(padded.subarray(3, 3 + data.length));
  assert.equal(scene.primitives.length, 1);
  const [{ mesh, nodes, material }] = scene.primitives;
  assert.deepEqual(nodes, [1, 2]);
  assert.equal(scene.matrices[1][12], 0.25);
  assert.equal(scene.matrices[1][0], 0.5);
  assert.equal(scene.matrices[2][12], -0.5);
  assert.deepEqual([...mesh.indices], [0, 1, 2]);
  assert.equal(mesh.vertices[5], 1);
  assert.equal(mesh.vertices[18], 1);
  assert.ok(Math.abs(mesh.vertices[8] - 64 / 255) < 1e-7);
  assert.equal(mesh.vertices[11], 1);
  assert.deepEqual(material.tint, [1, 0.75, 0.5]);
  assert.equal(material.roughness, 0.6);
  assert.equal(material.metallic, 0.1);
  scene.destroy();
});

test("Nonindexed triangles without normals get face normals and linear white", () => {
  const f = fixture();
  f.primitives[0] = { attributes: { POSITION: 0 } };
  const scene = parseGLB(f.build());
  const mesh = scene.primitives[0].mesh;
  assert.deepEqual([...mesh.indices], [0, 1, 2]);
  assert.deepEqual([...mesh.vertices.slice(3, 12)], [0, 0, 1, 0, 0, 1, 1, 1, 1]);
  scene.destroy();
});

test("Sampled channels rebuild descendants from the bind pose and reset", () => {
  const f = fixture();
  f.doc.animations = ["LINEAR", "STEP"].map((interpolation) => ({
    samplers: [{ input: 5, output: 6, interpolation }],
    channels: [{ sampler: 0, target: { node: 0, path: "translation" } }],
  }));
  const model = parseGLB(f.build());
  assert.equal(model.animations[0].duration, 1);
  model.sample(0, 0.5);
  assert.ok(Math.abs(model.matrices[1][12] - 0.4) < 1e-6);
  model.sample(1, 0.5);
  assert.equal(model.matrices[1][12], 0);
  model.sample(1, 2);
  assert.ok(Math.abs(model.matrices[1][12] - 0.8) < 1e-6);
  model.reset();
  assert.equal(model.matrices[1][12], 0.25);
  assert.throws(() => model.sample(0, NaN));
  model.destroy();
  assert.throws(() => model.sample(0, 0), /destroyed/);
});

test("A required extension or external URI is rejected without loading anything", () => {
  for (const patch of [
    { extensionsRequired: ["VENDOR_compressed"] },
    { buffers: [{ uri: "external.bin", byteLength: 132 }] },
    { images: [{ uri: "data:image/png;base64,abcd" }] },
  ]) {
    const f = fixture();
    Object.assign(f.doc, patch);
    assert.throws(() => parseGLB(f.build()), /URI|VENDOR_compressed/);
  }
});

test("Malformed ranges, cycles, material bindings and image headers fail before returning resources", () => {
  type Change = (f: ReturnType<typeof fixture>) => void;
  const cases: Change[] = [
    (f) => {
      f.views[1].byteLength = 2;
    },
    (f) => {
      f.views[0].byteStride = 10;
    },
    (f) => {
      f.accessors[0].count = 1_000_000_000;
    },
    (f) => {
      f.bytes[86] = 3;
    },
    (f) => {
      f.bytes[84] = 255;
    },
    (f) => {
      f.accessors[3].componentType = 5126;
    },
    (f) => {
      f.nodes[1].children = [0];
    },
    (f) => {
      f.nodes[2].translation = [1, 2, 3];
    },
    (f) => {
      f.pbr.baseColorTexture = { index: 9 };
    },
    (f) => {
      f.pbr.baseColorFactor = [-1, 1, 1, 1];
    },
    (f) => {
      f.doc.scene = 1;
    },
    (f) => {
      f.primitives[0].mode = 5;
    },
    (f) => {
      f.accessors[0].sparse = {};
    },
    (f) => {
      new DataView(f.bytes.buffer).setFloat32(0, NaN, true);
    },
  ];
  for (const change of cases) {
    const f = fixture();
    change(f);
    assert.throws(() => parseGLB(f.build()), /GLB/, String(change));
  }
  const invalid = fixture(new Uint8Array(10));
  assert.throws(() => parseGLB(invalid.build()), /PNG/);
  const tooWide = fixture(
    new Uint8Array([
      137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82, 0, 1, 0, 0, 0, 0, 0, 1,
    ]),
  );
  assert.throws(() => parseGLB(tooWide.build()), /image|PNG/);
});

test("Memory accounts for retained data, rolls back late failures and releases only once", () => {
  const f = fixture();
  const memory = new Memory();
  const scene = parseGLB(f.build(), { memory });
  assert.ok(memory.status().ram.used >= 3 * 48 + 3 * 4);
  scene.destroy();
  scene.destroy();
  assert.equal(memory.status().count, 0);
  f.primitives.push({ attributes: { POSITION: 0 }, indices: 7 });
  assert.throws(() => parseGLB(f.build(), { memory }), /index/);
  assert.equal(memory.status().count, 0);
  const tiny = new Memory({ ram: 1 });
  assert.throws(() => parseGLB(f.build(), { memory: tiny }), BudgetError);
  assert.equal(tiny.status().count, 0);
});

test("Rotation uses the short quaternion arc and honors an explicit scene", () => {
  const f = fixture();
  f.doc.scenes = [{ nodes: [2] }, { nodes: [0] }];
  f.accessors[6].type = "VEC4";
  f.views[4].byteOffset = 0;
  f.views[4].byteLength = 32;
  f.nodes[0].translation = [0, 0, 0];
  f.doc.animations = [
    {
      samplers: [{ input: 5, output: 6 }],
      channels: [{ sampler: 0, target: { node: 0, path: "rotation" } }],
    },
  ];
  const data = new DataView(f.bytes.buffer);
  for (const [i, value] of [0, 0, 0, 1, 0, 0, -Math.SQRT1_2, -Math.SQRT1_2].entries())
    data.setFloat32(i * 4, value, true);
  const scene = parseGLB(f.build(), { scene: 1 });
  assert.deepEqual(scene.primitives[0].nodes, [1]);
  scene.sample(0, 0.5);
  assert.ok(Math.abs(scene.matrices[1][1] - 0.5 * Math.SQRT1_2) < 1e-5);
  scene.destroy();
});

test("Matching accessor tuples share geometry across independently shaded primitives", () => {
  const f = fixture();
  f.primitives.push({ attributes: { ...f.attrs }, indices: 3 });
  const scene = parseGLB(f.build());
  assert.equal(scene.primitives.length, 2);
  assert.equal(scene.primitives[0].mesh, scene.primitives[1].mesh);
  assert.notDeepEqual(scene.primitives[0].material, scene.primitives[1].material);
  scene.destroy();
});

test("Containers require complete aligned chunks, asset version and matching binary length", () => {
  const bytes = fixture().build();
  const memory = new Memory();
  for (const offset of [0, 4, 8, 12, 16, bytes.length - 136, bytes.length - 140]) {
    const corrupt = bytes.slice();
    corrupt[offset] ^= 1;
    assert.throws(() => parseGLB(corrupt, { memory }));
  }
  for (let n = 0; n < bytes.length; n += 17)
    assert.throws(() => parseGLB(bytes.subarray(0, n), { memory }));
  const f = fixture();
  f.doc.asset = { version: "1.0" };
  assert.throws(() => parseGLB(f.build(), { memory }), /asset version/);
  f.doc.asset = { version: "2.0" };
  f.doc.buffers = [{ byteLength: 128 }];
  assert.throws(() => parseGLB(f.build(), { memory }), /BIN length/);
  assert.equal(memory.status().count, 0);
});

test("Large scene depth is traversed iteratively and selected parents cannot form loops", () => {
  const f = fixture();
  const n = 12000;
  f.doc.nodes = Array.from({ length: n }, (_, i) =>
    i + 1 < n ? { children: [i + 1] } : { mesh: 0 },
  );
  f.doc.scenes = [{ nodes: [0] }];
  const model = parseGLB(f.build().buffer);
  assert.deepEqual(model.primitives[0].nodes, [n - 1]);
  model.destroy();
  f.nodes[1].children = [0];
  f.doc.nodes = f.nodes;
  f.doc.scenes = [{ nodes: [2] }];
  assert.throws(() => parseGLB(f.build()), /cycle/);
});

test("Unsigned short and integer indices preserve winding and flat normals", () => {
  for (const width of [2, 4]) {
    const f = fixture();
    f.views[1] = { buffer: 0, byteOffset: 108, byteLength: 3 * width };
    f.accessors[3].componentType = width === 2 ? 5123 : 5125;
    const data = new DataView(f.bytes.buffer);
    for (const [i, v] of [1, 0, 2].entries()) {
      if (width === 2) data.setUint16(108 + i * 2, v, true);
      else data.setUint32(108 + i * 4, v, true);
    }
    const smooth = parseGLB(f.build());
    assert.deepEqual([...smooth.primitives[0].mesh.indices], [1, 0, 2]);
    smooth.destroy();
    delete f.attrs.NORMAL;
    const flat = parseGLB(f.build());
    assert.deepEqual([...flat.primitives[0].mesh.indices], [0, 1, 2]);
    assert.equal(flat.primitives[0].mesh.vertices[5], -1);
    flat.destroy();
  }
});

test("Input accepts only local non-shared byte buffers", () => {
  const shared = new Uint8Array(new SharedArrayBuffer(8));
  assert.throws(() => parseGLB(shared), /shared input/);
  const bad = 42 as unknown as ArrayBuffer;
  assert.throws(() => parseGLB(bad), /expected byte/);
});

test("masked PBR surfaces preserve shared texture roles and independent alpha", () => {
  const f = fixture(
    new Uint8Array([
      137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82, 0, 0, 0, 2, 0, 0, 0, 2, 8, 6, 0,
      0, 0, 0, 0, 0, 0,
    ]),
  );
  f.bytes[27] = 96;
  f.pbr.baseColorFactor = [1, 1, 1, 0.75];
  f.pbr.metallicRoughnessTexture = { index: 0 };
  f.doc.materials = [
    {
      pbrMetallicRoughness: f.pbr,
      normalTexture: { index: 0, scale: 0.3 },
      occlusionTexture: { index: 0, strength: 0.2 },
      emissiveTexture: { index: 0 },
      emissiveFactor: [1, 0.5, 0.1],
      alphaMode: "MASK",
    },
  ];
  f.primitives.push({ ...f.primitives[0] });
  const parsed = parseGLB(f.build());
  const [{ mesh, material }, second] = parsed.primitives;
  assert.equal(material, second.material);
  const m = material.pbr;
  assert.ok(m);
  for (const role of [m.normal, m.orm, m.occlusion, m.emissive]) assert.equal(role, material.image);
  assert.equal(m.normalScale, 0.3);
  assert.equal(m.occlusionStrength, 0.2);
  assert.deepEqual(m.emission, [1, 0.5, 0.1]);
  assert.equal(m.opacity, 0.75);
  assert.equal(m.alphaCutoff, 0.5);
  assert.equal(mesh.vertexAlpha?.[0], Math.fround(96 / 255));
  assert.equal(mesh.vertices[11], 1);
  parsed.destroy();
});

test("invalid material data or optional vertex channels fail before GPU allocation", () => {
  for (const value of [
    { alphaMode: "UNKNOWN" },
    { alphaMode: "MASK", alphaCutoff: -0.1 },
    { emissiveFactor: [0, 2, 0] },
    { normalTexture: { index: 42 } },
    { occlusionTexture: { index: 42 } },
    { emissiveTexture: { index: 42 } },
  ]) {
    const f = fixture();
    f.doc.materials = [value];
    assert.throws(() => parseGLB(f.build()), /GLB/);
  }
  const f = fixture();
  f.attrs.TANGENT = 1;
  assert.throws(() => parseGLB(f.build()), /TANGENT/);
});

test("HDR emission strength is independent of base color and validates unknown required features", () => {
  const f = fixture(),
    key = "KHR_materials_emissive_strength";
  f.doc.extensionsRequired = [key];
  f.doc.extensionsUsed = [key];
  const strength = { emissiveStrength: 8 };
  f.doc.materials = [{ emissiveFactor: [1, 0.25, 0.5], extensions: { [key]: strength } }];
  const glb = parseGLB(f.build());
  assert.deepEqual(glb.primitives[0].material.pbr?.emission, [8, 2, 4]);
  glb.destroy();
  strength.emissiveStrength = -1;
  assert.throws(() => parseGLB(f.build()), /emissiveStrength/);
  f.doc.extensionsRequired = [key, "unsupported"];
  assert.throws(() => parseGLB(f.build()), /unsupported required/);
});

test("authored glTF tangents keep their handedness and split distinct accessor sets", () => {
  const f = fixture();
  f.views[4] = { buffer: 0, byteOffset: 84, byteLength: 48 };
  f.accessors[6] = { bufferView: 4, type: "VEC4", componentType: 5126, count: 3 };
  delete f.primitives[0].indices;
  delete f.attrs.TEXCOORD_0;
  f.primitives.push({ attributes: { ...f.attrs } });
  f.attrs.TANGENT = 6;
  const values = new Float32Array(f.bytes.buffer, 84, 12);
  values.set([1, 0, 0, -1, 1, 0, 0, -1, 1, 0, 0, -1]);
  const glb = parseGLB(f.build());
  assert.deepEqual(glb.primitives[0].mesh.tangents, values);
  assert.notEqual(glb.primitives[0].mesh, glb.primitives[1].mesh);
  glb.destroy();
  values[3] = 0;
  assert.throws(() => parseGLB(f.build()), /handedness/);
});

test("clearcoat factors and blended opacity survive without extra textures", () => {
  const f = fixture(),
    key = "KHR_materials_clearcoat";
  f.doc.extensionsUsed = [key];
  f.doc.extensionsRequired = [key];
  const values = { clearcoatFactor: 0.85, clearcoatRoughnessFactor: 0.2 };
  f.doc.materials = [
    {
      alphaMode: "BLEND",
      pbrMetallicRoughness: { baseColorFactor: [1, 1, 1, 0.5] },
      extensions: { [key]: values },
    },
  ];
  const glb = parseGLB(f.build());
  const { material } = glb.primitives[0];
  assert.equal(material.transparent, true);
  assert.equal(material.pbr?.opacity, 0.5);
  assert.equal(material.pbr?.coat, 0.85);
  assert.equal(material.pbr?.coatRoughness, 0.2);
  assert.equal(material.pbr?.alphaCutoff, undefined);
  glb.destroy();
  for (const bad of [
    { clearcoatFactor: 2 },
    { clearcoatRoughnessFactor: -1 },
    { clearcoatTexture: { index: 0 } },
    { clearcoatNormalTexture: { index: 0 } },
    { clearcoatRoughnessTexture: { index: 0 } },
  ]) {
    f.doc.materials = [{ extensions: { [key]: bad } }];
    assert.throws(() => parseGLB(f.build()), /GLB/);
  }
  f.doc.materials = [{ extensions: { [key]: { clearcoatFactor: 0.4 } } }];
  const solid = parseGLB(f.build());
  assert.equal(solid.primitives[0].material.pbr?.coat, 0.4);
  assert.equal(solid.primitives[0].material.pbr?.coatRoughness, 0);
  solid.destroy();
});
