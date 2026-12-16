import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { runCli } from "../../src/core/cli/cli.js";

const temporary: string[] = [];
async function fixture(): Promise<string> {
  const path = await mkdtemp(join(tmpdir(), "easy-harness-cli-"));
  temporary.push(path);
  return path;
}
afterEach(async () => {
  vi.restoreAllMocks();
  await Promise.all(temporary.splice(0).map((path) => rm(path, { recursive: true, force: true })));
});

describe("CLI report modes", () => {
  it("supports Scanner-only, Analyzer-only, and integrated execution", async () => {
    const root = await fixture();
    const isolatedAnalyzerCwd = await fixture();
    await writeFile(join(root, "package.json"), JSON.stringify({ scripts: { test: "vitest run", build: "tsc" } }));
    await writeFile(join(root, "src.ts"), "export {};\n");
    const originalArgv = process.argv;
    const originalCwd = process.cwd();
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    try {
      process.argv = ["node", "scan", root];
      await runCli("scan");
      const reports = join(root, ".ai", "reports");
      const scanJson = await readFile(join(reports, "scan.json"), "utf8");
      expect(JSON.parse(scanJson).stack).toEqual(expect.arrayContaining([expect.objectContaining({ value: "TypeScript" })]));
      expect(await readFile(join(reports, "scan.md"), "utf8")).toContain("Resultado da varredura");
      await expect(readFile(join(reports, "analysis.json"), "utf8")).rejects.toThrow();

      await process.chdir(isolatedAnalyzerCwd);
      process.argv = ["node", "analyze", "--input", join(reports, "scan.json")];
      await runCli("analyze");
      const isolatedReports = join(isolatedAnalyzerCwd, ".ai", "reports");
      expect(JSON.parse(await readFile(join(isolatedReports, "analysis.json"), "utf8")).length).toBeGreaterThan(0);
      expect(await readFile(join(isolatedReports, "analysis.md"), "utf8")).toContain("Diagnósticos do Analyzer");
      await expect(readFile(join(isolatedReports, "scan.json"), "utf8")).rejects.toThrow();

      process.argv = ["node", "analyze", root];
      await runCli("analyze");
      for (const name of ["scan.json", "scan.md", "analysis.json", "analysis.md", "full-analysis.md"])
        await expect(readFile(join(reports, name), "utf8")).resolves.toBeTruthy();
      const completeScan = JSON.parse(await readFile(join(reports, "scan.json"), "utf8"));
      const completeFindings = JSON.parse(await readFile(join(reports, "analysis.json"), "utf8"));
      expect(completeScan.npmScripts[0].value.command).toBe("vitest run");
      const commandFinding = completeFindings.find((finding: { id: string }) => finding.id === "testing.command-found");
      expect(commandFinding).toEqual(expect.objectContaining({
        description: expect.any(String), impact: expect.any(String), confidence: expect.any(String),
        recommendation: expect.any(String), source: expect.any(Array), evidence: expect.any(Array),
      }));
      expect(commandFinding.evidence[0]).toEqual(expect.objectContaining({ path: "package.json", observed: expect.stringContaining("vitest run") }));
      expect(log).toHaveBeenCalled();
    } finally {
      process.argv = originalArgv;
      await process.chdir(originalCwd);
    }
  });
});
