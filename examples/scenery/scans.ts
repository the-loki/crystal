import type { Batch, Mesh } from "@crystal/renderer";
import { type Memory, ResourceScope } from "@crystal/resources";
import { openBlocks, openMeshCut } from "@crystal/streaming";
import { virtualMeshOperations } from "@crystal/streaming/agent";
import { openVirtualMesh, type VirtualMesh } from "@crystal/streaming/virtual";
import { type Archive, type Library, loadScenery } from "./index.ts";
import type { Screen } from "./mount.ts";
import type { Stage } from "./stage.ts";

interface Scan {
  name: string;
  bytes: number;
  sha256: string;
  parts: number;
}

function selection(files: Archive, scan: Scan, mode: Screen["geometry"]) {
  return Object.fromEntries(
    Object.entries(files).filter(
      ([file, entry]) =>
        entry.kind !== "geometry" ||
        mode === "classic" ||
        (mode === "full" && file === `${scan.name}.glb.gz`),
    ),
  );
}

async function blocks(memory: Memory, scan: Scan) {
  const url = new URL(`./assets/${scan.name}/index.cgb`, document.baseURI);
  const archive = await openBlocks(
    { url, sha256: scan.sha256, bytes: scan.bytes },
    { memory, cacheBytes: 8 * 1024 ** 2, compressedBytes: 8 * 1024 ** 2 },
  );
  if (archive.parts.length !== scan.parts) {
    archive.destroy();
    throw RangeError("Unexpected number of scanned mesh parts");
  }
  return archive;
}

async function fixed(
  scope: ResourceScope,
  memory: Memory,
  stage: Stage,
  scan: Scan,
  detail: "classic" | "full",
) {
  const archive = await blocks(memory, scan);
  const meshes: Mesh[] = [],
    counts = new Map<Mesh, number>();
  let triangles = 0;
  try {
    for (const { manifest, read } of archive.parts) {
      const cut = await openMeshCut(stage.view.renderer, manifest, read, {
        memory,
        ...(detail === "classic" && { depth: 4 }),
      });
      meshes.push(scope.own(cut.mesh));
      counts.set(cut.mesh, cut.triangles);
      triangles += cut.triangles;
    }
    return { meshes, counts, triangles };
  } finally {
    archive.destroy();
  }
}

async function streamed(
  scope: ResourceScope,
  device: GPUDevice,
  memory: Memory,
  stage: Stage,
  scan: Scan,
) {
  const archive = scope.own(await blocks(memory, scan));
  const meshes: VirtualMesh[] = [];
  for (const part of archive.parts) {
    const size = part.manifest.pages.reduce((sum, page) => sum + page.bytes, 0);
    meshes.push(
      scope.own(
        await openVirtualMesh(device, part.manifest, part.read, {
          memory,
          bytes: Math.min(size, 40 * 1024 ** 2),
          errorPixels: 2,
          shadowErrorPixels: 2,
        }),
      ),
    );
  }
  const operations = virtualMeshOperations(meshes, "stage.geometry", {
    archive,
    reset: () => stage.view.reset(),
  });
  return { meshes, operations };
}

export type Scans = Awaited<ReturnType<typeof loadScans>>;
export async function loadScans(
  device: GPUDevice,
  memory: Memory,
  stage: Stage,
  files: Archive,
  scan: Scan,
  { geometry: detail, progress }: Pick<Screen, "geometry" | "progress">,
) {
  return ResourceScope.load(async (scope) => {
    const chosen = selection(files, scan, detail);
    const fixedCut =
      detail !== "virtual" && !Object.values(chosen).some((item) => item.kind === "geometry");
    const base = scope.own(
      await loadScenery(device, stage.view.renderer, memory, chosen, (value) =>
        progress(detail === "virtual" || fixedCut ? value * 0.9 : value),
      ),
    );
    const { meshes, operations } =
      detail === "virtual"
        ? await streamed(scope, device, memory, stage, scan)
        : { meshes: [], operations: [] };
    const cut = fixedCut ? await fixed(scope, memory, stage, scan, detail) : undefined;
    const parts = cut?.meshes ?? meshes;
    const art: Library = {
      ...base,
      detail,
      mesh(name, index = 0) {
        if (!parts.length) return base.mesh(name, index);
        if (name !== scan.name || !parts[index]) throw RangeError("Unknown scanned mesh part");
        return parts[index];
      },
      trianglesOf: (mesh) => cut?.counts.get(mesh) ?? base.trianglesOf(mesh),
      stats: {
        ...base.stats,
        triangles:
          base.stats.triangles +
          (cut?.triangles ?? 0) +
          meshes.reduce((n, m) => n + m.stats().leaves, 0),
      },
    };
    async function measure(batches: readonly Batch[], visible: readonly number[]) {
      const triangles =
        detail === "virtual"
          ? (await Promise.all(meshes.map((m) => m.collect()))).reduce(
              (sum, part) => sum + part.camera.triangles,
              0,
            )
          : batches.reduce((sum, b, i) => sum + art.trianglesOf(b.mesh) * visible[i], 0);
      return { mode: detail, camera: { triangles } };
    }
    progress(1);
    function settle() {
      return Promise.all(meshes.map((m) => m.idle()));
    }
    function inspect() {
      return meshes.map((m) => m.stats());
    }
    function display(mode: ReturnType<VirtualMesh["stats"]>["display"]) {
      if (!meshes.length || meshes[0].stats().display === mode) return;
      for (const mesh of meshes) mesh.configure({ display: mode });
      stage.view.reset();
    }
    return { art, operations, measure, settle, inspect, display };
  });
}
