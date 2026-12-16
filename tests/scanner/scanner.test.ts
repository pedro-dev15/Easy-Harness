import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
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
  it("registra .env sem ler nem expor conteúdo", async () => {
    const root = await fixture();
    await writeFile(join(root, ".env"), "API_KEY=sk-test-very-secret-value");
    const result = await scanRepository(root);
    expect(result.sensitiveFiles).toHaveLength(1);
    expect(JSON.stringify(result)).not.toContain("very-secret-value");
    expect(renderReport(result)).not.toContain("very-secret-value");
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
