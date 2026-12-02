import fs from "fs";
import path from "path";
import ts from "typescript";
import { describe, expect, it } from "vitest";
import { BUILTIN_AUTO_INSTALL_ADAPTERS } from "../src/adapter-discovery";
import { TOOL_PATTERNS } from "../src/commands/format-rules";

const packagesRoot = path.resolve(__dirname, "../..");
const coreRoot = path.join(packagesRoot, "ai-jue-core");
const cliRoot = path.join(packagesRoot, "ai-jue");
const adapterRoots = fs.readdirSync(packagesRoot, { withFileTypes: true })
  .filter((entry) => entry.isDirectory() && entry.name.startsWith("ai-jue-adapter-"))
  .map((entry) => path.join(packagesRoot, entry.name));

function collectTypeScriptFiles(directory: string): string[] {
  const files: string[] = [];
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const entryPath = path.join(directory, entry.name);
    if (entry.isDirectory()) files.push(...collectTypeScriptFiles(entryPath));
    else if (entry.isFile() && entry.name.endsWith(".ts")) files.push(entryPath);
  }
  return files;
}

function parseSource(filePath: string): ts.SourceFile {
  return ts.createSourceFile(
    filePath,
    fs.readFileSync(filePath, "utf8"),
    ts.ScriptTarget.Latest,
    true,
  );
}

function stringLiteralText(node: ts.Node | undefined): string | undefined {
  if (node && (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node))) {
    return node.text;
  }
  return undefined;
}

function importSpecifiers(source: ts.SourceFile): string[] {
  const specifiers: string[] = [];
  const visit = (node: ts.Node): void => {
    if (
      (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) &&
      node.moduleSpecifier
    ) {
      const specifier = stringLiteralText(node.moduleSpecifier);
      if (specifier) specifiers.push(specifier);
    } else if (
      ts.isImportEqualsDeclaration(node) &&
      ts.isExternalModuleReference(node.moduleReference)
    ) {
      const specifier = stringLiteralText(node.moduleReference.expression);
      if (specifier) specifiers.push(specifier);
    } else if (
      ts.isCallExpression(node) &&
      node.arguments[0] &&
      (node.expression.kind === ts.SyntaxKind.ImportKeyword ||
        (ts.isIdentifier(node.expression) && node.expression.text === "require"))
    ) {
      const specifier = stringLiteralText(node.arguments[0]);
      if (specifier) specifiers.push(specifier);
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return specifiers;
}

function collectIdentifiers(source: ts.SourceFile): Set<string> {
  const identifiers = new Set<string>();
  const visit = (node: ts.Node): void => {
    if (ts.isIdentifier(node)) identifiers.add(node.text);
    ts.forEachChild(node, visit);
  };
  visit(source);
  return identifiers;
}

function collectStringLiterals(node: ts.Node): string[] {
  const values: string[] = [];
  const visit = (child: ts.Node): void => {
    const value = stringLiteralText(child);
    if (value !== undefined) values.push(value);
    ts.forEachChild(child, visit);
  };
  visit(node);
  return values;
}

function propertyNameText(name: ts.PropertyName): string | undefined {
  if (ts.isIdentifier(name) || ts.isStringLiteral(name) || ts.isNumericLiteral(name)) {
    return name.text;
  }
  return undefined;
}

function findVariableInitializer(source: ts.SourceFile, name: string): ts.Expression | undefined {
  let initializer: ts.Expression | undefined;
  const visit = (node: ts.Node): void => {
    if (
      ts.isVariableDeclaration(node) &&
      ts.isIdentifier(node.name) &&
      node.name.text === name &&
      node.initializer
    ) {
      initializer = node.initializer;
      return;
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return initializer;
}

function readPackageJson(packageRoot: string): any {
  return JSON.parse(fs.readFileSync(path.join(packageRoot, "package.json"), "utf8"));
}

function dependencyNames(packageJson: any): string[] {
  return Object.keys({
    ...packageJson.dependencies,
    ...packageJson.devDependencies,
    ...packageJson.peerDependencies,
    ...packageJson.optionalDependencies,
  });
}

function isInside(root: string, candidate: string): boolean {
  const relative = path.relative(root, candidate);
  return relative === "" || (!relative.startsWith("..") && !path.isAbsolute(relative));
}

function isAdapterPackageName(value: string): boolean {
  return /^ai-jue-adapter-[a-z0-9-]+$/.test(value);
}

function findTargetTables(
  source: ts.SourceFile,
  targetNames: ReadonlySet<string>,
  allowedLiterals: ReadonlySet<ts.Node> = new Set(),
): ts.Node[] {
  const tables: ts.Node[] = [];
  const visit = (node: ts.Node): void => {
    if (ts.isArrayLiteralExpression(node)) {
      const directStrings = node.elements
        .map((element) => stringLiteralText(element))
        .filter((value): value is string => value !== undefined);
      const isTable = directStrings.some((value) => isAdapterPackageName(value) || targetNames.has(value));
      if (isTable && !allowedLiterals.has(node)) {
        tables.push(node);
        return;
      }
    } else if (ts.isObjectLiteralExpression(node)) {
      const directValues = node.properties
        .filter((property): property is ts.PropertyAssignment => ts.isPropertyAssignment(property))
        .map((property) => stringLiteralText(property.initializer))
        .filter((value): value is string => value !== undefined);
      const packageNames = directValues.filter(isAdapterPackageName);
      const targetValues = directValues.filter((value) => targetNames.has(value));
      const targetKeys = node.properties
        .map((property) => "name" in property ? propertyNameText(property.name) : undefined)
        .filter((name): name is string => Boolean(name && targetNames.has(name)));
      const isTable = packageNames.length >= 2 || targetValues.length >= 2 || targetKeys.length >= 2;
      if (isTable && !allowedLiterals.has(node)) {
        tables.push(node);
        return;
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return tables;
}

function findAllowedPolicyLiteral(source: ts.SourceFile, filePath: string): ts.Node | undefined {
  if (filePath.endsWith(path.join("src", "adapter-discovery.ts"))) {
    const initializer = findVariableInitializer(source, "BUILTIN_AUTO_INSTALL_ADAPTERS");
    if (initializer && ts.isNewExpression(initializer) && initializer.arguments?.length === 1) {
      const argument = initializer.arguments[0];
      return ts.isArrayLiteralExpression(argument) ? argument : undefined;
    }
    return undefined;
  }
  if (filePath.endsWith(path.join("src", "builtin-adapter-bootstrap.ts"))) {
    const initializer = findVariableInitializer(source, "BUILTIN_ADAPTER_BOOTSTRAP");
    return initializer && ts.isArrayLiteralExpression(initializer) ? initializer : undefined;
  }
  if (filePath.endsWith(path.join("src", "commands", "format-rules.ts"))) {
    const initializer = findVariableInitializer(source, "TOOL_PATTERNS");
    return initializer && ts.isObjectLiteralExpression(initializer) ? initializer : undefined;
  }
  if (filePath.endsWith(path.join("src", "normalize.ts"))) {
    let allowed: ts.Node | undefined;
    const visit = (node: ts.Node): void => {
      if (
        ts.isArrayLiteralExpression(node) &&
        node.elements.every((element) => ts.isStringLiteral(element)) &&
        node.elements.map((element) => (element as ts.StringLiteral).text).join(",") === "claude,codex,cursor"
      ) {
        allowed = node;
        return;
      }
      ts.forEachChild(node, visit);
    };
    visit(source);
    return allowed;
  }
  if (filePath.endsWith(path.join("src", "artifact-kind.ts"))) {
    let allowed: ts.Node | undefined;
    const visit = (node: ts.Node): void => {
      if (
        ts.isArrayLiteralExpression(node) &&
        node.elements.length === 1 &&
        stringLiteralText(node.elements[0]) === "claude-code"
      ) {
        allowed = node;
        return;
      }
      ts.forEachChild(node, visit);
    };
    visit(source);
    return allowed;
  }
  return undefined;
}

describe("architecture package boundaries", () => {
  it("keeps Core independent of the CLI and every Adapter", () => {
    const packageJson = readPackageJson(coreRoot);
    expect(dependencyNames(packageJson).filter((name) =>
      name === "ai-jue" || name.startsWith("ai-jue-adapter-"),
    )).toEqual([]);

    for (const filePath of collectTypeScriptFiles(path.join(coreRoot, "src"))) {
      const source = parseSource(filePath);
      for (const specifier of importSpecifiers(source)) {
        expect(specifier).not.toMatch(/^ai-jue(?:-adapter-|$)/);
        if (specifier.startsWith(".") || path.isAbsolute(specifier)) {
          const resolved = path.resolve(path.dirname(filePath), specifier);
          expect(isInside(coreRoot, resolved), `${filePath} imports ${specifier}`).toBe(true);
        }
      }
    }
  });

  it("keeps Adapters independent of each other and of the CLI", () => {
    for (const adapterRoot of adapterRoots) {
      const packageJson = readPackageJson(adapterRoot);
      expect(dependencyNames(packageJson).filter((name) =>
        name === "ai-jue" || name.startsWith("ai-jue-adapter-"),
      ), adapterRoot).toEqual([]);

      for (const filePath of collectTypeScriptFiles(path.join(adapterRoot, "src"))) {
        const source = parseSource(filePath);
        for (const specifier of importSpecifiers(source)) {
          expect(specifier, `${filePath} imports ${specifier}`).not.toMatch(/^ai-jue(?:-adapter-|$)/);
          if (specifier.startsWith(".") || path.isAbsolute(specifier)) {
            const resolved = path.resolve(path.dirname(filePath), specifier);
            expect(isInside(adapterRoot, resolved), `${filePath} imports ${specifier}`).toBe(true);
          }
        }
      }
    }
  });

  it("does not reintroduce host-owned Adapter alias, indicator, or target tables", () => {
    const cliSources = collectTypeScriptFiles(path.join(cliRoot, "src"));
    const forbiddenIdentifiers = ["ADAPTER_ALIAS_MAP", "ADAPTER_INDICATORS", "KNOWN_ADAPTERS"];
    const adapterPackageNames = adapterRoots.map((root) => readPackageJson(root).name);
    const targetNames = new Set([
      ...adapterPackageNames.map((name) => name.replace(/^ai-jue-adapter-/, "")),
      "claude-code",
    ]);
    for (const filePath of cliSources) {
      const source = parseSource(filePath);
      const identifiers = collectIdentifiers(source);
      for (const identifier of forbiddenIdentifiers) {
        expect(identifiers.has(identifier), `${filePath} declares ${identifier}`).toBe(false);
      }
      for (const specifier of importSpecifiers(source)) {
        expect(specifier, `${filePath} imports ${specifier}`).not.toMatch(/^ai-jue-adapter-/);
        if (specifier.startsWith(".") || path.isAbsolute(specifier)) {
          const resolved = path.resolve(path.dirname(filePath), specifier);
          expect(isInside(cliRoot, resolved), `${filePath} imports ${specifier}`).toBe(true);
        }
      }
      const allowedLiteral = findAllowedPolicyLiteral(source, filePath);
      const tables = findTargetTables(source, targetNames, allowedLiteral ? new Set([allowedLiteral]) : undefined);
      expect(
        tables.map((node) => {
          const position = source.getLineAndCharacterOfPosition(node.getStart(source));
          return `${position.line + 1}: ${node.getText(source).slice(0, 120)}`;
        }),
        `${filePath} contains a concrete target table`,
      ).toEqual([]);
    }
  });

  it("keeps installation policy and legacy format targets explicit and bounded", () => {
    const adapterPackageNames = adapterRoots.map((root) => readPackageJson(root).name).sort();
    expect([...BUILTIN_AUTO_INSTALL_ADAPTERS].sort()).toEqual(adapterPackageNames);
    expect(Object.keys(TOOL_PATTERNS).sort()).toEqual(["claude", "cursor", "opencode", "trae"]);
    expect([...new Set(Object.values(TOOL_PATTERNS).map((entry) => entry.adapter))].sort()).toEqual([
      "ai-jue-adapter-claude",
      "ai-jue-adapter-cursor",
    ]);

    const formatRulesPath = path.join(cliRoot, "src/commands/format-rules.ts");
    const importers = collectTypeScriptFiles(path.join(cliRoot, "src")).filter((filePath) =>
      importSpecifiers(parseSource(filePath)).some((specifier) => {
        if (!specifier.startsWith(".") && !path.isAbsolute(specifier)) return false;
        const resolved = path.isAbsolute(specifier)
          ? specifier
          : path.resolve(path.dirname(filePath), specifier);
        return resolved.replace(/\.(?:ts|js)$/, "") === formatRulesPath.replace(/\.ts$/, "");
      }),
    );
    expect(importers).toEqual([path.join(cliRoot, "src/commands/format.ts")]);
  });
});
