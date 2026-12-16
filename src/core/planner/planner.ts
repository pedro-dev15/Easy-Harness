import type { Finding, FindingEvidence } from "../analyzer/analyzer.js";

export type ImprovementPriority = "critical" | "high" | "medium" | "low";
export type ProposalActionType = "investigation" | "improvement" | "modification";
export type FileVerificationStatus = "found" | "not_found" | "not_checked" | "proposed";
export type ExecutionReadiness = "ready" | "needs_review" | "blocked";
export interface AffectedFile {
  /** Relative path reported by evidence, or null when the Analyzer supplied no path. */
  path: string | null;
  status: FileVerificationStatus;
  evidence: FindingEvidence[];
  reason: string;
}
export interface ImprovementProposal {
  id: string;
  title: string;
  /** Legacy field retained for downstream consumers. */
  description: string;
  problem: string;
  rationale: string;
  actionPlan: string[];
  implementationApproach: string;
  relatedFindingIds: string[];
  evidence: FindingEvidence[];
  priority: ImprovementPriority;
  expectedBenefits: string[];
  risks: string[];
  /** `files` is canonical; existing/proposed are retained as compatibility summaries. */
  affectedFiles: { files: AffectedFile[]; existing: string[]; proposed: string[] };
  actionType: ProposalActionType;
  suggestedChangeType: string;
  validationCriteria: string[];
  dependsOn: string[];
  confidence: "high" | "medium" | "low";
  limitations: string[];
  execution_readiness: ExecutionReadiness;
  execution_readiness_rationale: string;
}
export interface ImprovementPlan {
  schemaVersion: 1;
  generatedAt: string;
  proposals: ImprovementProposal[];
  noAction: { findingId: string; reason: string }[];
  limitations: string[];
}

const severities = ["critical", "high", "medium", "low", "info"] as const;
const confidences = ["high", "medium", "low"] as const;
function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}
function validateFindings(value: unknown): asserts value is Finding[] {
  if (!Array.isArray(value)) throw new Error("AnalysisResult inválido: esperado um array de findings.");
  const ids = new Set<string>();
  value.forEach((item, index) => {
    if (!isRecord(item) || typeof item.id !== "string" || !item.id.trim()) throw new Error(`Finding inválido em [${index}]: id ausente.`);
    if (ids.has(item.id)) throw new Error(`AnalysisResult inválido: ID de finding duplicado '${item.id}'.`);
    ids.add(item.id);
    if (!severities.includes(item.severity as typeof severities[number]) || (item.confidence !== undefined && !confidences.includes(item.confidence as typeof confidences[number]))) throw new Error(`Finding '${item.id}' tem severidade ou confiança inválida.`);
    if (typeof item.title !== "string") throw new Error(`Finding '${item.id}' tem título inválido.`);
    for (const field of ["description", "recommendation", "impact"])
      if (item[field] !== undefined && typeof item[field] !== "string") throw new Error(`Finding '${item.id}' tem campo '${field}' inválido.`);
    if (item.evidence !== undefined && !Array.isArray(item.evidence)) throw new Error(`Finding '${item.id}' evidence deve ser um array.`);
    if (item.source !== undefined && !Array.isArray(item.source)) throw new Error(`Finding '${item.id}' source deve ser um array.`);
    (Array.isArray(item.evidence) ? item.evidence : []).forEach((e, evidenceIndex) => {
      if (!isRecord(e) || typeof e.source !== "string" || typeof e.observed !== "string" || typeof e.interpretation !== "string" || (e.path !== undefined && typeof e.path !== "string"))
        throw new Error(`Evidence inválida em findings[${index}].evidence[${evidenceIndex}].`);
    });
  });
}
const clean = (value: string): string => value.replace(/\s+/g, " ").trim();
const key = (value: string): string => clean(value).toLocaleLowerCase().replace(/[.!?]+$/g, "");

function priority(findings: Finding[]): ImprovementPriority {
  const strongest = findings.slice().sort((a, b) => severities.indexOf(a.severity) - severities.indexOf(b.severity))[0];
  if (!strongest || findings.every(f => !f.evidence.length)) return "low";
  const confidence = findings.some(f => f.confidence === "low") ? "low" : findings.some(f => f.confidence === "medium") ? "medium" : "high";
  const impact = findings.some(f => /security|expos|credential|data loss|perda de dados|produção|production|indispon|outage|critical/i.test(f.impact));
  const complexity = findings.some(f => /large refactor|major migration|rewrite|refatoração ampla|migração complexa|reescrever/i.test(f.recommendation));
  // Qualitative gates: critical requires strong evidence of both urgency and impact.
  if (strongest.severity === "critical" && confidence === "high" && impact) return "critical";
  if (strongest.severity === "critical" && confidence !== "low") return "high";
  if (strongest.severity === "high" && confidence !== "low") return "high";
  if (strongest.severity === "medium" && confidence === "high" && impact) return "high";
  if (strongest.severity === "high" || strongest.severity === "medium") {
    if (confidence === "low" || (complexity && !impact)) return "low";
    return "medium";
  }
  // Informational and low-severity findings remain low even when their evidence is strong.
  return "low";
}

const investigationIds = new Set([
  "testing.tests-found", "testing.tests-without-command", "testing.command-unverified",
  "testing.test-files-unverified", "validation.ci-unverified", "security.environment-files",
  "instructions.multiple-files", "documentation.readme-not-identified",
]);
const actionableIds = new Set([...investigationIds, "instructions.not-identified"]);
function actionable(f: Finding): boolean {
  return actionableIds.has(f.id) || (f.severity !== "info" && !!clean(f.recommendation));
}

function pathFromObservation(evidence: FindingEvidence): string | null {
  if (evidence.path) return evidence.path.replace(/\\/g, "/");
  const match = evidence.observed.match(/^((?:\.?[\w@-]+\/)*[\w.@-]+(?:\.[\w.-]+)?)(?::|\s+\(|$)/);
  return match?.[1]?.includes(".") ? match[1] : null;
}
function fileState(evidence: FindingEvidence, path: string | null): FileVerificationStatus {
  const text = `${evidence.observed} ${evidence.interpretation}`.toLocaleLowerCase();
  if (/não encontrado|nao encontrado|not found|ausente no caminho|was not found/.test(text)) return "not_found";
  if (/nenhuma evidência|nenhum caminho|lista vazia|não foi fornecido|nao foi fornecido|não foi verificado|not checked|inacessível|ilegível|could not (read|verify)|access denied|no .*evidence|no evidence|not supplied|unverified/.test(text)) return "not_checked";
  if (path) return "found";
  return "not_checked";
}
function affectedFiles(findings: Finding[], proposed: string[]): ImprovementProposal["affectedFiles"] {
  const refs: AffectedFile[] = [];
  for (const finding of findings) for (const evidence of finding.evidence) {
    const path = pathFromObservation(evidence);
    const status = fileState(evidence, path);
    // Keep pathless evidence as an explicit not_checked state, without inventing a filename.
    if (!path || !refs.some(ref => ref.path === path && ref.status === status))
      refs.push({ path, status, evidence: [evidence], reason: status === "found" ? "A evidência recebida identifica este caminho como encontrado." : status === "not_found" ? "A evidência confirma ausência somente neste caminho verificado." : "O finding não permite confirmar se este caminho existe." });
    else refs.find(ref => ref.path === path && ref.status === status)?.evidence.push(evidence);
  }
  for (const path of proposed) refs.push({ path, status: "proposed", evidence: [], reason: "Caminho sugerido para criação; ainda não foi verificado como existente." });
  return {
    files: refs,
    existing: [...new Set(refs.filter(file => file.status === "found" && file.path).map(file => file.path as string))],
    proposed: [...new Set(proposed)],
  };
}
function commandEvidence(findings: Finding[]): string | null {
  const commandFinding = findings.find(f => f.id === "testing.command-found");
  const observed = commandFinding?.evidence.map(e => e.observed).find(value => /:\s*\S/.test(value));
  if (!observed) return null;
  const [, command] = observed.match(/^[^:]+:\s*(.+)$/) ?? [];
  return command?.trim() || null;
}
function profile(findings: Finding[]): {
  actionType: ProposalActionType; proposed: string[]; actionPlan: string[]; implementationApproach: string;
  benefit: string; risk: string; validation: string[]; readiness: ExecutionReadiness; readinessReason: string; rationale: string;
} {
  const ids = new Set(findings.map(f => f.id));
  if (ids.has("instructions.not-identified")) return {
    actionType: "modification", proposed: ["AGENTS.md"],
    actionPlan: ["Verifique a hierarquia de instruções já existente, inclusive os caminhos reportados pelo Scanner.", "Confirme se instruções locais agregam orientação específica sem duplicar ou conflitar com documentos existentes.", "Se a necessidade for confirmada, redija instruções no caminho proposto e submeta a alteração à revisão humana."],
    implementationApproach: "Preparar um rascunho de AGENTS.md somente depois de confirmar a hierarquia e o escopo; o caminho é uma sugestão, não um arquivo verificado.",
    benefit: "Ajudar agentes de programação a encontrar convenções e orientações específicas do projeto.",
    risk: "Uma nova instrução pode duplicar, contrariar ou sobrepor regras existentes.",
    validation: ["Confirmar que o escopo de instruções existente foi revisado.", "Revisar o rascunho para remover duplicações e conflitos antes de qualquer gravação."],
    readiness: "needs_review", readinessReason: "A evidência só cobre caminhos reconhecidos pelo Scanner; a hierarquia e a necessidade precisam de confirmação humana antes de preparar uma alteração.",
    rationale: "O Analyzer não identificou instruções nos caminhos verificados e registrou baixa confiança; uma orientação específica pode ajudar, mas a ausência global não está confirmada.",
  };
  if (ids.has("security.environment-files")) return {
    actionType: "investigation", proposed: [],
    actionPlan: ["Confira o status de versionamento dos caminhos .env listados, consultando apenas nomes e status de arquivos.", "Não abra, imprima, copie ou registre valores de variáveis de ambiente.", "Se algum arquivo de ambiente local estiver versionado, encaminhe o caso para revisão de segurança sem expor seu conteúdo."],
    implementationApproach: "Fazer uma verificação local de controle de versão restrita a nomes e metadados; não ler conteúdo nem alterar arquivos nesta proposta.",
    benefit: "Esclarecer se arquivos locais de ambiente estão versionados e precisam de tratamento seguro.",
    risk: "Uma verificação que exponha valores pode revelar informação sensível; limitar a consulta a nomes e estado de versionamento.",
    validation: ["Registrar somente se cada caminho está versionado ou ignorado.", "Confirmar que nenhum valor de ambiente foi lido ou incluído nos registros."],
    readiness: "ready", readinessReason: "Os caminhos foram identificados e uma checagem restrita a metadados pode ser preparada sem acessar valores; ready não autoriza alterações nem execução automática.",
    rationale: "O Scanner identificou nomes/caminhos .env e não leu seus conteúdos; é útil verificar o versionamento sem pressupor que existam segredos expostos.",
  };
  if (ids.has("testing.tests-found")) {
    const command = commandEvidence(findings);
    const missingCommand = ids.has("testing.tests-without-command") || ids.has("testing.command-unverified") || !command;
    return {
      actionType: "investigation", proposed: [],
      actionPlan: missingCommand ? ["Identifique o runner e o comando de teste nas configurações e instruções já existentes.", "Depois de confirmar o comando, execute os testes em ambiente controlado e registre o resultado.", "Investigue as falhas reportadas sem concluir que os testes passam apenas pela presença dos arquivos."] : [`O manifesto declara o comando de teste '${command}'; confirme que ele é o comando pretendido.`, `Execute '${command}' em ambiente controlado e registre o resultado.`, "Investigue falhas a partir das mensagens produzidas; não trate a descoberta dos arquivos como evidência de sucesso."],
      implementationApproach: missingCommand ? "Investigar configurações e documentação já fornecidas nos findings; não inventar runner ou adicionar configuração antes de confirmar o mecanismo existente." : `Preparar uma validação controlada usando o comando declarado como evidência: ${command}. O Planner não executa o comando.`,
      benefit: "Obter um resultado verificável da suíte e tornar explícitas falhas ou lacunas do fluxo de teste.",
      risk: "Comandos de projeto podem ter efeitos colaterais; revisar o comando e usar ambiente controlado antes da execução.",
      validation: ["Registrar o comando efetivamente executado e seu código de saída.", "Registrar falhas sem alterar ou omitir evidências; confirmar o resultado antes de afirmar que a suíte passa."],
      readiness: missingCommand ? "blocked" : "ready", readinessReason: missingCommand ? "Não há comando de teste identificado nas evidências; a validação não pode ser preparada com segurança até confirmar o runner e o comando." : "A evidência inclui um script declarado; a execução ainda exige revisão do comando e ambiente controlado e não é autorizada automaticamente.",
      rationale: "O Scanner reconheceu caminhos de teste, mas essa evidência não informa se a suíte executa ou passa.",
    };
  }
  if (ids.has("validation.ci-unverified")) return {
    actionType: "investigation", proposed: [],
    actionPlan: ["Investigue nas configurações e na documentação do projeto se há integração contínua fora dos caminhos reconhecidos pelo Scanner.", "Confirme com responsáveis pelo projeto se a integração existe e qual provedor é usado.", "Somente após confirmar que não há integração e que ela é necessária, proponha uma melhoria compatível com o provedor escolhido."],
    implementationApproach: "Coletar contexto sobre o provedor e o fluxo esperado antes de desenhar qualquer configuração; não criar workflow de GitHub Actions por suposição.",
    benefit: "Esclarecer como validações são executadas e evitar propor configuração para o provedor errado.",
    risk: "Criar configuração antes de identificar o provedor pode duplicar pipelines ou conflitar com o fluxo de entrega existente.",
    validation: ["Documentar se a integração existe, o provedor confirmado e as evidências consultadas.", "Não propor arquivos de configuração até a investigação identificar o provedor e a necessidade."],
    readiness: "needs_review", readinessReason: "A ausência só indica que o Scanner não identificou workflows compatíveis; provedor e existência de outros mecanismos exigem confirmação.",
    rationale: "O Scanner não retornou workflows reconhecidos e informa que outros provedores podem não estar cobertos.",
  };
  if (ids.has("testing.tests-without-command") || ids.has("testing.command-unverified") || ids.has("testing.test-files-unverified")) return {
    actionType: "investigation", proposed: [],
    actionPlan: ["Verifique nas evidências disponíveis e na documentação do projeto se há runner ou comando de teste declarado.", "Confirme convenções e localizações de teste que possam estar fora dos padrões reconhecidos pelo Scanner.", "Se nenhum mecanismo existir e a suíte for necessária, descreva uma proposta de configuração separada com base no contexto confirmado."],
    implementationApproach: "Investigar primeiro o runner e as convenções reais; não escolher ou adicionar ferramentas sem evidência do projeto.",
    benefit: "Tornar conhecido o caminho correto para validar testes sem presumir uma ferramenta específica.",
    risk: "Adicionar um comando ou runner sem identificar a ferramenta existente pode causar duplicação ou falhas de configuração.",
    validation: ["Registrar o runner e comando encontrados ou declarar que não foram identificados nas fontes verificadas.", "Não afirmar que testes passam sem executar e registrar o resultado."],
    readiness: "needs_review", readinessReason: "A evidência não identifica um comando de teste suficiente para preparar uma execução específica.",
    rationale: "Os dados do Analyzer não identificam um comando ou convenção de teste confirmados.",
  };
  if (ids.has("instructions.multiple-files")) return {
    actionType: "investigation", proposed: [],
    actionPlan: ["Revise a hierarquia dos arquivos de instrução listados nas evidências.", "Compare seus escopos e conteúdos para identificar sobreposição ou conflito; nomes e metadados sozinhos não confirmam conflito.", "Registre uma proposta de consolidação somente se a revisão confirmar redundância ou divergência."],
    implementationApproach: "Comparar manualmente os documentos identificados antes de recomendar alterações.",
    benefit: "Reduzir ambiguidades entre instruções caso a revisão confirme sobreposição ou conflito.",
    risk: "Consolidar documentos sem comparar conteúdo pode remover orientação necessária.",
    validation: ["Registrar os arquivos revisados e as sobreposições confirmadas.", "Confirmar que qualquer proposta preserva os escopos necessários."],
    readiness: "needs_review", readinessReason: "O Scanner forneceu caminhos, mas não conteúdo suficiente para avaliar duplicação ou conflito.",
    rationale: "Há mais de um caminho de instruções, enquanto a evidência atual não permite comparar seu conteúdo.",
  };
  if (ids.has("documentation.readme-not-identified")) return {
    actionType: "investigation", proposed: [],
    actionPlan: ["Verifique se a documentação de entrada existe em outro caminho ou formato não reconhecido pelo Scanner.", "Confirme se um README de entrada seria útil aos usuários deste repositório.", "Se houver uma lacuna confirmada, elabore uma proposta documental baseada em informações verificadas do projeto."],
    implementationApproach: "Investigar a documentação disponível antes de sugerir a criação de README.md; nenhum conteúdo ou caminho alternativo foi confirmado.",
    benefit: "Facilitar o acesso a instruções de uso quando uma lacuna documental for confirmada.",
    risk: "Criar documentação duplicada ou incorreta sem revisar as fontes existentes.",
    validation: ["Registrar as fontes de documentação verificadas.", "Revisar qualquer texto futuro contra as instruções e comandos confirmados do projeto."],
    readiness: "needs_review", readinessReason: "O finding tem confiança baixa e a busca pode não cobrir outros caminhos ou formatos.",
    rationale: "A coleta não encontrou evidência reconhecida de README, mas isso não confirma ausência de documentação em outros locais.",
  };
  const first = findings[0];
  return {
    actionType: "improvement", proposed: [],
    actionPlan: [clean(first.recommendation) || "Investigue o problema descrito antes de escolher uma alteração.", "Use somente os findings e caminhos listados como escopo inicial; confirme detalhes antes de modificar arquivos."],
    implementationApproach: "Definir a alteração após revisar as evidências relacionadas; não assumir arquivos, comandos ou configurações não informados.",
    benefit: first.category === "security" ? "Reduzir a incerteza relacionada à preocupação de segurança descrita no finding." : first.category === "testing" ? "Tornar mais clara a validação de testes descrita no finding." : first.category === "validation" ? "Tornar o processo de validação correspondente ao finding mais claro e verificável." : first.category === "instructions" || first.category === "documentation" ? "Facilitar o acesso às orientações relevantes descritas no finding." : "Reduzir a ambiguidade específica registrada pelo Analyzer.",
    risk: first.confidence === "low" ? "A evidência de baixa confiança pode não representar o estado completo do repositório." : "Uma alteração baseada somente nos metadados pode não considerar contexto que não foi coletado.",
    validation: ["Confirmar que a ação responde à descrição e recomendação do finding relacionado.", "Revisar as evidências após a ação e registrar o resultado sem alegar verificações não realizadas."],
    readiness: first.evidence.length ? "needs_review" : "blocked", readinessReason: first.evidence.length ? "A ação depende de revisar escopo e contexto antes de qualquer alteração." : "O finding não contém evidências rastreáveis suficientes para preparar uma ação segura.",
    rationale: clean(first.impact) || clean(first.description) || "O Analyzer registrou uma recomendação, mas não forneceu justificativa detalhada.",
  };
}

function proposalFor(findings: Finding[], index: number, allFindings: Finding[]): ImprovementProposal {
  const first = findings[0];
  const supportingFindings = findings.some(f => f.id === "testing.tests-found") ? allFindings.filter(f => f.id === "testing.command-found") : [];
  const details = profile(findings.concat(supportingFindings));
  const evidence = [...findings, ...supportingFindings].flatMap(f => f.evidence);
  const proposed = details.proposed;
  const limitations = [...new Set(findings.flatMap(f => {
    const result: string[] = [];
    if (f.confidence === "low") result.push("A evidência tem baixa confiança; confirme o contexto antes de agir.");
    if (!f.evidence.length) result.push("O finding não contém evidências rastreáveis.");
    if (f.id === "instructions.not-identified") result.push("A ausência foi observada somente nos caminhos verificados pelo Scanner.");
    if (f.id === "testing.tests-found") result.push("Encontrar arquivos de teste não confirma que eles passam ou que o runner está configurado.");
    if (f.id === "security.environment-files") result.push("A presença de arquivos .env não confirma exposição de segredos; valores não foram lidos.");
    if (f.id === "validation.ci-unverified") result.push("A coleta não cobre todos os provedores ou mecanismos de CI.");
    return result;
  }))];
  const confidence = findings.some(f => f.confidence === "low") ? "low" : findings.some(f => f.confidence === "medium") ? "medium" : "high";
  if (findings.every(f => !f.evidence.length)) {
    details.readiness = "blocked";
    details.readinessReason = "Os findings relacionados não contêm evidências; a proposta não pode ser preparada com segurança até que o contexto seja confirmado.";
  }
  return {
    id: `improvement-${String(index + 1).padStart(3, "0")}`,
    title: findings.length > 1 ? `Investigar em conjunto: ${clean(first.title)}` : clean(first.title),
    description: details.actionPlan.join(" "), problem: clean(first.description), rationale: details.rationale,
    actionPlan: details.actionPlan, implementationApproach: details.implementationApproach,
    relatedFindingIds: [...new Set([...findings, ...supportingFindings].map(f => f.id))], evidence,
    priority: priority(findings), expectedBenefits: [details.benefit], risks: [details.risk],
    affectedFiles: affectedFiles(findings, proposed), actionType: details.actionType,
    suggestedChangeType: details.actionType === "modification" ? "Criar documento após revisão humana" : details.actionType === "investigation" ? "Investigar sem modificar arquivos" : "Melhoria após confirmação do escopo",
    validationCriteria: details.validation, dependsOn: [], confidence, limitations,
    execution_readiness: details.readiness, execution_readiness_rationale: details.readinessReason,
  };
}

/** Plans from Analyzer findings only. This function is deterministic and does not access the repository. */
export function planImprovements(analysisResult: unknown): ImprovementPlan {
  validateFindings(analysisResult);
  const findings = (analysisResult as unknown as Record<string, unknown>[]).map(item => ({
    ...item,
    description: typeof item.description === "string" ? item.description : "",
    recommendation: typeof item.recommendation === "string" ? item.recommendation : "",
    impact: typeof item.impact === "string" ? item.impact : "",
    confidence: confidences.includes(item.confidence as typeof confidences[number]) ? item.confidence : "low",
    evidence: Array.isArray(item.evidence) ? item.evidence : [],
    source: Array.isArray(item.source) ? item.source : [],
  })) as unknown as Finding[];
  const groups = new Map<string, Finding[]>();
  const noAction: ImprovementPlan["noAction"] = [];
  for (const finding of findings) {
    if (finding.id === "testing.command-found" && findings.some(f => f.id === "testing.tests-found")) continue;
    if (!actionable(finding)) {
      noAction.push({ findingId: finding.id, reason: finding.severity === "info" ? "Finding informativo sem ação claramente justificada pelas evidências disponíveis." : "A recomendação não define uma ação sustentada o suficiente pelos dados recebidos." });
      continue;
    }
    const groupKey = `${finding.category}:${key(finding.recommendation || finding.id)}`;
    groups.set(groupKey, [...(groups.get(groupKey) ?? []), finding]);
  }
  const grouped = [...groups.values()];
  const proposals = grouped.map((items, index) => proposalFor(items, index + 1, findings));
  const testValidation = proposals.find(p => p.relatedFindingIds.includes("testing.tests-found"));
  const testPrerequisite = proposals.find(p => p.relatedFindingIds.some(id => ["testing.tests-without-command", "testing.command-unverified"].includes(id)));
  if (testValidation && testPrerequisite) {
    testValidation.dependsOn = [testPrerequisite.id];
    testValidation.execution_readiness = "blocked";
    testValidation.execution_readiness_rationale = `A validação depende da investigação ${testPrerequisite.id}, que deve identificar o comando de teste primeiro.`;
    // A downstream task cannot outrank an unresolved prerequisite on the action list.
    if (testValidation.priority === "critical" || testValidation.priority === "high") testValidation.priority = "medium";
  }
  return {
    schemaVersion: 1, generatedAt: new Date().toISOString(), proposals, noAction,
    limitations: findings.length ? ["O Planner usa somente findings e evidências recebidos; não relê arquivos nem executa recomendações.", "Prioridades qualitativas não estimam numericamente impacto ou esforço; os critérios são documentados em docs/improvement-planner.md.", "execution_readiness indica preparo da proposta, nunca autorização para executar ou modificar arquivos."] : ["Nenhum finding foi recebido; não há propostas a priorizar."],
  };
}
