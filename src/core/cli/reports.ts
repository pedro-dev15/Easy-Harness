import { basename } from "node:path";
import type { Fact, ScanResult } from "../scanner/scanner/scanner.js";
import type { Finding } from "../analyzer/analyzer.js";

const severityOrder = ["critical", "high", "medium", "low", "info"];
const severityLabel: Record<string, string> = {
  critical: "Crítica", high: "Alta", medium: "Média", low: "Baixa", info: "Informativa",
};
const categoryLabel: Record<string, string> = {
  instructions: "Instruções", documentation: "Documentação", testing: "Testes",
  validation: "Validação", tooling: "Ferramentas", consistency: "Consistência", security: "Segurança",
};
const confidenceLabel: Record<string, string> = { high: "Alta", medium: "Média", low: "Baixa" };
const md = (value: unknown): string => String(value ?? "").replace(/([\\`*_{}\[\]<>|])/g, "\\$1").replace(/\r?\n/g, " ");
const inline = (value: unknown): string => `\`${String(value ?? "").replace(/`/g, "\\`")}\``;
const short = (value: unknown, limit = 240): string => {
  const text = String(value ?? "").replace(/\s+/g, " ").trim();
  return text.length > limit ? `${text.slice(0, limit - 1)}…` : text;
};
const unique = (items: string[]): string[] => [...new Set(items.filter(Boolean))];
const factValues = <T>(items: Fact<T>[] | undefined): T[] => (Array.isArray(items) ? items.map((item) => item?.value) : []);
const valueText = <T>(items: Fact<T>[] | undefined): string[] => unique(factValues(items).map((value) => String(value ?? "")));

function table(rows: [string, string][]): string {
  return ["| Indicador | Resultado |", "|---|---:|", ...rows.map(([key, value]) => `| ${md(key)} | ${md(value)} |`)].join("\n");
}
function countBy(findings: Finding[], key: "severity" | "category"): [string, string][] {
  const order = key === "severity" ? severityOrder : [...new Set(findings.map((f) => f.category))].sort();
  return order.map((value) => [key === "severity" ? severityLabel[value] ?? value : categoryLabel[value] ?? value,
    String(findings.filter((f) => f[key] === value).length)]);
}
function sorted(findings: Finding[]): Finding[] {
  return [...findings].sort((a, b) => (severityOrder.indexOf(a.severity) < 0 ? severityOrder.length : severityOrder.indexOf(a.severity)) - (severityOrder.indexOf(b.severity) < 0 ? severityOrder.length : severityOrder.indexOf(b.severity)) || a.category.localeCompare(b.category) || a.title.localeCompare(b.title) || a.id.localeCompare(b.id));
}
function renderFinding(f: Finding): string {
  const metadata = [`ID ${inline(f.id)}`, `Categoria: ${md(categoryLabel[f.category] ?? f.category)}`];
  if (f.confidence) metadata.push(`Confiança: ${md(confidenceLabel[f.confidence] ?? f.confidence)}`);
  const lines = [`### [${(severityLabel[f.severity] ?? f.severity).toUpperCase()}] ${md(f.title)}`,
    metadata.join(" · "), `**Problema:** ${md(short(f.description))}`];
  if (f.evidence?.length) {
    const evidence = f.evidence.slice(0, 3);
    const summaries = evidence.map((item) => {
      const location = item.path ? `${inline(item.path)} — ` : "";
      return `${location}${md(short(item.observed, 180))}${item.source ? ` _(fonte: ${md(item.source)})_` : ""}`;
    });
    lines.push(`**Evidência:** ${summaries.join("; ")}`);
    if (f.evidence.length > evidence.length) lines.push(`_+${f.evidence.length - evidence.length} evidência(s) adicional(is) em analysis.json._`);
  } else lines.push("**Evidência:** Não disponível nos dados recebidos.");
  if (f.recommendation) lines.push(`**Recomendação:** ${md(short(f.recommendation))}`);
  return lines.join("\n");
}
function findingsSection(findings: Finding[]): string {
  return findings.length ? sorted(findings).map(renderFinding).join("\n\n") : "Nenhum finding foi produzido com os dados disponíveis.";
}
function envGroups(scan: ScanResult): { templates: string[]; local: string[]; unknown: number } {
  const templates: string[] = [];
  const local: string[] = [];
  let unknown = 0;
  for (const item of scan.sensitiveFiles ?? []) {
    const path = item?.evidence;
    if (!path) { unknown++; continue; }
    (basename(path).toLowerCase() === ".env.example" ? templates : local).push(path);
  }
  return { templates: unique(templates), local: unique(local), unknown };
}
function listSummary(title: string, values: string[], limit = 5): string {
  if (!values.length) return `- **${title}:** Não identificado pelo Scanner.`;
  const shown = values.slice(0, limit).map(md).join(", ");
  const more = values.length > limit ? ` (+${values.length - limit})` : "";
  return `- **${title}:** ${shown}${more}.`;
}
function scanSummary(scan: ScanResult, includeGit: boolean): string {
  const docs = (scan.agentDocs ?? []).filter((item) => !/:\s*não encontrado$/i.test(String(item?.value ?? "")));
  const env = envGroups(scan);
  const rows = [
    listSummary("Linguagens", unique((scan.stack ?? []).map((item) => String(item?.value ?? "")))),
    listSummary("Frameworks", valueText(scan.frameworks)),
    listSummary("Gerenciadores de pacotes", valueText(scan.packageManagers)),
    `- **Manifestos identificados:** ${(scan.manifests ?? []).length}.`,
    `- **Evidências de teste:** ${(scan.tests ?? []).length}.`,
    `- **Documentação identificada:** ${docs.length} entrada(s) de documentação; conteúdo não é avaliado pelo Scanner.`,
    `- **Configuração de qualidade e CI:** ${(scan.quality ?? []).length + (scan.ci ?? []).length} evidência(s).`,
    `- **Arquivos .env.example:** ${env.templates.length}; **arquivos .env e variantes:** ${env.local.length}; **sem caminho para classificar:** ${env.unknown}. Nomes/caminhos apenas; conteúdo não lido.`,
  ];
  if (includeGit) {
    const git = valueText(scan.git);
    const branch = git.find((item) => item.startsWith("Branch:"))?.replace(/^Branch:\s*/, "");
    const commits = git.find((item) => item.startsWith("Commits:"))?.replace(/^Commits:\s*/, "");
    const branchSummary = branch && branch !== "não encontrado" ? `branch ${md(branch)}` : "branch não identificado";
    const commitSummary = commits && /^\d+$/.test(commits) ? `${commits} commits` : "quantidade de commits não identificada";
    rows.push(`- **Git:** ${branchSummary}; ${commitSummary}.`);
  }
  return rows.join("\n");
}
function scanLimitations(scan: ScanResult): string {
  const errors = scan.errors ?? [];
  const confirmedMissing = (scan.agentDocs ?? []).filter((item) => /:\s*não encontrado$/i.test(String(item?.value ?? "")));
  const lines = [
    errors.length ? `- **Não foi possível coletar/verificar:** ${errors.map((item) => short(item?.value, 180)).join("; ")}` : "- **Erros de coleta:** nenhum reportado pelo Scanner.",
    confirmedMissing.length ? `- **Ausência confirmada nos caminhos verificados:** ${confirmedMissing.map((item) => short(item.value, 100)).join(", ")}.` : "- **Ausência confirmada:** nenhuma registrada nos fatos recebidos.",
    "- **Não coletado:** o Scanner trabalha principalmente com caminhos e metadados; não lê conteúdo de arquivos de ambiente nem confirma funcionamento de comandos.",
    "- **Não identificado pelo Scanner:** uma lista vazia indica falta de evidência reconhecida, não prova que o recurso inexista.",
  ];
  return lines.join("\n");
}
function analysisLimitations(findings: Finding[]): string {
  const hasScanErrors = findings.some((item) => item.id === "consistency.scan-errors");
  return [
    hasScanErrors ? "- O Scanner reportou erros ou limites; consulte `analysis.json` para as evidências completas." : "- Nenhum erro de coleta foi informado nos findings recebidos.",
    "- Comandos declarados não foram executados pelo Analyzer; resultados de execução não foram verificados.",
    "- A ausência de um fato coletado não confirma a ausência do recurso no repositório.",
  ].join("\n");
}
function inventory(scan: ScanResult, includeGit: boolean): string {
  const env = envGroups(scan);
  const envPaths = [...env.templates.map((path) => `modelo ${inline(path)}`), ...env.local.map((path) => `configuração ${inline(path)}`)];
  const unknown = env.unknown ? `; ${env.unknown} sem caminho para classificar` : "";
  return `${scanSummary(scan, includeGit)}\n${envPaths.length ? `- **Caminhos de ambiente:** ${envPaths.join(", ")}${unknown}.` : unknown ? `- **Caminhos de ambiente:** ${unknown.slice(2)}.` : ""}\n- **Módulos:** ${(scan.modules ?? []).length} contagem(s) de diretório no inventário completo (scan.json).`;
}

export function renderScanMarkdown(scan: ScanResult): string {
  const repo = basename(scan.root) || scan.root;
  return `# Resultado da varredura\n\n**Repositório:** ${md(repo)}  \n**Status:** ${scan.errors?.length ? "Concluída com limitações" : "Concluída"}\n\n## Visão geral\n\n${scanSummary(scan, true)}\n\n## Arquivos de ambiente observados\n\n${(() => {
    const env = envGroups(scan);
    const lines = [
      env.templates.length ? `- **Modelos .env.example:** ${env.templates.map(inline).join(", ")}.` : "- **Modelos .env.example:** não identificados pelo Scanner.",
      env.local.length ? `- **Arquivos .env e variantes:** ${env.local.map(inline).join(", ")}; configuração local possível, conteúdo não lido.` : "- **Arquivos .env e variantes:** não identificados pelo Scanner.",
      env.unknown ? `- **Arquivos sem caminho classificável:** ${env.unknown}; tipo não inferido.` : "",
    ];
    return lines.join("\n");
  })()}\n\n## Limitações e observações\n\n${scanLimitations(scan)}\n\nDados completos e evidências permanecem em \`scan.json\`.\n`;
}

export function renderAnalysisMarkdown(findings: Finding[]): string {
  const ordered = sorted(findings);
  return `# Diagnósticos do Analyzer\n\n**Status:** Concluída  \n**Total de findings:** ${findings.length}\n\n## Findings por severidade\n\n${table(countBy(findings, "severity"))}\n\n## Diagnósticos\n\n${findingsSection(ordered)}\n\n## Limitações e observações\n\n${analysisLimitations(findings)}\n\nDados completos e metadados permanecem em \`analysis.json\`.\n`;
}

export function renderFullMarkdown(scan: ScanResult, findings: Finding[]): string {
  const ordered = sorted(findings);
  const primary = ordered.slice(0, 3);
  const repo = basename(scan.root) || scan.root;
  return `# Análise completa\n\n## Resumo da análise\n\n**Repositório:** ${md(repo)}  \n**Status da execução:** ${scan.errors?.length ? "Concluída com limitações" : "Concluída"}  \n**Total de findings:** ${findings.length}\n\n### Findings por severidade\n\n${table(countBy(findings, "severity"))}\n\n### Pontos que merecem atenção\n\n${primary.length ? primary.map((f) => `- **[${(severityLabel[f.severity] ?? f.severity).toUpperCase()}] ${md(f.title)}** — ${md(short(f.description, 200))}`).join("\n") : "Nenhum finding foi produzido com os dados disponíveis."}\n\n## Diagnósticos\n\n${findingsSection(ordered)}\n\n## Inventário resumido\n\n${inventory(scan, true)}\n\n## Limitações e observações\n\n${scanLimitations(scan)}\n- Os findings usam somente os dados fornecidos ao Analyzer; a ausência de evidência não confirma ausência de funcionalidade.\n\nDados completos: \`scan.json\` e \`analysis.json\`.\n`;
}
