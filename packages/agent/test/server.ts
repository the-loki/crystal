import { Catalog, operation, schema as s } from "@crystal/agent";
import { serveStdio } from "@crystal/agent/stdio";

const catalog = new Catalog();
catalog.install([
  operation({
    id: "demo.echo",
    summary: "Echo text",
    permission: "read",
    input: s.object({ text: s.string({ maxLength: 16 }) }),
    run: ({ text }) => ({ text }),
  }),
  operation({
    id: "demo.preview",
    summary: "Render the current pixel",
    permission: "read",
    input: s.object({}),
    run: () => ({
      type: "image",
      mimeType: "image/png",
      width: 1,
      height: 1,
      data: "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=",
    }),
  }),
]);
await serveStdio(catalog.connect(["read"]));
