import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  redactSecrets,
  renderReport,
  scanRepository,
} from "../../src/core/scanner/scanner/scanner.js";

const temporary: string[] = [];
async function fixture(): Promise<string> {
  const path = await mkdtemp(join(tmpdir(), "repository-scanner-"));
  temporary.push(path);
  return path;
}
afterEach(async () => {
  await Promise.all(
    temporary
      .splice(0)
      .map((path) => rm(path, { recursive: true, force: true })),
  );
});

describe("scanRepository", () => {
  it("detecta frameworks por dependências declaradas e inventaria dependências por grupo", async () => {
    const root = await fixture();
    await writeFile(join(root, "package.json"), JSON.stringify({
      dependencies: { react: "^19.0.0", express: "~5.0.1" },
      devDependencies: { vite: "^6.0.0", vitest: "3.2.0" },
    }));
    const result = await scanRepository(root);
    expect(result.frameworks.map((item) => item.value)).toEqual(expect.arrayContaining(["React", "Express", "Vite", "Vitest"]));
    expect(result.dependencies.map((item) => item.value)).toEqual(expect.arrayContaining([
      { name: "react", version: "^19.0.0", group: "production", manifest: "package.json" },
      { name: "vite", version: "^6.0.0", group: "development", manifest: "package.json" },
    ]));
  });
  it("não interpreta propriedades herdadas como frameworks", async () => {
    const root = await fixture();
    await writeFile(join(root, "package.json"), '{"dependencies":{"__proto__":"1.0.0","constructor":"2.0.0","toString":"3.0.0"}}');
    const result = await scanRepository(root);
    expect(result.frameworks).toEqual([]);
    expect(result.dependencies.map((item) => item.value.name)).toEqual(["__proto__", "constructor", "toString"]);
  });
  it("não infere framework por nome da pasta e tolera manifest inválido e configuração incompleta", async () => {
    const root = await fixture();
    await mkdir(join(root, "react", "express"), { recursive: true });
    await writeFile(join(root, "react", "express", "app.ts"), "");
    await writeFile(join(root, "package.json"), "{ invalid");
    const result = await scanRepository(root);
    expect(result.frameworks).toEqual([]);
    expect(result.errors.some((item) => item.value.includes("package.json"))).toBe(true);
  });
  it("aplica limites a arquivos, profundidade e quantidade e reporta truncamento", async () => {
    const root = await fixture();
    await writeFile(join(root, "huge.ts"), "x".repeat(1024));
    await writeFile(join(root, "small-a.ts"), "ok");
    await writeFile(join(root, "small-b.js"), "ok");
    await writeFile(join(root, "small-c.py"), "ok");
    await mkdir(join(root, "a", "b"), { recursive: true });
    await writeFile(join(root, "a", "b", "deep.py"), "");
    await writeFile(join(root, "odd [name].js"), "");
    const result = await scanRepository(root, { maxFileBytes: 128, maxDepth: 1, maxFiles: 2 });
    expect(result.errors.length).toBeGreaterThan(0);
    expect(result.errors.filter((item) => item.value.includes("Limite de arquivos atingido"))).toHaveLength(1);
    expect(result.stack.some((item) => item.evidence === "a/b/deep.py")).toBe(false);
  });
  it("trata diretório vazio e estrutura com muitos arquivos", async () => {
    const empty = await fixture();
    expect((await scanRepository(empty)).stack).toEqual([]);
    const root = await fixture();
    await mkdir(join(root, "files"));
    await Promise.all(Array.from({ length: 80 }, (_, i) => writeFile(join(root, "files", `file-${i}.txt`), "ok")));
    expect((await scanRepository(root)).errors).toEqual([]);
  });
  it("reconhece lockfiles sem instalar pacotes", async () => {
    const root = await fixture();
    for (const name of ["pnpm-lock.yaml", "yarn.lock", "bun.lock"]) await writeFile(join(root, name), "");
    expect((await scanRepository(root)).packageManagers.map((item) => item.value)).toEqual(expect.arrayContaining(["pnpm", "yarn", "bun"]));
  });
  it("identifica package.json, lockfile e scripts", async () => {
    const root = await fixture();
    await writeFile(
      join(root, "package.json"),
      JSON.stringify({ scripts: { build: "tsc", start: "node app.js" } }),
    );
    await writeFile(join(root, "package-lock.json"), "{}");
    const result = await scanRepository(root);
    expect(result.packageManagers.map((item) => item.value)).toContain("npm");
    expect(result.npmScripts.map((item) => item.value.name)).toContain("build");
    expect(result.entryPoints.map((item) => item.value)).toContain(
      "scripts.start: node app.js",
    );
  });
  it("lida com repositório sem manifestos", async () => {
    const result = await scanRepository(await fixture());
    expect(result.manifests).toEqual([]);
    expect(result.packageManagers).toEqual([]);
  });
  it("conta arquivos de src recursivamente em monorepos", async () => {
    const root = await fixture();
    await mkdir(join(root, "Back-end", "src", "routes"), { recursive: true });
    await writeFile(join(root, "Back-end", "src", "app.ts"), "export {};\n");
    await writeFile(join(root, "Back-end", "src", "routes", "users.ts"), "export {};\n");
    const result = await scanRepository(root);
    expect(result.modules).toContainEqual({ value: "Back-end/src: 2 arquivos", source: "path" });
    expect(result.stack.map((item) => item.evidence)).toEqual(expect.arrayContaining(["Back-end/src/app.ts", "Back-end/src/routes/users.ts"]));
  });
  it("respeita padrões glob recursivos do gitignore e diretórios sempre excluídos", async () => {
    const root = await fixture();
    await writeFile(join(root, ".gitignore"), "generated/**\n");
    await mkdir(join(root, "generated", "nested"), { recursive: true });
    await mkdir(join(root, "node_modules", "pkg"), { recursive: true });
    await writeFile(join(root, "generated", "nested", "hidden.ts"), "");
    await writeFile(join(root, "node_modules", "pkg", "hidden.js"), "");
    const result = await scanRepository(root);
    expect(result.stack).toEqual([]);
  });
  it("não segue symlinks para fora da raiz analisada", async () => {
    const root = await fixture();
    const outside = await fixture();
    await writeFile(join(outside, "private.ts"), "");
    const { symlink } = await import("node:fs/promises");
    await symlink(outside, join(root, "linked"), "junction");
    const result = await scanRepository(root);
    expect(result.stack).toEqual([]);
  });
  it("registra .env sem ler nem expor conteúdo", async () => {
    const root = await fixture();
    await writeFile(join(root, ".env"), "API_KEY=sk-test-very-secret-value");
    const result = await scanRepository(root);
    expect(result.sensitiveFiles).toHaveLength(1);
    expect(JSON.stringify(result)).not.toContain("very-secret-value");
    expect(renderReport(result)).not.toContain("very-secret-value");
  });
  it("redacta formatos sensíveis sintéticos sem remover conteúdo não sensível", () => {
    const synthetic = [
      "Authorization: Bearer synthetic-bearer-value",
      "JWT eyJhbGciOiJub25lIn0.eyJzdWIiOiJzeW50aGV0aWMifQ.synthetic-signature",
      "-----BEGIN PRIVATE KEY-----\nsynthetic-private-key-material\n-----END PRIVATE KEY-----",
      "AWS_ACCESS_KEY_ID=AKIAIOSFODNN7EXAMPLE",
      "AWS_SECRET_ACCESS_KEY=synthetic-aws-secret",
      "Cookie: session_id=synthetic-cookie-value",
      "postgres://synthetic-user:synthetic-password@localhost/db",
      "npm_abcdefghijklmnopqrstuvwxyz0123456789",
      "GH_TOKEN=ghp_syntheticvalue123456789012345678",
      "API_KEY=synthetic-api-key",
      "ordinary evidence remains visible",
    ].join("\n");
    const redacted = redactSecrets(synthetic);
    expect(redacted).toContain("Authorization:");
    expect(redacted).toContain("postgres://");
    expect(redacted).toContain("ordinary evidence remains visible");
    expect(redacted).not.toContain("synthetic-bearer-value");
    expect(redacted).not.toContain("synthetic-private-key-material");
    expect(redacted).not.toContain("synthetic-aws-secret");
    expect(redacted).not.toContain("synthetic-cookie-value");
    expect(redacted).not.toContain("synthetic-password");
    expect(redacted).not.toContain("synthetic-api-key");
    expect(redactSecrets("tokenization is a normal word")).toBe("tokenization is a normal word");
    expect(redactSecrets("The token is documented here")).toBe("The token is documented here");
  });
  it("redacta credenciais coletadas de scripts npm e workflows", async () => {
    const root = await fixture();
    await writeFile(join(root, "package.json"), JSON.stringify({
      scripts: {
        deploy: "curl -H 'Authorization: Bearer synthetic-bearer-value' https://example.test",
        config: "node -e \"const password='synthetic-script-password'\"",
      },
    }));
    await mkdir(join(root, ".github", "workflows"), { recursive: true });
    await writeFile(join(root, ".github", "workflows", "ci.yml"), [
      "steps:",
      "  - run: curl -H 'Authorization: Bearer synthetic-workflow-bearer'",
      "  - run: echo API_KEY=synthetic-workflow-api-key",
    ].join("\n"));
    const result = await scanRepository(root);
    const serialized = JSON.stringify(result);
    expect(serialized).not.toContain("synthetic-bearer-value");
    expect(serialized).not.toContain("synthetic-script-password");
    expect(serialized).not.toContain("synthetic-workflow-bearer");
    expect(serialized).not.toContain("synthetic-workflow-api-key");
    expect(result.npmScripts.find((item) => item.value.name === "deploy")?.value.command).toContain("Bearer [REDACTED]");
    expect(result.ci.some((item) => item.value.includes("API_KEY=[REDACTED]"))).toBe(true);
  });
  it("registra AGENTS.md ausente e presente", async () => {
    const root = await fixture();
    expect(
      (await scanRepository(root)).agentDocs.find((item) =>
        item.value.startsWith("AGENTS.md"),
      )?.value,
    ).toContain("não encontrado");
    await writeFile(join(root, "AGENTS.md"), "Orientações do projeto.");
    expect(
      (await scanRepository(root)).agentDocs.find((item) =>
        item.value.startsWith("AGENTS.md"),
      )?.value,
    ).toContain("bytes");
  });
  it.skipIf(process.platform !== "win32")("registra ACL NTFS negada sem interromper a análise", async () => {
    const root = await fixture();
    const deniedFile = join(root, "package.json");
    const deniedCiFile = join(root, ".github", "workflows", "ci.yml");
    const deniedIgnoreFile = join(root, ".gitignore");
    await writeFile(deniedFile, JSON.stringify({ dependencies: { react: "19.0.0" } }));
    await writeFile(deniedIgnoreFile, "ignored/\n");
    await writeFile(join(root, "readable.ts"), "export const ok = true;");
    await mkdir(join(root, ".github", "workflows"), { recursive: true });
    await writeFile(deniedCiFile, "steps:\n  - run: npm test\n");
    const deniedFiles = [deniedFile, deniedCiFile, deniedIgnoreFile];
    const identity = execFileSync("whoami", ["/user", "/fo", "list"], { encoding: "utf8" });
    const sid = identity.match(/S-\d-\d+(?:-\d+)+/i)?.[0];
    if (!sid) throw new Error("Não foi possível determinar o SID do usuário atual.");
    try {
      for (const file of deniedFiles) execFileSync("icacls", [file, "/deny", `*${sid}:(R)`], { stdio: "pipe" });
      const readError = await readFile(deniedFile, "utf8").then(
        () => null,
        (error: NodeJS.ErrnoException) => error,
      );
      expect(readError).not.toBeNull();
      expect(["EACCES", "EPERM"]).toContain(readError?.code);
      const result = await scanRepository(root);
      expect(result.errors.some((item) => item.value.includes("package.json") && /ilegível|inacessível/i.test(item.value))).toBe(true);
      expect(result.errors.some((item) => item.value.includes(".github/workflows/ci.yml"))).toBe(true);
      expect(result.errors.some((item) => item.value.includes(".gitignore"))).toBe(true);
      expect(result.stack.some((item) => item.evidence === "readable.ts")).toBe(true);
      expect(result.manifests.some((item) => item.evidence === "package.json")).toBe(true);
    } finally {
      for (const file of deniedFiles) execFileSync("icacls", [file, "/remove:d", `*${sid}`], { stdio: "pipe" });
    }
    await expect(readFile(deniedFile, "utf8")).resolves.toContain("react");
  });
  it("respeita caminhos de relatório fora da raiz? scanner não grava arquivos", async () => {
    const root = await fixture();
    await mkdir(join(root, "src"));
    await writeFile(join(root, "src", "app.ts"), "export {};");
    await scanRepository(root);
    await expect(
      readFile(join(root, ".ai", "reports", "scan.md")),
    ).rejects.toThrow();
  });
});
