import type { ScanResult } from "../scanner/scanner/scanner.js";
import type { Finding } from "../analyzer/analyzer.js";

export function renderScanMarkdown(scan: ScanResult): string {
  const rows: [string, unknown[]][] = [
    ["Manifestos", scan.manifests], ["Frameworks", scan.frameworks],
    ["Dependências", scan.dependencies], ["Testes", scan.tests],
    ["Fatos Git", scan.git], ["Erros e limites", scan.errors],
  ];
  return `# Repository Scan\n\nRaiz: \`${scan.root}\`\n\n${rows.map(([title, items]) => `## ${title}\n\n${items.length ? items.map(item => `- ${JSON.stringify(item)}`).join("\n") : "- Nenhum dado informado"}`).join("\n\n")}\n`;
}

export function renderAnalysisMarkdown(findings: Finding[]): string {
  const categories = [...new Set(findings.map(f => f.category))];
  const severities = [...new Set(findings.map(f => f.severity))];
  const counts = (key: "category" | "severity" | "confidence") => [...new Set(findings.map(f => f[key]))].map(value => `- ${value}: ${findings.filter(f => f[key] === value).length}`).join("\n") || "- Nenhum finding";
  return `# Harness Analysis\n\nTotal de findings: ${findings.length}\n\n## Por categoria\n\n${counts("category")}\n\n## Por severidade\n\n${counts("severity")}\n\n## Por confiança\n\n${counts("confidence")}\n\n${categories.map(category => `## ${category}\n\n${findings.filter(f => f.category === category).map(f => `### ${f.title}\n\n- ID: \`${f.id}\`\n- Severidade: ${f.severity}\n- Confiança: ${f.confidence}\n- Descrição: ${f.description}\n- Impacto: ${f.impact}\n- Recomendação: ${f.recommendation}\n- Fontes: ${f.source.join(", ")}\n- Evidências:\n${f.evidence.map(e => `  - ${e.path ? `\`${e.path}\`: ` : ""}${e.observed} Interpretação: ${e.interpretation} (fonte: ${e.source})`).join("\n")}`).join("\n\n")}`).join("\n\n")}\n\n## Limitações\n\nAs conclusões refletem apenas os fatos disponíveis do Scanner; comandos não foram executados.\n`;
}

export function renderFullMarkdown(scan: ScanResult, findings: Finding[]): string {
  return `# Easy Harness — análise consolidada\n\n${renderScanMarkdown(scan)}\n---\n\n${renderAnalysisMarkdown(findings)}`;
}
