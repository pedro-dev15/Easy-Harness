# Security & Integrity Hardening — Fase 1

## 1. Resumo executivo

A Fase 1 tratou os três problemas da auditoria técnica:

- P1 — publicação não atômica dos relatórios: **Resolvido e validado**.
- P2 — escrita fora da raiz por links simbólicos/path traversal: **Resolvido e validado**, com limitações de TOCTOU documentadas.
- P4 — proteção insuficiente contra exposição de segredos: **Resolvido e validado**, com cobertura conservadora e limites explícitos.

A implementação mantém os três modos existentes, preserva os caminhos públicos `.ai/reports/<arquivo>` e não implementa Change Executor nem Validation Engine.

## 2. Problemas identificados e reproduzidos

### P1 — Escrita não atômica

O CLI escrevia cada arquivo diretamente no diretório público. Uma falha intermediária podia deixar combinação de arquivos novos, antigos ou ausentes.

Foi reproduzido por testes com:

- falha de preparação;
- falha no segundo renome da publicação;
- conjunto anterior existente;
- arquivo desconhecido existente;
- relatório conhecido que não pertence ao conjunto solicitado.

### P2 — Links simbólicos e path traversal

O caminho `.ai/reports` podia ser seguido por links simbólicos, e nomes de saída não eram validados como entradas controladas.

Foi reproduzido por testes com:

- `.ai` como link simbólico;
- `.ai/reports` como link simbólico;
- nome `../outside.txt`;
- nome absoluto `/outside.txt`.

### P4 — Redação insuficiente

Os padrões anteriores cobriam apenas nomes simples e alguns tokens. Dados de scripts npm, workflows, JWT, chaves privadas, cookies, URIs e credenciais AWS poderiam chegar aos fatos.

Foi reproduzido por testes sintéticos que verificaram reconhecimento, redação e preservação de conteúdo não sensível.

## 3. Soluções implementadas

### P1

Foi criado `src/core/cli/report-publisher.ts`.

- Todos os arquivos solicitados são preparados em `.ai/.reports-stage-*`.
- Cada arquivo preparado é relido e comparado com o conteúdo esperado.
- Entradas desconhecidas e relatórios conhecidos fora do conjunto solicitado são preservados.
- A publicação usa troca controlada de diretório com backup e rollback.
- Se o segundo renome falhar, o diretório anterior é restaurado.
- Staging e backup temporários são removidos após sucesso ou falha.

Todos os modos do CLI passaram a usar o mesmo publicador.

### P2

- A raiz é resolvida por `realpath`.
- `.ai` e `.ai/reports` são verificados com `lstat`.
- Links simbólicos são rejeitados.
- O caminho real é validado como dentro da raiz.
- Nomes de saída são limitados aos relatórios conhecidos, sem separadores, `..` ou caminhos absolutos.
- Os componentes são revalidados antes da publicação.
- Entradas desconhecidas são copiadas sem seguir links simbólicos.

### P4

O Scanner passou a aplicar `redactSecrets()` a valores e evidências antes de montar fatos. A cobertura inclui:

- Bearer tokens;
- JWT;
- blocos de chaves privadas;
- credenciais AWS;
- cookies e tokens de sessão;
- URIs com credenciais;
- tokens com prefixos conhecidos;
- credenciais em scripts npm;
- credenciais em comandos de workflows;
- variáveis sensíveis comuns.

O Scanner continua não lendo valores de `.env`.

## 4. Decisões arquiteturais

- Foi escolhida troca controlada de diretório com backup/rollback, não múltiplos renomes como transação.
- O Node.js não oferece troca de diretórios atomicamente equivalente a `renameat2(RENAME_EXCHANGE)`. A estratégia não afirma leitura simultânea atômica.
- O formato público direto permanece `.ai/reports/<arquivo>`.
- O publicador preserva arquivos conhecidos fora do conjunto solicitado e entradas desconhecidas.
- A redação é conservadora e não tenta ser detector universal.

## 5. Testes adicionados

Arquivos:

- `tests/cli/report-publisher.test.ts`
- `tests/scanner/scanner.test.ts`

Casos adicionados:

- preparação completa e publicação;
- preservação de arquivos desconhecidos;
- preservação de relatórios conhecidos fora do conjunto solicitado;
- falha de preparação;
- falha no segundo renome com rollback;
- limpeza de staging/backup;
- `.ai` como link simbólico;
- `.ai/reports` como link simbólico;
- path traversal e caminho absoluto;
- Bearer/JWT/chave privada/AWS/cookie/URI/tokens conhecidos;
- scripts npm e workflows;
- conteúdo não sensível;
- falsos positivos simples;
- garantia de ausência dos valores sintéticos originais.

Todos os testes de filesystem usam diretórios temporários isolados.

## 6. Testes executados e resultados

- `npm test`: **51 testes passaram** em 7 arquivos.
- `npm run typecheck`: **passou**.
- `npm run build`: **passou**.
- `git --no-pager diff --check`: **passou**.
- `npm run scan -- .`: **passou**.
- `npm run analyze -- .`: **passou**, 10 findings.
- `npm run harness -- .`: **passou**, 3 propostas e 6 findings sem ação.

Os arquivos publicados foram verificados no diretório `.ai/reports`: `scan.json`, `scan.md`, `analysis.json`, `analysis.md`, `improvement-plan.json`, `improvement-plan.md` e `full-analysis.md`.

## 7. Compatibilidade preservada

- Os modos Scanner, Analyzer e pipeline integrado continuam funcionando.
- Os caminhos públicos dos relatórios foram preservados.
- Os contratos públicos não relacionados não foram alterados.
- O Scanner continua sendo read-only.
- O Analyzer e o Planner não executam comandos.
- Não foi implementado Change Executor.
- Não foi implementado Validation Engine.
- Não foram adicionadas dependências externas.

## 8. Limitações restantes

- Há uma janela curta entre os dois renomes em que leitores externos podem observar `.ai/reports` ausente.
- A revalidação reduz TOCTOU, mas não elimina corridas após a verificação.
- Não há operação portátil de exchange de diretório no Node.js.
- A estratégia não usa fsync; falha abrupta de energia pode não garantir durabilidade de mídia.
- A redação não reconhece todos os formatos desconhecidos, codificados ou fragmentados.
- Se o rollback falhar, o diretório anterior permanece no backup controlado, mas o caminho público pode ficar ausente.

## 9. Riscos ainda existentes

- Outro processo pode substituir `.ai` ou `.ai/reports` após a última verificação.
- Um formato de segredo não coberto pode chegar aos relatórios.
- A janela de troca pode afetar leitores simultâneos externos.
- Falha no rollback ou remoção de backup pode exigir intervenção manual.

Esses riscos são tratados como limitações explícitas, não como proteção absoluta.

## 10. Avaliação de prontidão para a Fase 2

**Prontidão condicional.**

Os três problemas foram tratados e validados pelos testes. A Fase 2 pode avançar somente mantendo:

- revisão humana antes de modificar repositórios;
- verificação adicional de TOCTOU no Change Executor;
- política de redação revisada para novos formatos;
- tratamento explícito de falhas de rollback;
- nenhuma confiança em leitura simultânea atômica do diretório público.
