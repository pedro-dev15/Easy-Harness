import { mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { runCli } from "../../src/core/cli/cli.js";

const temp: string[] = [];
async function fixture(): Promise<string> {
  const path = await mkdtemp(join(tmpdir(), "easy harness pipeline "));
  temp.push(path);
  return path;
}
afterEach(async () => {
  vi.restoreAllMocks();
  await Promise.all(temp.splice(0).map(path => rm(path, { recursive: true, force: true })));
});

describe("integrated pipeline", () => {
  it("runs scanner, analyzer and planner in order once, writes all reports and leaves source files unchanged", async () => {
    const root = await fixture();
    const manifest = JSON.stringify({ scripts: { test: "vitest run" } });
    await writeFile(join(root, "package.json"), manifest);
    await writeFile(join(root, "sample.test.ts"), "test('example', () => {});\n");
    const sourceBefore = await readdir(root);
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    const argv = process.argv;
    try {
      process.argv = ["node", "harness", root];
      await runCli("harness");
    } finally { process.argv = argv; }
    const messages = log.mock.calls.map(call => String(call[0]));
    expect(messages.filter(message => message.includes("Repository Scanner"))).toHaveLength(1);
    expect(messages.findIndex(message => message.includes("Repository Scanner"))).toBeLessThan(messages.findIndex(message => message.includes("Harness Analyzer")));
    expect(messages.findIndex(message => message.includes("Harness Analyzer"))).toBeLessThan(messages.findIndex(message => message.includes("Improvement Planner")));
    const reports = join(root, ".ai", "reports");
    for (const name of ["scan.json", "scan.md", "analysis.json", "analysis.md", "improvement-plan.json", "improvement-plan.md", "full-analysis.md"])
      expect(await readFile(join(reports, name), "utf8")).toBeTruthy();
    const scan = JSON.parse(await readFile(join(reports, "scan.json"), "utf8"));
    const findings = JSON.parse(await readFile(join(reports, "analysis.json"), "utf8"));
    const plan = JSON.parse(await readFile(join(reports, "improvement-plan.json"), "utf8"));
    expect(scan.root).toBe(root);
    expect(findings.some((item: { id: string }) => item.id === "testing.tests-found")).toBe(true);
    expect(plan.proposals.some((item: { relatedFindingIds: string[] }) => item.relatedFindingIds.includes("testing.tests-found"))).toBe(true);
    expect(plan.proposals.every((item: { actionType: string; execution_readiness: string; execution_readiness_rationale: string; affectedFiles: { files: { status: string }[] } }) => item.actionType && item.execution_readiness && item.execution_readiness_rationale && item.affectedFiles.files.every(file => ["found", "not_found", "not_checked", "proposed"].includes(file.status)))).toBe(true);
    expect(await readFile(join(root, "package.json"), "utf8")).toBe(manifest);
    expect(await readdir(root)).toEqual(expect.arrayContaining([...sourceBefore, ".ai"]));
    const full = await readFile(join(reports, "full-analysis.md"), "utf8");
    expect(full).toContain("Resumo da varredura");
    expect(full).toContain("Diagnósticos do Analyzer");
    expect(full).toContain("Propostas do Improvement Planner");
    expect(full).toContain("execution_readiness");
  });
  it("stops before writing final reports when the required Scanner step fails", async () => {
    const root = join(await fixture(), "missing repository");
    const argv = process.argv;
    try {
      process.argv = ["node", "harness", root];
      await expect(runCli("harness")).rejects.toThrow(/Repository Scanner/);
    } finally { process.argv = argv; }
    await expect(readFile(join(root, ".ai", "reports", "full-analysis.md"), "utf8")).rejects.toThrow();
  });
  it("rejects extra arguments", async () => {
    const argv = process.argv;
    try {
      process.argv = ["node", "harness", "one", "two"];
      await expect(runCli("harness")).rejects.toThrow(/Uso:/);
    } finally { process.argv = argv; }
  });
});
