import fs from "fs";
import path from "path";
import ts from "typescript";
import { describe, expect, it } from "vitest";

const sourceRoot = path.resolve(__dirname, "../src");

function collectTypeScriptFiles(directory: string): string[] {
  const files: string[] = [];
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const entryPath = path.join(directory, entry.name);
    if (entry.isDirectory()) files.push(...collectTypeScriptFiles(entryPath));
    else if (entry.isFile() && entry.name.endsWith(".ts")) files.push(entryPath);
  }
  return files;
}

function resolveRelativeImport(fromFile: string, specifier: string): string | null {
  if (!specifier.startsWith(".")) return null;
  const base = path.resolve(path.dirname(fromFile), specifier);
  const candidates = [base, `${base}.ts`, `${base}.js`, path.join(base, "index.ts")];
  return candidates.find((candidate) =>
    fs.existsSync(candidate) && fs.statSync(candidate).isFile(),
  ) ?? null;
}

function findImportCycles(): string[][] {
  const files = collectTypeScriptFiles(sourceRoot);
  const graph = new Map<string, string[]>();

  for (const file of files) {
    const source = ts.createSourceFile(
      file,
      fs.readFileSync(file, "utf8"),
      ts.ScriptTarget.Latest,
      true,
    );
    const dependencies = new Set<string>();
    const visit = (node: ts.Node): void => {
      let specifier: string | undefined;
      if (
        (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) &&
        node.moduleSpecifier &&
        ts.isStringLiteral(node.moduleSpecifier)
      ) {
        specifier = node.moduleSpecifier.text;
      } else if (
        ts.isCallExpression(node) &&
        node.arguments[0] &&
        ts.isStringLiteral(node.arguments[0]) &&
        (node.expression.kind === ts.SyntaxKind.ImportKeyword ||
          (ts.isIdentifier(node.expression) && node.expression.text === "require"))
      ) {
        specifier = node.arguments[0].text;
      } else if (
        ts.isImportEqualsDeclaration(node) &&
        ts.isExternalModuleReference(node.moduleReference) &&
        node.moduleReference.expression &&
        ts.isStringLiteral(node.moduleReference.expression)
      ) {
        specifier = node.moduleReference.expression.text;
      }
      if (specifier) {
        const dependency = resolveRelativeImport(file, specifier);
        if (dependency) dependencies.add(dependency);
      }
      ts.forEachChild(node, visit);
    };
    visit(source);
    graph.set(file, [...dependencies]);
  }

  const state = new Map<string, "visiting" | "visited">();
  const cycles: string[][] = [];
  const visitFile = (file: string, stack: string[]): void => {
    state.set(file, "visiting");
    for (const dependency of graph.get(file) ?? []) {
      if (state.get(dependency) === "visiting") {
        const start = stack.indexOf(dependency);
        cycles.push([...stack.slice(start), dependency]);
      } else if (!state.has(dependency)) {
        visitFile(dependency, [...stack, dependency]);
      }
    }
    state.set(file, "visited");
  };
  for (const file of files) {
    if (!state.has(file)) visitFile(file, [file]);
  }
  return cycles.map((cycle) => cycle.map((file) => path.relative(sourceRoot, file)));
}

describe("architecture import graph", () => {
  it("has no static or dynamic relative-import cycles", () => {
    expect(findImportCycles()).toEqual([]);
  });
});
