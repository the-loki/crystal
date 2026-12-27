import assert from "node:assert/strict";
import { test } from "node:test";
import { loadGLB, parseGLB } from "@crystal/gltf";
import type { DynamicMesh, MeshData } from "@crystal/renderer";
import { Memory } from "@crystal/resources";
import { rig } from "./rig.ts";

test("Skin palettes use joint world transforms in bind order and omit the mesh node transform", () => {
  const f = rig();
  f.primitives.push({ ...f.primitives[0] });
  const model = parseGLB(f.build());
  const { skin } = model.primitives[0];
  assert.ok(skin);
  assert.equal(model.primitives[1].skin, skin);
  assert.equal(model.skins.length, 1);
  assert.equal(model.skins[0], skin.rig);
  assert.deepEqual([...skin.rig.joints], [0, 1]);
  assert.equal(model.nodeNames[1], "Elbow");
  assert.equal(model.matrices[2][12], 12);
  const { palette } = skin.rig;
  assert.equal(palette[28], 0);
  model.sample(0, 1);
  assert.ok(Math.abs(palette[28] - 0.8) < 1e-6);
  const revision = skin.rig.revision;
  model.sample(0, 1);
  assert.equal(skin.rig.revision, revision);
  model.sample(1, 1);
  assert.ok(Math.abs(palette[28] - 0.25) < 1e-6);
  assert.ok(Math.abs(palette[29] + 0.25) < 1e-6);
  model.reset();
  assert.equal(palette[28], 0);
  model.destroy();
  assert.equal(model.skins.length, 0);
});

test("A mesh can be skinned, static or use a second rig without sharing the wrong deformations", () => {
  const f = rig();
  const second = { ...f.skin };
  delete second.inverseBindMatrices;
  f.doc.skins = [f.skin, second];
  f.nodes.push({ mesh: 0, skin: 1 }, { mesh: 0 }, { mesh: 0, skin: 0 });
  f.doc.scenes = [{ nodes: [0, 2, 3, 4, 5] }];
  const model = parseGLB(f.build());
  assert.equal(model.primitives.length, 3);
  const [a, b, c] = model.primitives;
  assert.deepEqual(a.nodes, [2, 5]);
  assert.ok(a.skin && b.skin);
  assert.notEqual(a.mesh, b.mesh);
  assert.notEqual(a.mesh, c.mesh);
  assert.equal(b.skin.rig.palette[28], 0.25);
  assert.equal(c.skin, undefined);
  model.destroy();
});

test("Flat normals expand skin data with the same vertex remapping as indices", () => {
  const f = rig();
  delete f.attrs.NORMAL;
  f.bytes.set([2, 0, 1], 84);
  const model = parseGLB(f.build());
  const { skin, mesh } = model.primitives[0];
  assert.ok(skin);
  assert.deepEqual([...skin.joints], [0, 1, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0]);
  assert.ok(Math.abs(skin.weights[0] - 127 / 255) < 1e-6);
  assert.equal(mesh.vertices[0], 0);
  model.destroy();
});

test("Malformed rigs and weights release decoded data and reject invalid hierarchy", () => {
  const memory = new Memory();
  type Change = (f: ReturnType<typeof rig>) => void;
  const cases: Change[] = [
    (f) => {
      f.skin.joints = [0, 0];
    },
    (f) => {
      f.skin.joints = [0, 999];
    },
    (f) => {
      f.skin.joints = [0, 2];
    },
    (f) => {
      f.skin.skeleton = 1;
    },
    (f) => {
      f.skin.joints = [];
    },
    (f) => {
      f.skin.inverseBindMatrices = 1;
    },
    (f) => {
      f.bind[15] = 0;
    },
    (f) => {
      f.skin.joints = [0, 1];
      f.doc.scenes = [{ nodes: [2] }];
    },
    (f) => {
      f.nodes[2].skin = 4;
    },
    (f) => {
      delete f.nodes[2].mesh;
    },
    (f) => {
      delete f.attrs.JOINTS_0;
    },
    (f) => {
      f.attrs.WEIGHTS_1 = f.attrs.WEIGHTS_0;
    },
    (f) => {
      f.joints[1] = 2;
    },
    (f) => {
      f.weights.fill(0);
    },
    (f) => {
      f.accessors[Number(f.attrs.WEIGHTS_0)].normalized = false;
    },
    (f) => {
      f.accessors[Number(f.attrs.JOINTS_0)].normalized = true;
    },
    (f) => {
      f.accessors[Number(f.attrs.JOINTS_0)].count = 1;
    },
  ];
  for (const change of cases) {
    const f = rig();
    change(f);
    assert.throws(() => parseGLB(f.build(), { memory }), /GLB/, String(change));
    assert.equal(memory.status().count, 0);
  }
});

function upload(memory: Memory) {
  let vertices = new Float32Array(),
    writes = 0,
    creates = 0,
    destroyed = 0;
  const renderer = {
    createMesh(): never {
      throw Error("Expected a dynamic mesh");
    },
    createDynamicMesh(data: MeshData) {
      creates++;
      vertices = data.vertices.slice();
      return {
        write(source: Float32Array) {
          vertices = source.slice();
          writes++;
        },
        destroy() {
          destroyed++;
        },
      } as DynamicMesh;
    },
  };
  return {
    options: { memory, renderer, device: {} as GPUDevice },
    state: () => ({ vertices, writes, creates, destroyed }),
  };
}

test("CPU skinning moves weighted vertices exactly once, shares shaded instances and resets", async () => {
  const memory = new Memory(),
    f = rig();
  f.primitives.push({ ...f.primitives[0] });
  const { options, state } = upload(memory);
  const model = await loadGLB(f.build(), options);
  assert.equal(model.batches.length, 2);
  assert.equal(model.batches[0].mesh, model.batches[1].mesh);
  assert.equal(model.batches[0].instances[0].model[12], 0);
  const rest = state().vertices;
  assert.equal(state().creates, 1);
  assert.equal(rest[12], Math.fround(0.68));
  const used = memory.status().ram.used;
  model.sample(1, 1);
  const bent = state().vertices;
  assert.equal(bent[0], rest[0]);
  assert.ok(Math.abs(bent[12] - 0.93) < 1e-6);
  assert.ok(Math.abs(bent[13] - 0.43) < 1e-6);
  assert.ok(Math.abs(bent[24] + (0.43 * 128) / 255) < 1e-6);
  model.sample(1, 1);
  assert.equal(state().writes, 1);
  model.blend(0, 1, 1, 1, 0.5);
  assert.ok(Math.abs(state().vertices[0] - rest[0] - 0.4) < 1e-6);
  model.reset();
  assert.deepEqual(state().vertices, rest);
  assert.equal(memory.status().ram.used, used);
  model.destroy();
  model.destroy();
  assert.equal(state().destroyed, 1);
  assert.equal(memory.status().count, 0);
});

test("A custom skin backend receives changed poses and releases its shared mesh once", async () => {
  const memory = new Memory();
  const { options, state } = upload(memory);
  const f = rig();
  f.primitives.push({ ...f.primitives[0] });
  const offsets: number[] = [];
  const model = await loadGLB(f.build(), {
    ...options,
    skinning(bind, { rig }, { createMesh }) {
      const mesh = createMesh(bind);
      return {
        mesh,
        update() {
          offsets.push(rig.palette[28]);
        },
        destroy: () => mesh.destroy(),
      };
    },
  });
  model.sample(0, 1);
  model.sample(0, 1);
  model.reset();
  assert.equal(offsets.length, 2);
  assert.ok(Math.abs(offsets[0] - 0.8) < 1e-6);
  assert.equal(offsets[1], 0);
  model.destroy();
  model.destroy();
  assert.equal(state().creates, 1);
  assert.equal(state().destroyed, 1);
  assert.equal(memory.status().count, 0);
});

test("A failed skin backend releases decoded allocations and earlier meshes", async () => {
  const memory = new Memory();
  const f = rig();
  f.nodes.push({ mesh: 0 });
  f.doc.scenes = [{ nodes: [0, 2, 3] }];
  const { options, state } = upload(memory);
  await assert.rejects(loadGLB(f.build(), options), /Expected a dynamic mesh/);
  assert.equal(state().destroyed, 1);
  assert.equal(memory.status().count, 0);
});
