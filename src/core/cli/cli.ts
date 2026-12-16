import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { analyzeHarness, type Finding } from "../analyzer/analyzer.js";
import { scanRepository, type ScanResult } from "../scanner/scanner/scanner.js";
import { renderAnalysisMarkdown, renderFullMarkdown, renderScanMarkdown } from "./reports.js";
import { planImprovements, type ImprovementPlan } from "../planner/planner.js";
import { renderImprovementPlanMarkdown, renderIntegratedMarkdown } from "../planner/reports.js";

const arrayFields = ["stack", "manifests", "packageManagers", "npmScripts", "entryPoints", "tests", "quality", "ci", "agentDocs", "sensitiveFiles", "hooks", "modules", "git", "frameworks", "dependencies", "errors"] as const;
export function validateScanResult(value: unknown): ScanResult {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("JSON incompatível: a raiz deve ser um objeto ScanResult.");
  const record = value as Record<string, unknown>;
  if (typeof record.root !== "string" || !record.root.trim()) throw new Error("JSON incompatível: campo 'root' ausente ou inválido.");
  for (const field of arrayFields) if (!Array.isArray(record[field])) throw new Error(`JSON incompatível: campo '${field}' deve ser um array.`);
  for (const [index, fact] of (record.npmScripts as unknown[]).entries()) {
    const item = fact as { value?: unknown };
    const script = item && typeof item === "object" ? item.value as Record<string, unknown> : null;
    if (!script || typeof script.name !== "string" || typeof script.command !== "string") throw new Error(`JSON incompatível: npmScripts[${index}] não corresponde ao contrato Fact<{name, command}>.`);
  }
  for (const field of arrayFields.filter(field => field !== "npmScripts")) {
    for (const [index, fact] of (record[field] as unknown[]).entries()) {
      if (!fact || typeof fact !== "object" || !("value" in fact) || !("source" in fact)) throw new Error(`JSON incompatível: ${field}[${index}] não corresponde ao contrato Fact.`);
    }
  }
  return value as ScanResult;
}
function outputDirectory(root: string): string { return join(root, ".ai", "reports"); }
async function writeReports(directory: string, scan?: ScanResult, findings?: Finding[]): Promise<void> {
  await mkdir(directory, { recursive: true });
  const outputs = scan && findings
    ? [["scan.json", JSON.stringify(scan, null, 2)], ["scan.md", renderScanMarkdown(scan)], ["analysis.json", JSON.stringify(findings, null, 2)], ["analysis.md", renderAnalysisMarkdown(findings)], ["full-analysis.md", renderFullMarkdown(scan, findings)]]
    : scan ? [["scan.json", JSON.stringify(scan, null, 2)], ["scan.md", renderScanMarkdown(scan)]]
      : [["analysis.json", JSON.stringify(findings, null, 2)], ["analysis.md", renderAnalysisMarkdown(findings ?? [])]];
  for (const [name] of outputs) console.log(`Saída ${join(directory, name)}${await exists(join(directory, name)) ? " (será sobrescrita)" : ""}`);
  for (const [name, content] of outputs) await writeFile(join(directory, name), content, "utf8");
}
async function exists(path: string): Promise<boolean> { try { await readFile(path); return true; } catch { return false; } }
function usage(): never { throw new Error("Uso: npm run scan -- [caminho]\n     npm run analyze -- [caminho]\n     npm run analyze -- --input <scan.json>\n     npm run harness -- [caminho]"); }

export async function runCli(command: "scan" | "analyze" | "harness"): Promise<void> {
  const args = process.argv.slice(2);
  const inputIndex = args.indexOf("--input");
  if (args.includes("--help") || args.includes("-h")) { console.log("Easy Harness\n\nscan [caminho] — somente Scanner\nanalyze [caminho] — Scanner + Analyzer\nanalyze --input <scan.json> — somente Analyzer\nharness [caminho] — Scanner + Analyzer + Improvement Planner\nSaídas fixas em .ai/reports; arquivos existentes serão avisados e sobrescritos."); return; }
  if (inputIndex >= 0) {
    if (command !== "analyze") usage();
    if (inputIndex !== 0 || !args[1] || args.length !== 2) usage();
    const input = resolve(args[1]);
    let parsed: unknown;
    try { parsed = JSON.parse(await readFile(input, "utf8")); }
    catch (error) { throw new Error(`Falha ao ler ou interpretar JSON em '${input}': ${error instanceof Error ? error.message : String(error)}`); }
    const scan = validateScanResult(parsed);
    console.log("[1/2] Executando somente Harness Analyzer...");
    const findings = analyzeHarness(scan);
    console.log(`Analyzer concluído: ${findings.length} findings.`);
    const directory = outputDirectory(process.cwd());
    console.log("[2/2] Gerando relatórios (saídas existentes serão sobrescritas)...");
    await writeReports(directory, undefined, findings);
    return;
  }
  if (args.length > 1) usage();
  const scanOnly = command === "scan";
  const root = resolve(args[0] ?? process.cwd());
  console.log(`Easy Harness\n${command === "harness" ? "[1/4]" : "[1/2]"} Executando Repository Scanner...`);
  let scan: ScanResult;
  try { scan = await scanRepository(root); }
  catch (error) { throw new Error(`Falha na etapa Repository Scanner: ${error instanceof Error ? error.message : String(error)}`); }
  console.log("Scanner concluído.");
  const directory = outputDirectory(root);
  if (scanOnly) {
    console.log("[2/2] Gerando relatórios do Scanner (saídas existentes serão sobrescritas)...");
    await writeReports(directory, scan);
  } else if (command === "harness") {
    console.log("[2/4] Validando e executando Harness Analyzer...");
    let validScan: ScanResult;
    let findings: Finding[];
    try {
      validScan = validateScanResult(scan);
      findings = analyzeHarness(validScan);
    } catch (error) { throw new Error(`Falha na etapa Harness Analyzer: ${error instanceof Error ? error.message : String(error)}`); }
    console.log(`[3/4] Executando Improvement Planner sobre ${findings.length} findings...`);
    let plan: ImprovementPlan;
    try { plan = planImprovements(findings); }
    catch (error) { throw new Error(`Falha na etapa Improvement Planner: ${error instanceof Error ? error.message : String(error)}`); }
    const scanMarkdown = renderScanMarkdown(validScan);
    const analysisMarkdown = renderAnalysisMarkdown(findings);
    const planMarkdown = renderImprovementPlanMarkdown(plan);
    const fullMarkdown = renderIntegratedMarkdown(scanMarkdown, analysisMarkdown, planMarkdown);
    const outputs: [string, string][] = [
      ["scan.json", JSON.stringify(validScan, null, 2)], ["scan.md", scanMarkdown],
      ["analysis.json", JSON.stringify(findings, null, 2)], ["analysis.md", analysisMarkdown],
      ["improvement-plan.json", JSON.stringify(plan, null, 2)], ["improvement-plan.md", planMarkdown],
      ["full-analysis.md", fullMarkdown],
    ];
    console.log("[4/4] Gravando relatórios integrados...");
    try {
      await mkdir(directory, { recursive: true });
      for (const [name] of outputs) console.log(`Saída ${join(directory, name)}${await exists(join(directory, name)) ? " (será sobrescrita)" : ""}`);
      for (const [name, content] of outputs) await writeFile(join(directory, name), content, "utf8");
    } catch (error) { throw new Error(`Falha na etapa de gravação dos relatórios: ${error instanceof Error ? error.message : String(error)}`); }
    console.log(`Planejamento concluído: ${plan.proposals.length} propostas, ${plan.noAction.length} findings sem ação.`);
  } else {
    console.log("[2/3] Executando Harness Analyzer...");
    const findings = analyzeHarness(scan);
    console.log(`Analyzer concluído: ${findings.length} findings.\n[3/3] Gerando relatórios consolidados (saídas existentes serão sobrescritas)...`);
    await writeReports(directory, scan, findings);
  }
  console.log(`Relatórios gerados em ${directory}`);
}
