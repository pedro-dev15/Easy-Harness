# Improvement Planner e pipeline integrado

## Responsabilidade e entrada

`planImprovements(analysisResult)` recebe o `Finding[]` retornado por `analyzeHarness`. O Planner considera todos os findings e suas evidências, sem reler o filesystem, executar comandos ou modificar o repositório. Findings informativos sem ação sustentada são registrados em `noAction`.

Recomendações só são agrupadas quando pertencem à mesma categoria e têm texto equivalente. Cada proposta mantém os IDs dos findings e as evidências completas que a sustentam.

## Contrato da proposta

O plano JSON contém `schemaVersion`, `generatedAt`, `proposals`, `noAction` e `limitations`. Cada proposta preserva os campos de rastreabilidade e inclui:

- `problem`, `rationale`, `actionPlan` e `implementationApproach` para separar problema, justificativa, passos e forma sugerida;
- `actionType`: `investigation` obtém contexto, `improvement` recomenda aprimoramento sem requerer alteração imediata, e `modification` propõe criar ou alterar arquivos;
- `affectedFiles.files`: registros com `path` relativo ou `null`, `status`, evidências de origem e razão do estado. Os estados são `found`, `not_found`, `not_checked` e `proposed`;
- `affectedFiles.existing` e `affectedFiles.proposed`: resumos legados mantidos para consumidores atuais; `files` é o registro canônico dos estados;
- `expectedBenefits`, `risks`, `limitations` e `validationCriteria` com finalidades distintas;
- `execution_readiness`: `ready`, `needs_review` ou `blocked`, acompanhado por `execution_readiness_rationale`;
- IDs relacionados, evidências, prioridade qualitativa, dependências, confiança e tipo de alteração sugerida.

`ready` significa que há informação para preparar a proposta. Não autoriza a execução ou a gravação de arquivos. Uma modificação exige aprovação humana; o Change Executor futuro deverá verificar novamente o estado atual e as evidências antes de alterar arquivos.

### Estados dos arquivos

- `found`: a evidência recebida identifica o caminho como encontrado.
- `not_found`: a evidência diz explicitamente que aquele caminho verificado não foi encontrado.
- `not_checked`: a evidência não permite concluir existência ou ausência. `path: null` indica que nenhum caminho de arquivo foi informado.
- `proposed`: caminho sugerido para criação, ainda sem verificação de existência.

A falta de um caminho no inventário não é tratada como arquivo inexistente. O Planner não faz nova verificação local; os estados refletem somente as evidências recebidas e suas limitações.

## Ações específicas e seguras

- `testing.tests-found`: investiga o comando declarado, quando há finding correspondente, e recomenda validação controlada com registro do resultado. Encontrar arquivos não confirma que os testes passam. Sem comando identificado, a validação fica `blocked` e depende da investigação do runner.
- `validation.ci-unverified`: investiga configurações e documentação para descobrir se há outro provedor. Não propõe GitHub Actions sem confirmação do provedor e da necessidade.
- `security.environment-files`: recomenda verificar status de versionamento usando nomes/metadados. Não lê, imprime ou registra valores e não presume exposição de segredos. A checagem segura pode ficar `ready`, sem autorização para alteração.
- `instructions.not-identified`: pode propor `AGENTS.md`, marcado `proposed`, mas exige revisão da hierarquia e fica `needs_review` para evitar duplicação ou conflito.
- Múltiplos documentos de instrução ou documentação não identificada geram investigação antes de sugerir consolidação ou criação.

## Prioridade

A classificação existente (`critical`, `high`, `medium`, `low`) permanece qualitativa. A regra exige evidência rastreável; findings informativos e de baixa severidade ficam em `low`. `critical` requer severidade crítica, confiança alta e sinal explícito de impacto elevado. Severidade crítica ou alta com confiança ao menos média fica em `high`; severidade média confiável também pode subir a `high` quando a evidência descreve impacto elevado. Confiança baixa, ausência de evidência e complexidade ampla declarada podem reduzir a classificação. O Planner não estima esforço ou impacto em números e não força uma distribuição entre prioridades.

Quando uma proposta depende de uma investigação ainda não resolvida, ela fica `blocked`; sua prioridade é limitada a `medium` até que o pré-requisito seja concluído. Dependências e a razão são preservadas no JSON.

## Relatórios e pipeline

```bash
npm run harness -- "<caminho-do-repositório>"
```

O comando executa Scanner uma vez, valida o `ScanResult`, passa-o ao Analyzer, valida e passa o `Finding[]` ao Planner e só então grava os relatórios em `<raiz>/.ai/reports/`:

`scan.json`, `scan.md`, `analysis.json`, `analysis.md`, `improvement-plan.json`, `improvement-plan.md` e `full-analysis.md`.

O `improvement-plan.md` resume as distribuições por prioridade, tipo de ação e prontidão, além de detalhar propostas, estados de arquivo, findings sem ação e limitações. `full-analysis.md` incorpora esse resumo junto aos relatórios das etapas anteriores sem repetir os JSON completos. Os modos anteriores continuam disponíveis: `npm run scan -- [caminho]`, `npm run analyze -- [caminho]` e `npm run analyze -- --input <scan.json>`.

O Planner não implementa o Change Executor, não executa recomendações e não autoriza mudanças. Comandos de validação pertencem ao fluxo de aprovação e execução futuro, que deverá verificar riscos e estado atual antes de agir.
