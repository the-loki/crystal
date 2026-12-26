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
]);
await serveStdio(catalog.connect(["read"]));
