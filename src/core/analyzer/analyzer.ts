import type { Fact, ScanResult } from "../scanner/scanner/scanner.js";

export type FindingCategory =
  | "instructions"
  | "documentation"
  | "testing"
  | "validation"
  | "tooling"
  | "consistency"
  | "security";
export type FindingSeverity = "critical" | "high" | "medium" | "low" | "info";
export type FindingConfidence = "high" | "medium" | "low";
export interface FindingEvidence {
  source: string;
  path?: string;
  observed: string;
  interpretation: string;
}
export interface Finding {
  id: string;
  category: FindingCategory;
  severity: FindingSeverity;
  title: string;
  description: string;
  evidence: FindingEvidence[];
  impact: string;
  confidence: FindingConfidence;
  recommendation: string;
  source: string[];
}

type ScanFacts = Partial<ScanResult> & Pick<ScanResult, "root">;
const list = <T>(value: unknown): Fact<T>[] =>
  Array.isArray(value) ? (value as Fact<T>[]) : [];
const text = (value: unknown): string =>
  typeof value === "string" ? value : "";

/** Deterministic, read-only diagnostics over facts already collected by Repository Scanner. */
export function analyzeHarness(scan: ScanFacts): Finding[] {
  const findings: Finding[] = [];
  const add = (
    category: FindingCategory,
    key: string,
    severity: FindingSeverity,
    confidence: FindingConfidence,
    title: string,
    description: string,
    impact: string,
    recommendation: string,
    evidence: FindingEvidence[],
  ) => {
    if (!evidence.length) return;
    findings.push({
      id: `${category}.${key}`,
      category,
      severity,
      title,
      description,
      impact,
      confidence,
      recommendation,
      evidence,
      source: [...new Set(evidence.map((item) => item.source))],
    });
  };
  const docs = list<string>(scan.agentDocs);
  const scripts = list<{ name: string; command: string }>(scan.npmScripts);
  const tests = list<string>(scan.tests);
  const frameworks = list<string>(scan.frameworks);
  const manifests = list<string>(scan.manifests);
  const managers = list<string>(scan.packageManagers);
  const quality = list<string>(scan.quality);
  const ci = list<string>(scan.ci);
  const sensitive = list<string>(scan.sensitiveFiles);
  const errors = list<string>(scan.errors);
  const evidenceFor = <T>(
    fact: Fact<T>,
    observed: string,
    interpretation: string,
    fallbackPath?: string,
  ): FindingEvidence => ({
    source: fact.source,
    ...(fact.evidence || fallbackPath
      ? { path: fact.evidence ?? fallbackPath }
      : {}),
    observed,
    interpretation,
  });
  const missing = (path: string): FindingEvidence => ({
    source: "scanner.agentDocs",
    path,
    observed: `${path}: não encontrado`,
    interpretation:
      "O Scanner não encontrou este caminho; isso não prova que não existam instruções em outros locais.",
  });
  const presentDocs = docs.filter(
    (f) => !text(f.value).includes("não encontrado"),
  );
  const instructionDocs = presentDocs.filter((f) =>
    /(^|\/)(AGENTS\.md|CLAUDE\.md|\.github\/copilot-instructions\.md|\.cursor\/rules)(?:\s|\/|$)/i.test(
      `${f.evidence ?? ""} ${text(f.value)}`,
    ),
  );
  if (!instructionDocs.length) {
    const notFound = docs.filter((f) =>
      /AGENTS\.md|CLAUDE\.md|copilot-instructions|\.cursor\/rules/i.test(
        text(f.value),
      ),
    );
    add(
      "instructions",
      "not-identified",
      "info",
      "low",
      "Instruções de agente não identificadas",
      "Não há um arquivo de instruções reconhecido entre as evidências fornecidas.",
      "Orientações específicas do repositório podem não estar visíveis ao agente.",
      "Confirme manualmente se o projeto precisa de instruções locais; a ausência não é considerada falha grave.",
      notFound.length
        ? notFound.map((f) =>
            evidenceFor(
              f,
              text(f.value),
              "Caminho candidato não encontrado pelo Scanner.",
            ),
          )
        : [
            {
              source: "scanner.agentDocs",
              observed: "Nenhuma evidência de instruções foi fornecida.",
              interpretation:
                "A cobertura de caminhos pode ser incompleta; não é possível confirmar ausência global.",
            },
          ],
    );
  } else if (instructionDocs.length > 1) {
    add(
      "instructions",
      "multiple-files",
      "info",
      "low",
      "Múltiplos arquivos de instruções encontrados",
      "Há mais de um arquivo de instruções, mas o Scanner fornece apenas caminhos e metadados, não o conteúdo necessário para comparar orientações.",
      "Possíveis duplicações ou conflitos não podem ser avaliados nesta análise.",
      "Revise manualmente a hierarquia e consistência entre os arquivos.",
      instructionDocs.map((f) =>
        evidenceFor(
          f,
          text(f.value),
          "Arquivo reconhecido; conteúdo não foi disponibilizado ao Analyzer.",
        ),
      ),
    );
  }
  const readme = docs.find((f) =>
    /README\.md/i.test(`${f.evidence ?? ""} ${text(f.value)}`),
  );
  if (!readme || text(readme.value).includes("não encontrado")) {
    add(
      "documentation",
      "readme-not-identified",
      "low",
      "low",
      "README não identificado",
      "O Scanner não forneceu evidência de um README disponível.",
      "Instruções de uso podem ser menos acessíveis, mas a documentação pode existir em outros formatos ou locais.",
      "Considere adicionar ou apontar para uma documentação de entrada se isso for útil ao projeto.",
      [
        readme
          ? evidenceFor(
              readme,
              text(readme.value),
              "O caminho README.md foi informado como não encontrado.",
              "README.md",
            )
          : {
              source: "scanner.agentDocs",
              path: "README.md",
              observed: "Nenhuma evidência de README foi fornecida.",
              interpretation:
                "Não é possível confirmar ausência fora dos caminhos analisados.",
            },
      ],
    );
  } else {
    add(
      "documentation",
      "content-unavailable",
      "info",
      "low",
      "Conteúdo da documentação não foi avaliado",
      "O Scanner forneceu metadados de README, mas não seu conteúdo.",
      "Instalação, execução e arquitetura não podem ser confirmadas a partir dos fatos disponíveis.",
      "Disponibilize fatos de conteúdo em uma etapa futura caso essa avaliação seja necessária.",
      [
        evidenceFor(
          readme,
          text(readme.value),
          "O fato contém caminho/tamanho, não o texto do README.",
        ),
      ],
    );
  }
  const testCommands = scripts.filter(
    (f) =>
      f.value?.name?.toLowerCase() === "test" ||
      f.value?.name?.toLowerCase().startsWith("test:"),
  );
  if (!tests.length)
    add(
      "testing",
      "test-files-unverified",
      "info",
      "low",
      "Arquivos de teste não identificados",
      "Nenhum caminho de teste foi retornado pelo Scanner.",
      "A cobertura de testes não pode ser avaliada; testes podem estar fora dos padrões reconhecidos.",
      "Confirme a localização e convenções de teste do projeto.",
      [
        {
          source: "scanner.tests",
          observed: "Lista de testes vazia.",
          interpretation:
            "Ausência de evidência não confirma ausência de testes.",
        },
      ],
    );
  else
    add(
      "testing",
      "tests-found",
      "info",
      "high",
      "Arquivos de teste identificados",
      `${tests.length} evidência(s) de caminho de teste foram encontradas.`,
      "A presença de arquivos não confirma que os testes executam ou passam.",
      "Use o comando de teste identificado para validar sua execução.",
      tests
        .slice(0, 10)
        .map((f) =>
          evidenceFor(
            f,
            text(f.value),
            "Caminho reconhecido como teste pelo Scanner.",
          ),
        ),
    );
  if (testCommands.length)
    add(
      "testing",
      "command-found",
      "info",
      "high",
      "Comando de teste identificado",
      "O manifesto declara um script de teste.",
      "O comando foi identificado, mas não executado.",
      "Execute-o em um fluxo apropriado de validação.",
      testCommands.map((f) =>
        evidenceFor(
          f,
          `${f.value.name}: ${f.value.command}`,
          "Script declarado no manifesto.",
          f.evidence,
        ),
      ),
    );
  else
    add(
      "testing",
      "command-unverified",
      "low",
      "low",
      "Comando de teste não identificado",
      "Não foi fornecido script de teste reconhecido.",
      "Não é possível inferir como executar testes.",
      "Documente o comando de teste ou confirme se outro mecanismo é usado.",
      [
        {
          source: "scanner.npmScripts",
          observed: "Nenhum script test foi identificado.",
          interpretation:
            "Outros gerenciadores ou comandos externos não foram avaliados.",
        },
      ],
    );
  const validationNames = ["test", "build", "typecheck", "lint"];
  const scriptNames = new Set(
    scripts.map((f) => f.value?.name?.toLowerCase()).filter(Boolean),
  );
  for (const name of validationNames)
    if (name !== "test" && scriptNames.has(name)) {
      const matches = scripts.filter(
        (f) => f.value?.name?.toLowerCase() === name,
      );
      add(
        "validation",
        `${name}-script`,
        "info",
        "high",
        `Validação ${name} configurada`,
        `Foi identificado o script npm ${name}.`,
        "A declaração do script não comprova seu sucesso nem cobertura em CI.",
        "Mantenha o comando integrado ao fluxo de validação do projeto.",
        matches.map((f) =>
          evidenceFor(
            f,
            `${name}: ${f.value.command}`,
            "Script declarado; não foi executado.",
            f.evidence,
          ),
        ),
      );
    }
  if (ci.length)
    add(
      "validation",
      "ci-found",
      "info",
      "high",
      "Workflow de CI identificado",
      "O Scanner identificou um ou mais workflows de CI.",
      "A presença do arquivo não confirma que o workflow esteja ativo ou passe.",
      "Revise os comandos declarados no workflow.",
      ci.map((f) =>
        evidenceFor(
          f,
          text(f.value),
          "Caminho e comandos extraídos pelo Scanner.",
        ),
      ),
    );
  else
    add(
      "validation",
      "ci-unverified",
      "low",
      "low",
      "CI não identificada",
      "Nenhum workflow de CI foi fornecido pelo Scanner.",
      "Não é possível confirmar validação automatizada remota.",
      "Confirme se o projeto usa outro sistema de CI.",
      [
        {
          source: "scanner.ci",
          observed: "Lista de workflows vazia.",
          interpretation: "A coleta pode não cobrir outros provedores.",
        },
      ],
    );
  if (managers.length)
    add(
      "tooling",
      "package-manager",
      "info",
      "high",
      "Gerenciador de pacotes identificado",
      "O Scanner encontrou evidência de lockfile(s).",
      "Lockfiles indicam ferramentas observadas, mas não necessariamente o gerenciador exclusivo.",
      "Mantenha manifesto, lockfile e instruções alinhados.",
      managers.map((f) =>
        evidenceFor(
          f,
          text(f.value),
          "Gerenciador derivado de lockfile.",
          f.evidence,
        ),
      ),
    );
  else if (manifests.length)
    add(
      "tooling",
      "manager-unverified",
      "low",
      "medium",
      "Gerenciador não identificado",
      "Há manifestos, mas nenhum lockfile reconhecido foi informado.",
      "O método de instalação não pode ser inferido com segurança.",
      "Confirme o gerenciador e registre o lockfile apropriado, se aplicável.",
      manifests.map((f) =>
        evidenceFor(
          f,
          text(f.value),
          "Manifesto reconhecido sem evidência de lockfile.",
          f.evidence,
        ),
      ),
    );
  if (frameworks.length)
    add(
      "tooling",
      "frameworks",
      "info",
      "high",
      "Frameworks identificados",
      "O Scanner identificou frameworks por dependências declaradas.",
      "Dependências declaradas não confirmam uso efetivo ou versão instalada.",
      "Use as evidências como inventário, não como confirmação de runtime.",
      frameworks.map((f) =>
        evidenceFor(
          f,
          text(f.value),
          "Framework inferido de dependência declarada.",
          f.evidence,
        ),
      ),
    );
  if (tests.length && !testCommands.length)
    add(
      "consistency",
      "tests-without-command",
      "low",
      "medium",
      "Testes sem comando identificado",
      "Há caminhos de teste, mas nenhum script de teste reconhecido.",
      "A forma de executar os testes não está clara nos fatos disponíveis.",
      "Documente ou declare um comando de teste se aplicável.",
      [
        ...tests
          .slice(0, 5)
          .map((f) =>
            evidenceFor(f, text(f.value), "Caminho de teste reconhecido."),
          ),
        {
          source: "scanner.npmScripts",
          observed: "Nenhum script de teste reconhecido.",
          interpretation: "Não confirma que inexista outro comando.",
        },
      ],
    );
  if (sensitive.length)
    add(
      "security",
      "environment-files",
      "info",
      "high",
      "Arquivos de ambiente detectados",
      "O Scanner detectou nomes de arquivos .env sem ler o conteúdo.",
      "A existência desses arquivos pode exigir cuidado com controle de acesso e versionamento; nenhum segredo foi confirmado.",
      "Verifique localmente se arquivos reais de ambiente estão fora do controle de versão.",
      sensitive.map((f) =>
        evidenceFor(
          f,
          text(f.value),
          "Somente presença/caminho observado; conteúdo não lido.",
          f.evidence,
        ),
      ),
    );
  if (errors.length)
    add(
      "consistency",
      "scan-errors",
      "info",
      "high",
      "Análise parcial do repositório",
      "O Scanner registrou erros ou limites durante a coleta.",
      "Algumas conclusões podem estar incompletas.",
      "Revise os erros antes de interpretar achados como inventário completo.",
      errors.map((f) =>
        evidenceFor(f, text(f.value), "Erro reportado pelo Scanner."),
      ),
    );
  return findings;
}
