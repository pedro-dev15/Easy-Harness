import type { AffectedFile, ExecutionReadiness, ImprovementPlan, ImprovementPriority, ImprovementProposal, ProposalActionType } from "./planner.js";

const priorityLabels: Record<ImprovementPriority, string> = { critical: "Crítica", high: "Alta", medium: "Média", low: "Baixa" };
const actionLabels: Record<ProposalActionType, string> = { investigation: "Investigação", improvement: "Melhoria", modification: "Modificação" };
const readinessLabels: Record<ExecutionReadiness, string> = { ready: "Pronta para preparar", needs_review: "Requer revisão", blocked: "Bloqueada" };
const fileLabels: Record<AffectedFile["status"], string> = { found: "encontrado", not_found: "não encontrado no caminho verificado", not_checked: "não verificado", proposed: "proposto" };
const esc = (value: unknown): string => String(value ?? "").replace(/[\\`*_{}\[\]<>|]/g, "\\$&").replace(/\r?\n/g, " ");
const short = (value: string, limit = 220): string => value.length > limit ? `${value.slice(0, limit - 1)}…` : value;

function renderFile(file: AffectedFile): string {
  const path = file.path ? `\`${esc(file.path)}\`` : "caminho não informado pelas evidências";
  const refs = file.evidence.map(e => `${e.source}${e.path ? ` (${e.path})` : ""}`).join(", ");
  return `- ${path}: **\`${file.status}\` — ${fileLabels[file.status]}**. ${esc(file.reason)}${refs ? ` Evidência: ${esc(refs)}.` : ""}`;
}
function renderProposal(p: ImprovementProposal): string {
  const files = p.affectedFiles.files.length ? p.affectedFiles.files.map(renderFile).join("\n") : "- Nenhum caminho de arquivo foi incluído nas evidências; estado: **não verificado**. Não há caminho existente ou ausente confirmado.";
  return [
    `### [${priorityLabels[p.priority]} · ${actionLabels[p.actionType]}] ${esc(p.title)} (${p.id})`,
    `**Problema:** ${esc(short(p.problem)) || "O finding não forneceu descrição."}`,
    `**Ação:** ${p.actionPlan.map(s => esc(short(s, 180))).join(" ") || "Investigar o finding antes de escolher uma ação."}`,
    `**Abordagem:** ${esc(short(p.implementationApproach))}`,
    `**Justificativa:** ${esc(short(p.rationale)) || "A justificativa depende de revisão adicional."}`,
    `**Findings relacionados:** ${p.relatedFindingIds.map(id => `\`${esc(id)}\``).join(", ")}`,
    `**Arquivos envolvidos:**\n${files}`,
    `**Benefício esperado:** ${p.expectedBenefits.map(x => esc(short(x, 180))).join("; ") || "Não especificado."}`,
    `**Risco:** ${p.risks.map(x => esc(short(x, 180))).join("; ") || "Não identificado nas evidências recebidas."}`,
    `**Validação:** ${p.validationCriteria.map(x => esc(short(x, 180))).join("; ") || "Definir após revisão."}`,
    `**Dependências:** ${p.dependsOn.map(id => `\`${esc(id)}\``).join(", ") || "nenhuma"}. **execution_readiness:** \`${p.execution_readiness}\` — ${esc(p.execution_readiness_rationale)}`,
    `**Confiança:** ${p.confidence}.${p.limitations.length ? ` **Limitações:** ${p.limitations.map(x => esc(short(x, 160))).join("; ")}` : ""}`,
  ].join("\n\n");
}

export function renderImprovementPlanMarkdown(plan: ImprovementPlan): string {
  const priorities = (Object.keys(priorityLabels) as ImprovementPriority[]).map(level => `| ${priorityLabels[level]} | ${plan.proposals.filter(p => p.priority === level).length} |`).join("\n");
  const actions = (Object.keys(actionLabels) as ProposalActionType[]).map(type => `| ${actionLabels[type]} | ${plan.proposals.filter(p => p.actionType === type).length} |`).join("\n");
  const readiness = (Object.keys(readinessLabels) as ExecutionReadiness[]).map(state => `| \`${state}\` (${readinessLabels[state]}) | ${plan.proposals.filter(p => p.execution_readiness === state).length} |`).join("\n");
  const top = plan.proposals.slice().sort((a, b) => Object.keys(priorityLabels).indexOf(a.priority) - Object.keys(priorityLabels).indexOf(b.priority)).slice(0, 3);
  return `# Improvement Plan\n\n**Propostas:** ${plan.proposals.length}  \n**Findings sem ação proposta:** ${plan.noAction.length}\n\n## Distribuição por prioridade\n\n| Prioridade | Propostas |\n|---|---:|\n${priorities}\n\n## Distribuição por tipo de ação\n\n| Tipo | Propostas |\n|---|---:|\n${actions}\n\n## Prontidão para execução\n\n| Estado | Propostas |\n|---|---:|\n${readiness}\n\n> Prontidão indica se há informações para preparar a proposta. Não autoriza execução nem alteração de arquivos.\n\n## Principais propostas\n\n${top.length ? top.map(p => `- **[${priorityLabels[p.priority]} · ${actionLabels[p.actionType]} · ${p.execution_readiness}] ${esc(p.title)}** — ${esc(short(p.rationale, 150))}`).join("\n") : "Nenhuma proposta gerada com as evidências disponíveis."}\n\n## Detalhamento\n\n${plan.proposals.length ? plan.proposals.map(renderProposal).join("\n\n") : "Nenhuma proposta gerada."}\n\n## Findings sem ação proposta\n\n${plan.noAction.length ? plan.noAction.map(item => `- \`${esc(item.findingId)}\`: ${esc(item.reason)}`).join("\n") : "Todos os findings acionáveis foram associados a propostas."}\n\n## Limitações\n\n${plan.limitations.map(item => `- ${esc(item)}`).join("\n")}\n`;
}

export function renderIntegratedMarkdown(scanMarkdown: string, analysisMarkdown: string, planMarkdown: string): string {
  const section = (source: string, heading: string): string => {
    const start = source.indexOf("\n## ");
    return start >= 0 ? source.slice(start + 1).replace(/^## /gm, "### ").replace(/^### /m, `## ${heading}\n\n### `) : `## ${heading}\n\n${source}`;
  };
  return `# Easy Harness — análise integrada\n\n${section(scanMarkdown, "Resumo da varredura")}\n\n${section(analysisMarkdown, "Diagnósticos do Analyzer")}\n\n${section(planMarkdown, "Propostas do Improvement Planner")}\n`;
}
