import { globSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import ts from "typescript";

function entrypoints(root) {
  const files = globSync("packages/*/package.json", { cwd: root }).sort();
  return files.flatMap((file) => {
    const manifest = join(root, file);
    const { name, exports } = JSON.parse(readFileSync(manifest, "utf8"));
    return Object.entries(exports).map(([key, target]) => {
      if (!target.crystal) throw Error(`Missing source entry in ${file} (${key})`);
      return { from: name + key.slice(1), file: resolve(dirname(manifest), target.crystal) };
    });
  });
}

function location(root, node) {
  const source = node.getSourceFile();
  const path = relative(root, source.fileName).replaceAll("\\", "/");
  const line = source.getLineAndCharacterOfPosition(node.getStart()).line + 1;
  return `${path}:${line}`;
}

function visible(node) {
  if (!node || (node.name && ts.isPrivateIdentifier(node.name))) return false;
  return !(
    ts.getCombinedModifierFlags(node) &
    (ts.ModifierFlags.Private | ts.ModifierFlags.Protected)
  );
}

function describe(checker, symbol, node, kind) {
  if (kind === "type" && ts.isTypeAliasDeclaration(node)) return node.type.getText();
  const type =
    kind === "type"
      ? checker.getDeclaredTypeOfSymbol(symbol)
      : checker.getTypeOfSymbolAtLocation(symbol, node);
  const sig = kind === "class" ? type.getConstructSignatures()[0] : type.getCallSignatures()[0];
  return sig ? checker.signatureToString(sig, node) : checker.typeToString(type, node);
}

function page(rows, offset, size) {
  if (!Number.isSafeInteger(offset) || offset < 0) throw Error("Expected a non-negative offset");
  const items = rows.slice(offset, offset + size);
  const next = offset + items.length;
  return { total: rows.length, items, ...(next < rows.length && { next }) };
}

export function publicAPI(root) {
  const sources = entrypoints(root);
  const { config } = ts.readConfigFile(join(root, "tsconfig.json"), ts.sys.readFile);
  const { options } = ts.convertCompilerOptionsFromJson(config.compilerOptions, root);
  const program = ts.createProgram(
    sources.map((s) => s.file),
    options,
  );
  const checker = program.getTypeChecker();
  const rows = [];
  const entries = sources.map(({ from, file }) => {
    const source = program.getSourceFile(file);
    const module = source && checker.getSymbolAtLocation(source);
    if (!module) throw Error(`Cannot resolve ${from}`);
    const exports = checker.getExportsOfModule(module);
    const add = (name, symbol, kind) => {
      const node = symbol.valueDeclaration ?? symbol.declarations?.[0];
      if (!visible(node)) return;
      const source = location(root, node);
      if (source.startsWith("packages/")) rows.push({ from, name, kind, source, symbol, node });
    };
    for (const exp of exports) {
      const symbol = exp.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(exp) : exp;
      const name = exp.getName();
      const declaration = symbol.valueDeclaration ?? symbol.declarations?.[0];
      if (!declaration) throw Error(`Unknown export ${from}.${name}`);
      const typeOnly =
        !(symbol.flags & ts.SymbolFlags.Value) || checker.getTypeOnlyAliasDeclaration(exp);
      const kind = typeOnly
        ? "type"
        : symbol.flags & ts.SymbolFlags.Class
          ? "class"
          : symbol.flags & ts.SymbolFlags.Function
            ? "function"
            : "value";
      add(name, symbol, kind);
      const type =
        typeOnly || kind === "class"
          ? checker.getDeclaredTypeOfSymbol(symbol)
          : checker.getTypeOfSymbolAtLocation(symbol, declaration);
      function members(type, prefix = "") {
        for (const member of type.getProperties()) {
          const child = member.getName();
          if (child.startsWith("__@")) continue;
          const method = member.flags & ts.SymbolFlags.Method;
          add(`${name}.${child}`, member, prefix + (method ? "method" : "property"));
        }
      }
      members(type);
      if (kind === "class")
        members(checker.getTypeOfSymbolAtLocation(symbol, declaration), "static ");
    }
    return { from, exports: exports.length, source: relative(root, file).replaceAll("\\", "/") };
  });
  function lookup(query, { from, offset = 0 } = {}) {
    if (from !== undefined && !entries.some((entry) => entry.from === from))
      throw Error("Unknown package entry");
    const term = query.trim().toLowerCase();
    if (!from && !term) return page(entries, offset, 32);
    const matches = rows.filter(
      (row) =>
        (!from || row.from === from) &&
        (term ? row.name.toLowerCase().includes(term) : !row.name.includes(".")),
    );
    const rank = (row) =>
      row.name.toLowerCase() === term ? 0 : row.name.toLowerCase().startsWith(term) ? 1 : 2;
    matches.sort(
      (a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name) || a.from.localeCompare(b.from),
    );
    const result = page(matches, offset, 8);
    result.items = result.items.map(({ symbol, node, ...row }) => {
      const raw = describe(checker, symbol, node, row.kind).replaceAll(/\s+/g, " ");
      return { ...row, signature: raw.length > 240 ? `${raw.slice(0, 239)}…` : raw };
    });
    return result;
  }
  return { entries, lookup };
}

if (import.meta.main) {
  try {
    const {
      positionals,
      values: { from, offset },
    } = parseArgs({
      allowPositionals: true,
      options: { from: { type: "string" }, offset: { type: "string", default: "0" } },
    });
    if (positionals.length > 1) throw Error("Expected one search term");
    const api = publicAPI(fileURLToPath(new URL("../", import.meta.url)));
    console.log(JSON.stringify(api.lookup(positionals[0] ?? "", { from, offset: Number(offset) })));
  } catch (error) {
    console.error(error.message.slice(0, 200));
    process.exitCode = 1;
  }
}
