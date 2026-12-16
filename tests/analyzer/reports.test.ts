import { describe, expect, it } from "vitest";
import { renderAnalysisMarkdown, renderFullMarkdown, renderScanMarkdown } from "../../src/core/cli/reports.js";
import { analyzeHarness, type Finding } from "../../src/core/analyzer/analyzer.js";
import type { ScanResult } from "../../src/core/scanner/scanner/scanner.js";

const scan = (): ScanResult => ({
  root: "C:\\work folder\\app", stack: [], manifests: [], packageManagers: [], npmScripts: [],
  entryPoints: [], tests: [], quality: [], ci: [], agentDocs: [], sensitiveFiles: [], hooks: [],
  modules: [], git: [], frameworks: [], dependencies: [], errors: [],
});
const finding = (overrides: Partial<Finding> = {}): Finding => ({
  id: "testing.example", category: "testing", severity: "medium", title: "Test command detected",
  description: "A script was declared.", impact: "Execution was not verified.", confidence: "high",
  recommendation: "Review the validation workflow.", source: ["scanner.npmScripts"],
  evidence: [{ source: "config", path: "Back-end/package.json", observed: "test: vitest run", interpretation: "Declared in a manifest." }],
  ...overrides,
});

describe("Markdown report rendering", () => {
  it("uses dynamic severity counts and keeps every finding in priority order", () => {
    const findings = [
      finding({ id: "testing.one", severity: "medium" }),
      finding({ id: "security.one", category: "security", severity: "critical", title: "Sensitive file" }),
      finding({ id: "validation.one", category: "validation", severity: "low", title: "Build script" }),
      finding({ id: "validation.two", category: "validation", severity: "low", title: "Lint script" }),
    ];
    const report = renderFullMarkdown(scan(), findings);
    expect(report).toContain("| Crítica | 1 |");
    expect(report).toContain("| Média | 1 |");
    expect(report).toContain("| Baixa | 2 |");
    expect(report.indexOf("[CRÍTICA]")).toBeLessThan(report.indexOf("[MÉDIA]"));
    for (const item of findings) expect(report).toContain(item.title);
    expect(report.match(/## Diagnósticos/g)).toHaveLength(1);
  });

  it("keeps complete scan and finding data serializable while Markdown stays concise", () => {
    const input = scan();
    input.manifests = [{ value: "package.json", source: "path", evidence: "Back-end/package.json" }];
    input.dependencies = Array.from({ length: 40 }, (_, index) => ({
      value: { name: `package-${index}`, version: "^1.0.0", group: "production", manifest: "Back-end/package.json" }, source: "config" as const,
    }));
    input.git = [{ value: "Branch: main", source: "git" }, { value: "Commits: 25", source: "git" }, ...Array.from({ length: 10 }, (_, i) => ({ value: `commit-${i}`, source: "git" as const }))];
    const completeFinding = finding({ evidence: Array.from({ length: 8 }, (_, index) => ({ source: "config", path: `src/file-${index}.ts`, observed: `observation-${index}`, interpretation: "Observed." })) });
    const scanJson = JSON.stringify(input);
    const analysisJson = JSON.stringify([completeFinding]);
    const report = renderFullMarkdown(input, [completeFinding]);
    expect(JSON.stringify(input)).toBe(scanJson);
    expect(JSON.stringify([completeFinding])).toBe(analysisJson);
    expect(report).toContain("+5 evidência(s) adicional(is) em analysis.json");
    expect(report).not.toContain("package-39");
    expect(report).not.toContain("commit-9");
    expect(report).toContain("25 commits");
    expect(report.length).toBeLessThan(5000);
  });

  it("handles no findings and absent optional fields", () => {
    const empty = renderFullMarkdown(scan(), []);
    expect(empty).toContain("Total de findings:** 0");
    expect(empty).toContain("Nenhum finding foi produzido");
    const sparse = { ...finding(), confidence: undefined, evidence: [], source: [], description: "", recommendation: "" } as unknown as Finding;
    expect(renderAnalysisMarkdown([sparse])).not.toContain("undefined");
    const partialScan = { root: "/repo", sensitiveFiles: [{ value: "environment file", source: "path" }] } as unknown as ScanResult;
    expect(() => renderFullMarkdown(partialScan, [])).not.toThrow();
    expect(renderAnalysisMarkdown([sparse])).toContain("Evidência:** Não disponível");
  });

  it("distinguishes .env.example templates from environment files without reading values", () => {
    const input = scan();
    input.sensitiveFiles = [
      { value: ".env* presente; conteúdo não lido", source: "path", evidence: "Back-end/.env" },
      { value: ".env* presente; conteúdo não lido", source: "path", evidence: "Back-end/.env.example" },
      { value: ".env* presente; conteúdo não lido", source: "path", evidence: "Back-end/.env.local" },
      { value: "environment file", source: "path" },
    ];
    const report = renderScanMarkdown(input);
    expect(report).toContain("Modelos .env.example:** `Back-end/.env.example`");
    expect(report).toContain("Arquivos .env e variantes:** `Back-end/.env`, `Back-end/.env.local`");
    expect(report).toContain("**sem caminho para classificar:** 1");
    expect(report).toContain("conteúdo não lido");
    expect(report).not.toContain("API_KEY");
  });

  it("summarizes scan, analysis, and full reports for their distinct purposes", () => {
    const input = scan();
    input.stack = [{ value: "TypeScript", source: "path", evidence: "Back-end/src/app.ts" }];
    input.frameworks = [{ value: "Express", source: "config" }];
    input.packageManagers = [{ value: "npm", source: "path", evidence: "Back-end/package-lock.json" }];
    input.errors = [{ value: "Permission denied for config", source: "path" }];
    const scanReport = renderScanMarkdown(input);
    const analysisReport = renderAnalysisMarkdown([finding()]);
    const fullReport = renderFullMarkdown(input, [finding()]);
    expect(scanReport).toContain("Resultado da varredura");
    expect(scanReport).toContain("TypeScript");
    expect(analysisReport).toContain("Diagnósticos do Analyzer");
    expect(analysisReport).not.toContain("Inventário resumido");
    expect(fullReport.indexOf("## Resumo da análise")).toBeLessThan(fullReport.indexOf("## Diagnósticos"));
    expect(fullReport.indexOf("## Diagnósticos")).toBeLessThan(fullReport.indexOf("## Inventário resumido"));
    expect(fullReport).toContain("Permission denied for config");
    expect(fullReport).toContain("Não foi possível coletar/verificar");
    expect(fullReport).toContain("Não identificado pelo Scanner");
  });

  it("keeps testing command discovery separate from test file evidence without duplicating the same script", () => {
    const input = scan();
    input.tests = [{ value: "Back-end/test/app.test.ts", source: "path" }];
    input.npmScripts = [
      { value: { name: "test", command: "vitest run" }, source: "config", evidence: "Back-end/package.json" },
      { value: { name: "build", command: "tsc" }, source: "config", evidence: "Back-end/package.json" },
    ];
    const findings = analyzeHarness(input);
    expect(findings.some((item) => item.id === "testing.tests-found")).toBe(true);
    expect(findings.some((item) => item.id === "testing.command-found")).toBe(true);
    expect(findings.some((item) => item.id === "validation.test-script")).toBe(false);
    expect(findings.some((item) => item.id === "validation.build-script")).toBe(true);
  });

  it("escapes paths and Markdown metacharacters while preserving evidence traceability", () => {
    const report = renderAnalysisMarkdown([finding({ evidence: [{ source: "path", path: "C:\\src\\Meu projeto\\[app].ts", observed: "file | found", interpretation: "Path detected." }] })]);
    expect(report).toContain("C:\\src\\Meu projeto\\[app].ts");
    expect(report).toContain("file \\| found");
  });
});
