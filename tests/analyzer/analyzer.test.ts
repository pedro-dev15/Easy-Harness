import { describe, expect, it } from "vitest";
import { scanRepository } from "../../src/core/scanner/scanner/scanner.js";
import { analyzeHarness } from "../../src/core/analyzer/analyzer.js";
import type { ScanResult } from "../../src/core/scanner/scanner/scanner.js";

const emptyScan = (): ScanResult => ({ root: "/repo", stack: [], manifests: [], packageManagers: [], npmScripts: [], entryPoints: [], tests: [], quality: [], ci: [], agentDocs: [], sensitiveFiles: [], hooks: [], modules: [], git: [], frameworks: [], dependencies: [], errors: [] });
describe("analyzeHarness", () => {
  it("reports documented gaps with traceable evidence and stable finding contracts", () => {
    const facts = emptyScan();
    facts.agentDocs = [{ value: "README.md: não encontrado", source: "path" }, { value: "AGENTS.md (80 bytes)", source: "path" }];
    facts.tests = [{ value: "tests/unit/a.test.ts", source: "path" }];
    facts.npmScripts = [{ value: { name: "test", command: "vitest run" }, source: "config", evidence: "package.json" }];
    facts.frameworks = [{ value: "Vitest", source: "config", evidence: "package.json: devDependencies.vitest" }];
    const findings = analyzeHarness(facts);
    expect(findings.length).toBeGreaterThan(0);
    expect(findings.every(f => f.id && f.title && f.description && f.impact && f.recommendation && f.evidence.length && f.source.length)).toBe(true);
    expect(new Set(findings.map(f => f.id)).size).toBe(findings.length);
    expect(findings.some(f => f.category === "documentation" && f.evidence.some(e => e.path === "README.md"))).toBe(true);
    expect(findings.some(f => f.category === "testing" && f.evidence.some(e => e.observed.includes("tests/unit/a.test.ts")))).toBe(true);
    expect(facts.agentDocs[0].value).toContain("não encontrado");
  });
  it("handles empty and partially missing facts without turning uncertainty into confirmed absence", () => {
    expect(analyzeHarness(emptyScan()).every(f => f.evidence.length > 0)).toBe(true);
    const partial = { ...emptyScan(), npmScripts: null, agentDocs: undefined } as unknown as ScanResult;
    expect(() => analyzeHarness(partial)).not.toThrow();
    expect(analyzeHarness(partial).every(f => f.confidence === "low" || f.evidence.length > 0)).toBe(true);
  });
  it("keeps categories independent and does not infer instruction conflicts from filenames", () => {
    const facts = emptyScan();
    facts.agentDocs = [{ value: "AGENTS.md (30 bytes)", source: "path" }, { value: "CLAUDE.md (40 bytes)", source: "path" }];
    const findings = analyzeHarness(facts);
    expect(findings.every(f => f.category === "instructions" || f.category === "documentation" || f.category === "testing" || f.category === "validation" || f.category === "tooling" || f.category === "consistency" || f.category === "security")).toBe(true);
    expect(findings.some(f => /conflict|contradit/i.test(f.title))).toBe(false);
  });
  it("integrates with real scanner facts without modifying the repository", async () => {
    const before = await scanRepository(process.cwd());
    const json = JSON.stringify(before);
    const findings = analyzeHarness(before);
    expect(findings.every(f => f.evidence.length > 0)).toBe(true);
    expect(JSON.stringify(before)).toBe(json);
  });
});
