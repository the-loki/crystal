import type { IndirectBindings, IndirectMesh } from "@crystal/renderer";
import { type Memory, ResourceScope } from "@crystal/resources";
import type { MeshReader } from "./archive.ts";
import { bindDraw, type ClusterSettings, displays, type Tables } from "./cluster-draw.ts";
import { samples } from "./cluster-feedback.ts";
import { reserve } from "./cluster-gpu.ts";
import { pullSources } from "./cluster-shaders.ts";
import { buildDirectory, counters, errorPixels, pageWords } from "./cluster-table.ts";
import type { MeshManifest } from "./format.ts";
import { ClusterCache } from "./residency.ts";

export type VirtualMeshOptions = Partial<ClusterSettings> & {
  bytes?: number;
  memory?: Memory;
  maxLoads?: number;
  signal?: AbortSignal;
};

function display(mode: ClusterSettings["display"]) {
  if (!displays.includes(mode)) throw RangeError("Invalid cluster display");
  return mode;
}

function dimensions(device: GPUDevice, { pages }: MeshManifest, requested?: number) {
  const limit = Math.min(device.limits.maxStorageBufferBindingSize, device.limits.maxBufferSize);
  const nodes = pages.length * pageWords * 4;
  if (
    !nodes ||
    nodes > limit ||
    Math.ceil(pages.length / 64) > device.limits.maxComputeWorkgroupsPerDimension
  )
    throw RangeError("Geometry directory exceeds device limits");
  const total = pages.reduce((n, p) => n + p.bytes, 0);
  const bytes = requested ?? Math.min(total, limit, Math.max(pages[0].bytes, 32 * 1024 * 1024));
  if (
    !Number.isSafeInteger(bytes) ||
    bytes < pages[0].bytes ||
    bytes % 4 ||
    bytes > limit ||
    bytes <= 0
  )
    throw RangeError("Invalid virtual geometry heap capacity");
  return { bytes, nodes, addresses: pages.length * 4 };
}

function inspect(cache: ClusterCache, source: Tables, leaves: number) {
  const { views, nodes, address, settings } = source;
  function stats() {
    const camera = { ...samples(), occludedPages: 0 },
      shadow = samples();
    let skipped = 0,
      errors = 0,
      completed = 0;
    for (const v of views) {
      v.add(camera, 0);
      camera.occludedPages += v.values[14];
      v.add(shadow, 1);
      completed += v.completed;
      errors += v.errors;
      skipped += v.skipped;
    }
    return {
      ...cache.stats(),
      ...settings,
      leaves,
      pages: cache.directory.length,
      directoryBytes: nodes.size + address.size,
      views: views.size,
      camera,
      shadow,
      feedback: { completed, skipped, errors },
    };
  }
  async function collect() {
    await Promise.all([...views].map((v) => v.collect()));
    return stats();
  }
  function page(id: number) {
    const count = cache.directory.length;
    if (!Number.isInteger(id) || id < 0 || id >= count)
      throw RangeError("Unknown virtual geometry page");
    let camera = 0,
      shadow = 0,
      priority = 0;
    for (const { values } of views) {
      priority = Math.max(priority, values[counters + id]);
      camera += values[counters + count + id];
      shadow += values[counters + count * 2 + id];
    }
    return {
      ...structuredClone(cache.directory[id]),
      camera,
      shadow,
      priority,
      resident: cache.locations[id] >= 0,
    };
  }
  return {
    page,
    stats,
    collect,
    async idle() {
      await collect();
      await cache.idle();
    },
  };
}

function connect(
  scope: ResourceScope,
  device: GPUDevice,
  cache: ClusterCache,
  source: Tables,
  format: number,
  leaves: number,
) {
  const { min, max } = cache.directory[0];
  const center = min.map((x, i) => (x + max[i]) * 0.5);
  const extent = max.map((x, i) => x - center[i]);
  const bounds = Object.freeze([...center, 0, ...extent, 0]);
  const draws = new Set<ReturnType<typeof bindDraw>>();
  let live = true,
    revision = 0;
  function active() {
    if (!live) throw Error("Virtual mesh released");
  }
  scope.defer(() => {
    live = false;
    for (const draw of draws) draw.destroy();
    draws.clear();
  });
  function configure(options: Partial<ClusterSettings>) {
    active();
    const previous = source.settings;
    const camera = errorPixels(options.errorPixels ?? previous.errorPixels);
    const shadow = errorPixels(options.shadowErrorPixels ?? previous.shadowErrorPixels);
    previous.display = display(options.display ?? previous.display);
    if (shadow !== previous.shadowErrorPixels) revision++;
    previous.errorPixels = camera;
    previous.shadowErrorPixels = shadow;
  }
  return {
    ...inspect(cache, source, leaves),
    bounds,
    extra: format !== 0,
    pull: pullSources[format],
    get revision() {
      return revision + cache.version;
    },
    usableOn: (gpu: GPUDevice) => live && device === gpu,
    bind(input: IndirectBindings) {
      active();
      if (input.device !== device) throw Error("Different GPU device for geometry");
      const draw = bindDraw(input, source);
      draws.add(draw);
      return {
        ...draw,
        destroy() {
          if (draws.delete(draw)) draw.destroy();
        },
      };
    },
    configure,
    trim() {
      active();
      cache.trim();
    },
    retry() {
      active();
      cache.retry();
    },
  };
}

export function openVirtualMesh(
  device: GPUDevice,
  manifest: MeshManifest,
  read: MeshReader,
  options: VirtualMeshOptions = {},
): Promise<VirtualMesh> {
  return ResourceScope.load(async (scope) => {
    const { memory, signal, maxLoads } = options;
    signal?.throwIfAborted();
    const settings = {
      display: display(options.display ?? "shaded"),
      errorPixels: errorPixels(options.errorPixels ?? 2),
      shadowErrorPixels: errorPixels(options.shadowErrorPixels ?? 2),
    };
    const format = Number(manifest.tangents) + 2 * Number(manifest.vertexAlpha);
    const size = dimensions(device, manifest, options.bytes);
    const { bytes, addresses } = size;
    const storage = GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST;
    const make = reserve(scope, device, memory, "Virtual geometry storage", {
      vram: bytes + addresses + size.nodes,
      ram: addresses,
    });
    const heap = make("Cluster heap", bytes, storage);
    const cache = scope.own(
      await ClusterCache.open(manifest, read, {
        bytes,
        ...(memory ? { memory } : {}),
        ...(signal ? { signal } : {}),
        ...(maxLoads !== undefined ? { maxLoads } : {}),
        upload(offset, data) {
          device.queue.writeBuffer(heap, offset, data);
        },
      }),
    );
    signal?.throwIfAborted();
    const nodes = make("Geometry hierarchy", size.nodes, storage);
    const address = make("Resident cluster addresses", addresses, storage);
    const scratch = memory?.reserve("Geometry table staging", { ram: size.nodes });
    let layout: ReturnType<typeof buildDirectory>;
    try {
      layout = buildDirectory(cache.directory);
      device.queue.writeBuffer(nodes, 0, layout.data);
    } finally {
      scratch?.release();
    }
    const { leaves, meshlets } = layout;
    const priorities = new Uint32Array(cache.directory.length);
    const views: Tables["views"] = new Set();
    let version = -1;
    function refresh() {
      if (version === cache.version) return;
      device.queue.writeBuffer(address, 0, cache.locations);
      version = cache.version;
    }
    function feed() {
      priorities.fill(0);
      for (const view of views) view.merge(priorities);
      cache.feed(priorities);
    }
    return connect(
      scope,
      device,
      cache,
      { heap, nodes, address, views, settings, meshlets, refresh, feed },
      format,
      leaves,
    );
  });
}
export type VirtualMesh = ReturnType<typeof connect> & IndirectMesh;
