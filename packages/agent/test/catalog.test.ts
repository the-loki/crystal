import assert from "node:assert/strict";
import { test } from "node:test";
import { Catalog, operation, schema as s } from "@crystal/agent";

test("A caller can find a live operation, inspect its input and invoke it", async () => {
  const catalog = new Catalog();
  let zoom = 1;
  catalog.install([
    operation({
      id: "camera.setZoom",
      summary: "Set magnification",
      permission: "write",
      input: s.object({ zoom: s.number({ minimum: 0.25, maximum: 4 }) }),
      run: ({ zoom: value }) => {
        zoom = value;
        return { zoom };
      },
    }),
  ]);
  const agent = catalog.connect(["write"]);
  const page = agent.search({ query: "MAGNI" });
  assert.ok(page.ok);
  assert.deepEqual(page.value.items, [
    { id: "camera.setZoom", summary: "Set magnification", permission: "write" },
  ]);
  const detail = agent.describe("camera.setZoom");
  assert.ok(detail.ok);
  assert.deepEqual(detail.value.input, {
    type: "object",
    properties: { zoom: { type: "number", minimum: 0.25, maximum: 4 } },
    required: ["zoom"],
    additionalProperties: false,
  });
  assert.deepEqual(await agent.invoke("camera.setZoom", { zoom: 2 }), {
    ok: true,
    value: { zoom: 2 },
  });
  assert.equal(zoom, 2);
});

test("Strict bounds, required keys and extra properties are checked before writes", async () => {
  let writes = 0;
  const catalog = new Catalog();
  catalog.install([
    operation({
      id: "light.dim",
      summary: "Dim light",
      permission: "write",
      input: s.object({ intensity: s.number({ minimum: 0, maximum: 1 }) }),
      run: () => ++writes,
    }),
  ]);
  const agent = catalog.connect(["write"]);
  for (const args of [
    {},
    { intensity: -1 },
    { intensity: 1.01 },
    { intensity: NaN },
    { intensity: Infinity },
    { intensity: "0.3" },
    { intensity: 1, extra: true },
    [],
    Object.create({ intensity: 1 }),
  ]) {
    const result = await agent.invoke("light.dim", args);
    assert.ok(!result.ok);
    assert.equal(result.error.code, "INVALID_ARGUMENT");
  }
  assert.equal(writes, 0);
  assert.deepEqual(await agent.invoke("light.dim", { intensity: 0 }), { ok: true, value: 1 });
});

test("Nested arrays enforce optional fields, enum choices, string lengths, booleans and integers", async () => {
  const catalog = new Catalog();
  const point = s.object({ x: s.integer({ minimum: -1, maximum: 1 }), active: s.boolean() });
  catalog.install([
    operation({
      id: "map.draw",
      summary: "Draw a shape",
      permission: "write",
      input: s.object({
        points: s.array(point, { minItems: 1, maxItems: 2 }),
        color: s.enum(["red", "blue"]),
        label: s.optional(s.string({ minLength: 1, maxLength: 1 })),
      }),
      run: ({ points, color, label }) => {
        const typedColor: "red" | "blue" = color;
        return [points[0].x + 1, typedColor, label?.toUpperCase() ?? "", points[0].active];
      },
    }),
  ]);
  const agent = catalog.connect(["write"]);
  const valid = { points: [{ x: -1, active: true }], color: "blue" };
  assert.deepEqual(await agent.invoke("map.draw", valid), {
    ok: true,
    value: [0, "blue", "", true],
  });
  assert.deepEqual(await agent.invoke("map.draw", { ...valid, label: "🐾" }), {
    ok: true,
    value: [0, "blue", "🐾", true],
  });
  const invalid = [
    [{ points: [{ x: 0.5, active: false }] }, "/points/0/x"],
    [{ points: [{ x: 0, active: 1 }] }, "/points/0/active"],
    [{ points: [] }, "/points"],
    [{ points: [1, 2, 3] }, "/points"],
    [{ color: "green" }, "/color"],
    [{ label: "" }, "/label"],
    [{ label: "abc" }, "/label"],
    [{ "a/b~": true }, "/a~1b~0"],
  ] as const;
  for (const [patch, path] of invalid) {
    const result = await agent.invoke("map.draw", { ...valid, ...patch });
    assert.ok(!result.ok);
    assert.equal(result.error.path, `/args${path}`);
  }
});

function echo(id: string, permission: "read" | "write" | "debug" | "external" = "read") {
  return operation({ id, summary: "Echo", permission, input: s.object({}), run: () => id });
}

test("Access starts denied, private operations stay hidden and sessions cannot gain permissions", async () => {
  const catalog = new Catalog();
  const anonymous = catalog.connect();
  const grants = ["read"] as ("read" | "write")[];
  const observer = catalog.connect(grants);
  grants.push("write");
  catalog.install([
    echo("scene.get"),
    echo("scene.set", "write"),
    echo("gpu.capture", "debug"),
    echo("asset.save", "external"),
  ]);
  const hidden = anonymous.search();
  assert.ok(hidden.ok);
  assert.deepEqual(hidden.value.items, []);
  const visible = observer.search();
  assert.ok(visible.ok);
  assert.deepEqual(
    visible.value.items.map((item) => item.id),
    ["scene.get"],
  );
  for (const id of ["scene.set", "gpu.capture", "asset.save"]) {
    assert.deepEqual(observer.describe(id), observer.describe("object.unknown"));
    assert.deepEqual(await observer.invoke(id), await observer.invoke("object.unknown"));
  }
});

test("An extension installs atomically and its old disposer never removes a replacement", async () => {
  const catalog = new Catalog();
  const caller = catalog.connect(["read"]);
  assert.throws(() => catalog.install([echo("bad.duplicate"), echo("bad.duplicate")]));
  assert.ok(!caller.describe("bad.duplicate").ok);
  const first = echo("sample.frame");
  const unload = catalog.install([first, echo("sample.xyz")]);
  first.permission = "debug";
  assert.throws(() => catalog.install([echo("new.id"), echo("sample.frame")]));
  assert.ok(!caller.describe("new.id").ok);
  const old = caller.describe("sample.frame");
  assert.ok(old.ok);
  unload();
  assert.ok(!caller.describe("sample.frame").ok);
  assert.ok(!caller.describe("sample.xyz").ok);
  catalog.install([echo("sample.frame")]);
  unload();
  const stale = await caller.invoke("sample.frame", {}, old.value.revision);
  assert.ok(!stale.ok);
  assert.equal(stale.error.code, "STALE_REVISION");
  assert.deepEqual(await caller.invoke("sample.frame"), { ok: true, value: "sample.frame" });
});

test("Search uses a bounded stable page and invalidates cursors on catalog, query or grant changes", () => {
  const catalog = new Catalog();
  const reader = catalog.connect(["read"]);
  const writer = catalog.connect(["write"]);
  const unload = catalog.install([
    echo("scene.z"),
    echo("scene.a"),
    echo("scene.b"),
    echo("scene.aq", "write"),
  ]);
  const first = reader.search({ query: "scene", limit: 2 });
  assert.ok(first.ok);
  assert.deepEqual(
    first.value.items.map((item) => item.id),
    ["scene.a", "scene.b"],
  );
  const cursor = first.value.nextCursor;
  assert.ok(cursor);
  const last = reader.search({ query: "scene", cursor });
  assert.ok(last.ok);
  assert.deepEqual(
    last.value.items.map((item) => item.id),
    ["scene.z"],
  );
  assert.equal(last.value.nextCursor, undefined);
  assert.ok(!reader.search({ cursor, query: "other" }).ok);
  assert.ok(!writer.search({ cursor, query: "scene" }).ok);
  assert.ok(!reader.search({ cursor: "invalid" }).ok);
  assert.ok(!reader.search({ limit: 0 }).ok);
  assert.ok(!reader.search({ limit: 1000 }).ok);
  unload();
  assert.ok(!reader.search({ cursor, query: "scene" }).ok);
});

test("Failures are contained and history keeps only bounded, detached diagnostic metadata", async () => {
  const catalog = new Catalog(2);
  const agent = catalog.connect(["read"]);
  catalog.install([
    operation({
      id: "scene.inspect",
      summary: "Inspect scene",
      permission: "read",
      input: s.object({ id: s.string() }),
      run: async ({ id }) => {
        if (id === "private") throw new Error("sensitive token");
        return id;
      },
    }),
  ]);
  await agent.invoke("scene.missing");
  const failed = await agent.invoke("scene.inspect", { id: "private" });
  assert.ok(!failed.ok);
  assert.equal(failed.error.code, "EXECUTION_FAILED");
  assert.doesNotMatch(JSON.stringify(failed), /sensitive|private/);
  assert.deepEqual(await agent.invoke("scene.inspect", { id: "ok" }), { ok: true, value: "ok" });
  const history = catalog.history();
  assert.deepEqual(history, [
    { sequence: 2, id: "scene.inspect", code: "EXECUTION_FAILED" },
    { sequence: 3, id: "scene.inspect", code: "OK" },
  ]);
  history[0].id = "changed";
  assert.equal(catalog.history()[0].id, "scene.inspect");
  assert.throws(() => new Catalog(-1));
});

test("Invalid descriptors fail before any part of an extension becomes visible", () => {
  const catalog = new Catalog();
  const caller = catalog.connect(["read"]);
  const invalid = [
    { ...echo("scene.bad"), summary: "" },
    { ...echo("scene.bad"), permission: "unknown" },
    { ...echo("scene.bad"), run: null },
    { ...echo("scene.bad"), input: s.object({ x: s.number({ minimum: 3, maximum: 2 }) }) },
    { ...echo("scene.bad"), input: s.object({ x: s.array(s.number(), { minItems: -1 }) }) },
    { ...echo("scene.bad"), input: s.object({ x: s.enum([]) }) },
    { ...echo("scene.bad"), input: s.object({ x: s.object({ y: s.string({ maxLength: 0.5 }) }) }) },
    {
      ...echo("scene.bad"),
      input: s.object({
        x: { type: "string", pattern: "unvalidated" } as unknown as ReturnType<typeof s.string>,
      }),
    },
    {
      ...echo("scene.bad"),
      input: s.object({ x: { type: "other" } as unknown as ReturnType<typeof s.string> }),
    },
  ];
  for (const entry of invalid) {
    assert.throws(() => catalog.install([echo("sample.first"), entry as ReturnType<typeof echo>]));
    assert.ok(!caller.describe("sample.first").ok);
  }
});

test("Returned data cannot mutate live state and non-JSON results stay recoverable", async () => {
  const catalog = new Catalog();
  const source = { level: 1 };
  const values: Record<string, unknown> = {
    state: source,
    precision: Number.NaN,
    cycle: null,
    huge: 1n,
  };
  values.cycle = values;
  catalog.install([
    operation({
      id: "info.read",
      permission: "read",
      summary: "Inspect values",
      input: s.object({ key: s.string() }),
      run: ({ key }) => values[key],
    }),
  ]);
  const reader = catalog.connect(["read"]);
  const result = await reader.invoke("info.read", { key: "state" });
  assert.ok(result.ok);
  assert.deepEqual(result.value, { level: 1 });
  assert.notStrictEqual(result.value, source);
  for (const key of ["precision", "cycle", "huge"]) {
    const error = await reader.invoke("info.read", { key });
    assert.ok(!error.ok);
    assert.equal(error.error.code, "INVALID_RESULT");
  }
});

test("A command list accepts only complete, independently checked schema variants", async () => {
  const catalog = new Catalog();
  const command = s.anyOf([
    s.object({ type: s.enum(["swim"]), x: s.number({ minimum: -1, maximum: 1 }) }),
    s.object({ type: s.enum(["dash"]) }),
  ]);
  type Input = { type: "swim"; x: number } | { type: "dash" };
  const requests: Input[] = [];
  catalog.install([
    operation({
      id: "commands.send",
      permission: "write",
      summary: "Submit commands",
      input: s.object({ commands: s.array(command, { maxItems: 4 }) }),
      run: ({ commands }) => requests.push(...commands),
    }),
  ]);
  const agent = catalog.connect(["write"]);
  for (const bad of [
    { type: "other" },
    { type: "swim" },
    { type: "swim", x: 2 },
    { type: "dash", x: 0 },
  ]) {
    const result = await agent.invoke("commands.send", { commands: [{ type: "dash" }, bad] });
    assert.ok(!result.ok && result.error.code === "INVALID_ARGUMENT");
    assert.equal(result.error.path, "/args/commands/1");
  }
  assert.deepEqual(requests, []);
  const commands = [{ type: "swim", x: 0.75 }, { type: "dash" }];
  assert.ok((await agent.invoke("commands.send", { commands })).ok);
  assert.deepEqual(requests, commands);
  assert.throws(
    () =>
      catalog.install([
        operation({
          id: "bad",
          permission: "write",
          summary: "Invalid variant",
          input: s.object({ value: s.anyOf([]) }),
          run() {},
        }),
      ]),
    /Invalid/,
  );
});

test("A combined operation is hidden at every boundary unless all grants are present", async () => {
  const { restrict } = await import("../src/restrict.ts");
  const catalog = new Catalog();
  let runs = 0;
  const grants = ["debug"] as "debug"[];
  const action = operation({
    id: "viewport.advance",
    summary: "Return the new view",
    permission: "write",
    requires: grants,
    input: s.object({}),
    run: () => ++runs,
  });
  catalog.install([action]);
  grants.length = 0;
  const admin = catalog.connect(["read", "write", "debug"]);
  const result = admin.describe(action.id);
  assert.ok(result.ok);
  assert.deepEqual(result.value.requires, ["debug"]);
  (result.value.requires as string[]).length = 0;
  const found = admin.search();
  assert.ok(found.ok);
  assert.deepEqual(found.value.items[0].requires, ["debug"]);
  for (const permissions of [["debug"], ["read", "write"], ["read", "debug"], []] as const) {
    for (const client of [catalog.connect(permissions), restrict(admin, permissions)]) {
      const search = await client.search();
      assert.ok(search.ok && !search.value.items.length);
      assert.ok(!(await client.describe(action.id)).ok);
      assert.ok(!(await client.invoke(action.id)).ok);
    }
  }
  assert.equal(runs, 0);
  assert.ok((await restrict(admin, ["write", "debug"]).invoke(action.id)).ok);
  assert.equal(runs, 1);
});

test("Malformed secondary grants fail during installation", () => {
  for (const requires of [["debug", "debug"], ["write"], ["nobody"], "write", null]) {
    const catalog = new Catalog();
    const op = operation({
      id: "invalid",
      summary: "Invalid permission",
      permission: "write",
      input: s.object({}),
      run: () => true,
    });
    assert.throws(() => catalog.install([Object.assign(op, { requires })]), TypeError);
  }
});
