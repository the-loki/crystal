import { globSync, readFileSync } from "node:fs";
import ts from "typescript";

function nullish(node) {
  if (ts.isParenthesizedTypeNode(node)) return nullish(node.type);
  return (
    node.kind === ts.SyntaxKind.UndefinedKeyword ||
    (ts.isLiteralTypeNode(node) && node.literal.kind === ts.SyntaxKind.NullKeyword)
  );
}

export function findNullUnions(path, source) {
  const file = ts.createSourceFile(path, source, ts.ScriptTarget.Latest, true);
  const violations = [];
  function inspect(node) {
    if (ts.isUnionTypeNode(node) && node.types.some(nullish)) {
      const alias = node.parent;
      const shared =
        path === "packages/runtime/core/src/types.ts" &&
        ts.isTypeAliasDeclaration(alias) &&
        ["Nullable", "Optional"].includes(alias.name.text) &&
        alias.typeParameters?.length === 1;
      if (!shared) violations.push(file.getLineAndCharacterOfPosition(node.getStart()).line + 1);
    }
    ts.forEachChild(node, inspect);
  }
  inspect(file);
  return violations;
}

if (import.meta.main) {
  for (const path of globSync("**/*.{ts,tsx,cts,mts}", {
    exclude: ["**/node_modules/**", "**/dist/**", ".build/**", ".git/**", ".artifacts/**"],
  })) {
    for (const line of findNullUnions(path.replaceAll("\\", "/"), readFileSync(path, "utf8"))) {
      console.error(
        `${path}:${line} — Use Optional<T>, Nullable<T> or Maybe<T> from @crystal/core.`,
      );
      process.exitCode = 1;
    }
  }
}
