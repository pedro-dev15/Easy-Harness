import { readdir, readFile, stat } from "node:fs/promises";
import {
  basename,
  dirname,
  extname,
  join,
  relative,
  resolve,
  sep,
} from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);
export type EvidenceSource = "path" | "git" | "config";
export interface Fact<T> {
  value: T;
  source: EvidenceSource;
  evidence?: string;
}
export interface ScanResult {
  root: string;
  stack: Fact<string>[];
  manifests: Fact<string>[];
  packageManagers: Fact<string>[];
  npmScripts: Fact<{ name: string; command: string }>[];
  entryPoints: Fact<string>[];
  tests: Fact<string>[];
  quality: Fact<string>[];
  ci: Fact<string>[];
  agentDocs: Fact<string>[];
  sensitiveFiles: Fact<string>[];
  hooks: Fact<string>[];
  modules: Fact<string>[];
  git: Fact<string>[];
}

const manifestNames = [
  "package.json",
  "tsconfig.json",
  "pyproject.toml",
  "go.mod",
  "Cargo.toml",
  "pom.xml",
  "Gemfile",
  "composer.json",
  "requirements.txt",
  "Pipfile",
  "deno.json",
  "deno.jsonc",
];
const excludedDirs = new Set(["node_modules", "dist", "coverage", ".git"]);
const secretPatterns = [
  /(\b(?:token|password|passwd|secret|api[_-]?key|authorization)\s*[:=]\s*)[^\s,;]+/gi,
  /\b(?:gh[pousr]_[A-Za-z0-9_]{20,}|sk-[A-Za-z0-9_-]{16,})\b/g,
];
function mask(text: string): string {
  return secretPatterns.reduce(
    (value, pattern) => value.replace(pattern, "$1[REDACTED]"),
    text,
  );
}
function fact<T>(value: T, source: EvidenceSource, evidence?: string): Fact<T> {
  return evidence
    ? { value, source, evidence: mask(evidence) }
    : { value, source };
}
function normalize(path: string): string {
  return path.split(sep).join("/");
}

async function walk(root: string, ignores: string[]): Promise<string[]> {
  const found: string[] = [];
  async function visit(directory: string): Promise<void> {
    for (const entry of await readdir(directory, { withFileTypes: true })) {
      const absolute = join(directory, entry.name);
      const rel = normalize(relative(root, absolute));
      if (
        entry.isDirectory() &&
        (excludedDirs.has(entry.name) || ignored(rel, ignores, true))
      )
        continue;
      const isEnvFile = /(^|\/)\.env[^/]*$/.test(rel);
      if (entry.isFile() && ignored(rel, ignores, false) && !isEnvFile)
        continue;
      if (entry.isDirectory()) await visit(absolute);
      else if (entry.isFile()) found.push(rel);
    }
  }
  await visit(root);
  return found.sort();
}
function ignored(
  path: string,
  patterns: string[],
  directory: boolean,
): boolean {
  let result = false;
  for (let raw of patterns) {
    raw = raw.trim();
    if (!raw || raw.startsWith("#")) continue;
    const negated = raw.startsWith("!");
    if (negated) raw = raw.slice(1);
    raw = raw.replace(/^\//, "").replace(/\/$/, "");
    const escaped = raw
      .replace(/[.+^${}()|[\]\\]/g, "\\$&")
      .replace(/\*\*/g, "§")
      .replace(/\*/g, "[^/]*")
      .replace(/§/g, ".*")
      .replace(/\?/g, "[^/]");
    const re = new RegExp(`(?:^|/)${escaped}${directory ? "(?:/.*)?" : ""}$`);
    if (re.test(path)) result = !negated;
  }
  return result;
}
async function git(root: string, args: string[]): Promise<string[]> {
  try {
    const { stdout } = await execFileAsync("git", args, {
      cwd: root,
      timeout: 5000,
      maxBuffer: 1024 * 1024,
    });
    return stdout.trim().split(/\r?\n/).filter(Boolean);
  } catch {
    return [];
  }
}
const codeExtensions: Record<string, string> = {
  ".ts": "TypeScript",
  ".tsx": "TypeScript/JSX",
  ".js": "JavaScript",
  ".jsx": "JavaScript/JSX",
  ".mjs": "JavaScript",
  ".cjs": "JavaScript",
  ".py": "Python",
  ".go": "Go",
  ".rs": "Rust",
  ".java": "Java",
  ".kt": "Kotlin",
  ".rb": "Ruby",
  ".php": "PHP",
  ".cs": "C#",
  ".cpp": "C++",
  ".c": "C",
  ".h": "C/C++ header",
  ".swift": "Swift",
  ".sh": "Shell",
};

export async function scanRepository(rootPath: string): Promise<ScanResult> {
  const root = resolve(rootPath);
  if (!(await stat(root)).isDirectory())
    throw new Error("A raiz informada não é um diretório.");
  let ignoreLines: string[] = [];
  try {
    ignoreLines = (await readFile(join(root, ".gitignore"), "utf8")).split(
      /\r?\n/,
    );
  } catch {
    /* optional */
  }
  const paths = await walk(root, ignoreLines);
  const byBase = (name: string): string[] =>
    paths.filter((p) => basename(p) === name);
  const result: ScanResult = {
    root,
    stack: [],
    manifests: [],
    packageManagers: [],
    npmScripts: [],
    entryPoints: [],
    tests: [],
    quality: [],
    ci: [],
    agentDocs: [],
    sensitiveFiles: [],
    hooks: [],
    modules: [],
    git: [],
  };
  for (const p of paths.filter((path) => /(^|\/)\.env[^/]*$/.test(path)))
    result.sensitiveFiles.push(
      fact(".env* presente; conteúdo não lido", "path", p),
    );
  for (const path of paths) {
    const ext = extname(path).toLowerCase();
    if (codeExtensions[ext])
      result.stack.push(fact(codeExtensions[ext], "path", path));
  }
  for (const name of manifestNames)
    for (const path of byBase(name))
      result.manifests.push(fact(name, "path", path));
  const lockNames: Record<string, string> = {
    "package-lock.json": "npm",
    "npm-shrinkwrap.json": "npm",
    "pnpm-lock.yaml": "pnpm",
    "yarn.lock": "yarn",
    "bun.lock": "bun",
    "bun.lockb": "bun",
  };
  for (const [name, manager] of Object.entries(lockNames))
    for (const p of byBase(name))
      result.packageManagers.push(fact(manager, "path", p));
  for (const p of byBase("package.json")) {
    try {
      const packageText = await readFile(join(root, p), "utf8");
      const pkg = JSON.parse(packageText.replace(/^\uFEFF/, "")) as {
        scripts?: Record<string, unknown>;
        main?: unknown;
        bin?: unknown;
        exports?: unknown;
      };
      for (const [name, command] of Object.entries(pkg.scripts ?? {}))
        if (typeof command === "string")
          result.npmScripts.push(
            fact({ name, command: mask(command) }, "config", p),
          );
      for (const key of ["main", "bin", "exports"] as const)
        if (pkg[key] !== undefined)
          result.entryPoints.push(
            fact(`${key}: ${mask(JSON.stringify(pkg[key]))}`, "config", p),
          );
      if (typeof pkg.scripts?.start === "string")
        result.entryPoints.push(
          fact(`scripts.start: ${mask(pkg.scripts.start)}`, "config", p),
        );
    } catch {
      result.manifests.push(
        fact("package.json inválido ou ilegível", "path", p),
      );
    }
  }
  const testPaths = paths.filter((p) =>
    /(^|\/)(tests?|__tests__)(\/|$)|\.(test|spec)\.[^/]+$/i.test(p),
  );
  for (const p of testPaths) result.tests.push(fact(p, "path"));
  for (const p of paths.filter((p) =>
    /(^|\/)(vitest|jest)\.config\.[^/]+$/i.test(p),
  ))
    result.tests.push(fact(`Configuração de runner: ${p}`, "path"));
  for (const p of paths.filter((p) =>
    /(^|\/)(\.eslintrc|eslint\.config\.|\.prettierrc|prettier\.config\.|biome\.json|tsconfig\.json)/i.test(
      p,
    ),
  ))
    result.quality.push(fact(p, "path"));
  for (const p of paths.filter(
    (p) =>
      p.startsWith(".github/workflows/") &&
      (p.endsWith(".yml") || p.endsWith(".yaml")),
  )) {
    const content = await readFile(join(root, p), "utf8");
    const runs = content
      .split(/\r?\n/)
      .filter((line) => /^\s*run\s*:/i.test(line))
      .map((line) => mask(line.trim()));
    result.ci.push(
      fact(`${p}${runs.length ? ` — ${runs.join("; ")}` : ""}`, "path"),
    );
  }
  const docCandidates = [
    "AGENTS.md",
    "CLAUDE.md",
    ".cursor/rules",
    ".github/copilot-instructions.md",
    "README.md",
    "docs",
  ];
  for (const p of docCandidates) {
    const full = join(root, p);
    try {
      const info = await stat(full);
      if (info.isDirectory())
        result.agentDocs.push(
          fact(
            `${p}/ (${paths.filter((x) => x.startsWith(`${p}/`)).length} arquivos)`,
            "path",
          ),
        );
      else result.agentDocs.push(fact(`${p} (${info.size} bytes)`, "path"));
    } catch {
      result.agentDocs.push(fact(`${p}: não encontrado`, "path"));
    }
  }
  const hookPath = (await git(root, ["config", "--get", "core.hooksPath"]))[0];
  result.hooks.push(
    fact(`core.hooksPath: ${hookPath ?? "não encontrado"}`, "git"),
  );
  for (const p of paths.filter((x) => x.startsWith(".ai/hooks/")))
    result.hooks.push(fact(p, "path"));
  for (const top of ["src", "tests", "docs"]) {
    const dirs = new Set(
      paths.filter((p) => p.startsWith(`${top}/`)).map((p) => dirname(p)),
    );
    dirs.add(top);
    for (const dir of [...dirs].sort())
      result.modules.push(
        fact(
          `${dir}: ${paths.filter((p) => dirname(p) === dir).length} arquivos`,
          "path",
        ),
      );
  }
  const branch = await git(root, ["branch", "--show-current"]);
  const commits = await git(root, ["rev-list", "--count", "HEAD"]);
  const recent = await git(root, ["log", "-10", "--pretty=format:%h %s"]);
  result.git.push(
    fact(`Branch: ${branch[0] || "não encontrado"}`, "git"),
    fact(`Commits: ${commits[0] || "não encontrado"}`, "git"),
  );
  for (const line of recent) result.git.push(fact(line, "git"));
  return result;
}

export function renderReport(result: ScanResult): string {
  const sections: [string, Fact<unknown>[]][] = [
    ["1. Stack e linguagens", [...result.stack, ...result.manifests]],
    ["2. Gerenciadores de pacotes e lockfiles", result.packageManagers],
    ["3. Scripts npm", result.npmScripts],
    ["4. Pontos de entrada", result.entryPoints],
    ["5. Testes", result.tests],
    ["6. Qualidade e validação", [...result.quality, ...result.ci]],
    ["7. Documentação de agentes", result.agentDocs],
    ["Registro de arquivos .env*", result.sensitiveFiles],
    ["8. Hooks", result.hooks],
    ["9. Mapa de módulos", result.modules],
    ["10. Git", result.git],
  ];
  return `# Inventário factual do repositório\n\nRaiz: \`${result.root}\`\n\n${sections.map(([title, items]) => `## ${title}\n\n${items.length ? items.map((item) => `- ${mask(typeof item.value === "string" ? item.value : JSON.stringify(item.value))}${item.evidence ? ` — evidência: \`${item.evidence}\`` : ""} _(fonte: ${item.source})_`).join("\n") : "- não encontrado"}`).join("\n\n")}\n`;
}
