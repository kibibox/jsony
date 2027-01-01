// FILE: scripts/typescript-source.ts
import { execFileSync } from "node:child_process";
import { transformSync } from "esbuild";
import { existsSync, lstatSync, readdirSync, readFileSync } from "node:fs";
import { join, posix, relative, resolve, sep } from "node:path";

export const projects = ["tsconfig.tests.json", "tsconfig.tools.json", "website/tsconfig.json"];

export function violations(root: string, checked: ReadonlySet<string>) {
  const paths = new Set<string>();
  // Always inspect the index, even for force-added files in generated directories.
  if (existsSync(join(root, ".git"))) {
    const inventory = execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard", "-z"], {
      cwd: root,
      encoding: "utf8",
    });
    for (const path of inventory.split("\0")) paths.add(path);
  }
  function visit(dir: string) {
    for (const entry of readdirSync(join(root, dir), { withFileTypes: true })) {
      const path = posix.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (
          [".git", "node_modules"].includes(entry.name) ||
          [".idea", ".dev-artifacts"].includes(path) ||
          /^packages\/[^/]+\/dist$/.test(path)
        )
          continue;
        visit(path);
      } else paths.add(path);
    }
  }
  visit("");
  return [...paths].sort().flatMap((path) => {
    if (/\.(?:[cm]?js|jsx)$/i.test(path)) return [path + " must be authored in TypeScript"];
    if (
      /\.(?:[cm]?ts|tsx)$/i.test(path) &&
      path
        .split("/")
        .some((_, index, parts) =>
          lstatSync(join(root, ...parts.slice(0, index + 1)), { throwIfNoEntry: false })?.isSymbolicLink(),
        )
    )
      return [path + " must be a local source file"];
    if (/\.(?:[cm]?ts|tsx)$/i.test(path) && !checked.has(path))
      return [path + " is outside strict type checking"];
    if (
      /\.[cm]?ts$/i.test(path) &&
      !path.endsWith(".d.ts") &&
      existsSync(join(root, path)) &&
      renamesFacade(readFileSync(join(root, path), "utf8"))
    )
      return [path + " must import JSONY directly"];
    return [];
  });
}

if (import.meta.main) {
  const root = process.cwd();
  const checked = new Set(
    projects.flatMap((project) =>
      execFileSync(resolve("node_modules/.bin/tsc"), ["-p", project, "--listFilesOnly"], { encoding: "utf8" })
        .trim()
        .split(/\r?\n/)
        .map((path) => relative(root, path).split(sep).join("/")),
    ),
  );
  const errors = violations(root, checked);
  if (errors.length) throw Error(errors.join("\n"));
  console.log("TypeScript source and project coverage verified");
}

// Normalize TypeScript syntax and comments before inspecting module bindings.
export function renamesFacade(source: string) {
  if (!source.includes("JSONY")) return false;
  const { code } = transformSync(source, {
    loader: "ts",
    target: "esnext",
    supported: { "template-literal": false },
    tsconfigRaw: { compilerOptions: { verbatimModuleSyntax: true } },
  });
  return (
    /^(?:import|export)\s+(?:[\w$]+,\s*)?\{[^}]*\bas JSONY\b/m.test(code) ||
    /^\s*(?:const|let|var) \{[^}]*\bJSONYDocument: JSONY\b/m.test(code)
  );
}
