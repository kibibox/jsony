// FILE: scripts/naming.ts
import { globSync, readFileSync } from "node:fs";
import { createScanner, SyntaxKind as K } from "typescript/unstable/ast";

export function canonical(name: string) {
  if (name === "Jsony") return "JSONYNode";
  return name.replace(/json_y(?![a-z])|jsony|json/gi, (token: string, index: number) => {
    const next = name[index + token.length];
    if (next && /[a-z]/.test(next)) return token;
    if (index && token.startsWith("j") && /[a-z0-9]/.test(name[index - 1]!)) return token;
    const upper = token.replace("_", "").toUpperCase();
    return !index && token.startsWith("j") ? upper.toLowerCase() : upper;
  });
}

export function inspect(file: string, text: string, offset = 0) {
  const scanner = createScanner(true, undefined, text);
  const errors: string[] = [];
  const templates: number[] = [];
  let depth = 0;
  for (let kind = scanner.scan(); kind !== K.EndOfFile; kind = scanner.scan()) {
    if (kind === K.SlashToken && /(?:^|[=(,:!]|\breturn)\s*$/.test(text.slice(0, scanner.getTokenStart()))) {
      scanner.reScanSlashToken();
      continue;
    }
    // Standalone scanners can encounter an unconsumed escape in a regex literal.
    if (scanner.getTokenEnd() <= scanner.getTokenStart()) {
      scanner.resetTokenState(scanner.getTokenStart() + 1);
      continue;
    }
    if (kind === K.TemplateHead) templates.push(depth);
    if (kind === K.OpenBraceToken) depth++;
    if (kind === K.CloseBraceToken) {
      if (templates.at(-1) === depth) {
        if (scanner.reScanTemplateToken(false) === K.TemplateTail) templates.pop();
      } else depth--;
    }
    const quoted = kind === K.StringLiteral || kind === K.NoSubstitutionTemplateLiteral;
    if (!quoted && kind !== K.Identifier && kind !== K.PrivateIdentifier) continue;
    const name = scanner.getTokenValue().replace(/^#/, "");
    if (!/json/i.test(name)) continue;
    const start = scanner.getTokenStart();
    if (quoted && !/^[a-zA-Z_$][\w$]*$/.test(name)) continue;
    if (quoted && file === "scripts/naming.test.ts" && /^tojsony(async)?$/i.test(name)) continue;
    if (quoted && !file.endsWith("api-snapshot.json") && !/^tojsony(async)?$/i.test(name) &&
        !/^\s*[:(]/.test(text.slice(scanner.getTokenEnd()))) continue;
    if (name === "resolveJsonModule" && /\bcompilerOptions\.$/.test(text.slice(0, start))) continue;
    const expected = canonical(name);
    if (name !== expected) {
      const line = offset + text.slice(0, start).split("\n").length;
      errors.push(`${file}:${line} ${name} -> ${expected}`);
    }
  }
  return errors;
}

if (import.meta.main) {
  const errors: string[] = [];
  for (const file of globSync(["**/*.ts", "**/*.md", "docs/api-snapshot.json"], {
    exclude: ["**/node_modules/**", ".dev-artifacts/**", ".idea/**", ".git/**"],
  })) {
    const text = readFileSync(file, "utf8");
    if (!file.endsWith(".md")) errors.push(...inspect(file, text));
    else for (const block of text.matchAll(/^```(?:ts|typescript|js|javascript)\s*\n([\s\S]*?)^```/gm))
      errors.push(...inspect(file, block[1]!, text.slice(0, block.index).split("\n").length));
  }
  if (errors.length) throw Error(errors.join("\n"));
  console.log("Canonical JSON and JSONY naming verified");
}
