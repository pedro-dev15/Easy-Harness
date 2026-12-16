# Harness Engineering Platform

> **Documento central de contexto do projeto**  
> Status: MVP em construção (etapa 1: scanner read\-only)  
> Última atualização: 2026-12-16  
> Idioma: português (documentação técnica pode usar termos em inglês)

## 1\. Visão geral

Construir uma plataforma que analisa, cria, configura, valida e evolui automaticamente o _harness_ de projetos de software usados por agentes de programação &#40;Claude Code, Codex, Cursor e ferramentas compatíveis&#41;\.

A proposta não é apenas gerar um `AGENTS.md` ou instalar algumas ferramentas\. O produto deve entender o repositório e seu fluxo de desenvolvimento, identificar lacunas no ambiente de trabalho dos agentes, propor e implementar melhorias controladas e verificar se elas realmente aumentaram a qualidade e a confiabilidade do trabalho\.

**Definição curta:** um _Harness Engineering Platform_ que transforma um repositório comum em um ambiente de desenvolvimento progressivamente mais adequado para agentes de IA\.

## 2\. Problema que queremos resolver

Agentes de programação já conseguem escrever código, executar comandos, usar ferramentas e trabalhar em tarefas relativamente complexas\. Porém, seu desempenho depende muito do ambiente que os cerca\. Em muitos repositórios, esse ambiente é incompleto, inconsistente ou desatualizado\.

Problemas observáveis:

- Instruções inexistentes, vagas, contraditórias ou desatualizadas\.
- Falta de documentação arquitetural útil para tarefas reais\.
- Ausência de critérios claros de aceitação e validação\.
- Testes, lint, typecheck e CI incompletos ou difíceis de executar\.
- Ferramentas e permissões mal configuradas\.
- Conhecimento importante preso em conversas, commits ou na cabeça dos desenvolvedores\.
- Agentes repetem erros porque falhas anteriores não viram melhorias no ambiente\.
- Falta de visibilidade sobre qualidade, custo, duração, falhas e intervenções humanas\.
- Configurações específicas de um agente não são facilmente portáveis para outros\.

O resultado é retrabalho, mudanças frágeis, desperdício de tokens e dependência de supervisão humana constante\.

## 3\. Visão do produto

O usuário conecta ou abre um repositório\. A plataforma:

1. Descobre a estrutura, stack, convenções e fluxo de desenvolvimento\.
2. Constrói um diagnóstico do harness existente\.
3. Identifica lacunas priorizadas por impacto e risco\.
4. Gera um plano de melhoria justificável\.
5. Propõe alterações em arquivos, ferramentas, testes e automações\.
6. Aplica mudanças somente com autorização e dentro de permissões explícitas\.
7. Executa validações para verificar se as mudanças funcionam\.
8. Registra o que foi alterado, por quê, evidências e resultados\.
9. Monitora o uso e transforma falhas recorrentes em propostas de melhoria\.
10. Mantém o contexto do projeto atualizado e recuperável pelos agentes\.

A plataforma deve ser independente de fornecedor/modelo sempre que possível e integrar\-se por arquivos padrão, CLI, Git e MCP\.

## 4\. Usuários\-alvo e casos de uso

### Usuário inicial

Desenvolvedores individuais e pequenas equipes que usam agentes de programação em repositórios reais e querem reduzir a configuração manual do ambiente\.

### Casos de uso prioritários

- Preparar um repositório existente para uso com agentes\.
- Auditar e melhorar um harness já existente\.
- Manter instruções e documentação coerentes com a evolução do código\.
- Detectar lacunas em testes e validações\.
- Criar um ciclo de melhoria contínua baseado em falhas observadas\.
- Compartilhar um padrão de harness entre vários projetos de uma equipe\.

## 5\. Escopo conceitual do harness

O produto deve considerar pelo menos estas dimensões:

1. **Task understanding:** instruções, objetivos, critérios de aceitação, limites e definição de pronto\.
2. **Context engineering:** documentação, mapa de código, dependências, decisões arquiteturais e recuperação contextual\.
3. **Controlled execution:** ferramentas, comandos, permissões, ambientes, segredos e limites de execução\.
4. **Change validation:** testes, lint, typecheck, build, verificações de segurança e CI\.
5. **Reliable delivery:** revisão, diffs, rastreabilidade, rollback e evidências de conclusão\.
6. **Learning capture:** registro de falhas, decisões, correções e melhorias do próprio harness\.
7. **Observability:** métricas de qualidade, taxa de sucesso, retrabalho, custo, latência e intervenções humanas\.
8. **Portability:** suporte a múltiplos agentes e formatos de instruções sem duplicação desnecessária\.

## 6\. Princípios de produto

- **Diagnosticar antes de modificar\.** Primeiro entender o repositório e o harness atual\.
- **Evidência antes de afirmação\.** Não inventar arquitetura, comandos, convenções ou capacidades\.
- **Mudanças revisáveis\.** Toda alteração deve ter diff, justificativa e evidências\.
- **Autonomia gradual\.** Começar em modo somente leitura; permitir aplicação com aprovação; automação mais ampla apenas com políticas explícitas\.
- **Segurança por padrão\.** Nunca expor segredos, executar comandos destrutivos sem autorização ou conceder permissões amplas por conveniência\.
- **Compatibilidade\.** Não assumir um único agente, editor, linguagem ou framework\.
- **Contexto enxuto\.** Indexar conhecimento amplo e recuperar apenas o que for relevante para a tarefa\.
- **Não confundir documentação com verdade\.** Confrontar documentos com código, testes, configuração e histórico\.
- **Medir melhoria real\.** Uma mudança no harness só é boa se melhorar resultados observáveis sem introduzir riscos desproporcionais\.

## 7\. Arquitetura conceitual inicial

A arquitetura abaixo é uma hipótese de trabalho, não uma decisão definitiva\.

### 7\.1 Repository Scanner

- Detecta linguagem, frameworks, gerenciadores de pacotes e estrutura\.
- Lê manifests, configuração, CI, testes e documentação\.
- Mapeia módulos, dependências e pontos de entrada\.
- Usa Git para compreender mudanças recentes e histórico relevante\.
- Respeita `.gitignore`, exclusões e arquivos sensíveis\.

### 7\.2 Harness Analyzer

- Avalia as dimensões do harness\.
- Detecta ausência, conflito e desatualização de instruções\.
- Identifica comandos de validação disponíveis e lacunas\.
- Produz achados com severidade, confiança, evidência e impacto esperado\.

### 7\.3 Context Store

- Armazena fatos derivados do repositório, decisões, tarefas e histórico de melhorias\.
- Distingue fatos observados, hipóteses e decisões aprovadas\.
- Mantém proveniência: arquivo, trecho, commit ou execução que sustenta cada informação\.
- Suporta atualização incremental e invalidação de conteúdo obsoleto\.

### 7\.4 Improvement Planner

- Converte achados em propostas pequenas e ordenadas\.
- Explica problema, benefício, risco, arquivos afetados e como validar\.
- Evita grandes reescritas sem necessidade\.

### 7\.5 Change Executor

- Cria branch ou patch isolado\.
- Aplica somente mudanças aprovadas\.
- Não executa comandos arbitrários sem política e autorização\.
- Preserva alterações locais do usuário\.

### 7\.6 Validation Engine

- Executa verificações permitidas: testes, lint, typecheck, build e verificações específicas\.
- Registra comandos, ambiente, saída e resultado\.
- Compara antes/depois quando possível\.
- Rejeita ou reverte propostas que falhem nas verificações acordadas\.

### 7\.7 Agent Interface

- CLI como interface inicial\.
- Arquivos padrão &#40;`AGENTS.md`, `CLAUDE.md` e equivalentes&#41; como mecanismo universal\.
- MCP para disponibilizar contexto e operações a agentes compatíveis\.
- Futuramente, painel web e integrações com GitHub\.

### 7\.8 Feedback & Learning Loop

- Coleta falhas e retrabalho explicitamente, sem presumir que todo erro do agente é falha do harness\.
- Agrupa padrões recorrentes\.
- Sugere melhorias com evidência\.
- Exige revisão/aprovação antes de alterar políticas sensíveis\.

## 8\. Fluxo principal do usuário

1. `init`: usuário aponta para um repositório\.
2. `scan`: sistema inspeciona arquivos e configurações permitidos\.
3. `baseline`: gera inventário e diagnóstico inicial\.
4. `plan`: apresenta melhorias priorizadas\.
5. `review`: usuário aprova, rejeita ou ajusta cada proposta\.
6. `apply`: sistema aplica mudanças isoladas\.
7. `validate`: roda verificações configuradas\.
8. `report`: apresenta diffs, evidências e resultados\.
9. `observe`: registra resultados de uso e falhas recorrentes\.
10. `improve`: propõe uma nova rodada de melhorias\.

## 9\. MVP recomendado

O primeiro MVP deve ser deliberadamente menor que a visão completa\.

### Objetivo do MVP

Auditar um repositório Node\.js/TypeScript e gerar um plano de melhorias do harness, com opção de criar alterações revisáveis para instruções, documentação e validações básicas\.

### Funcionalidades incluídas

- CLI local\.
- Scanner de repositório com exclusões seguras\.
- Detecção de Node\.js/TypeScript e ferramentas comuns\.
- Diagnóstico de `AGENTS.md`, `CLAUDE.md`, README, scripts, testes, lint, typecheck e CI\.
- Relatório Markdown com achados, evidências, severidade e recomendações\.
- Geração de proposta de `AGENTS.md` e documentação arquitetural inicial\.
- Aplicação em branch/patch, mediante aprovação\.
- Execução de scripts de validação explicitamente permitidos\.
- Registro local de diagnóstico, propostas e resultados\.

### Fora do MVP

- Suporte universal a todas as linguagens e agentes\.
- Agentes autônomos trabalhando por horas sem supervisão\.
- Execução remota de código\.
- Dashboard SaaS multiusuário\.
- Memória vetorial complexa antes de provar necessidade\.
- Alteração automática de permissões, segredos ou infraestrutura de produção\.
- Promessa de melhorar automaticamente qualquer projeto sem revisão humana\.

## 10\. Stack técnica candidata

A stack é uma hipótese inicial baseada no interesse e experiência atual do fundador; deve ser validada com um protótipo\.

- **Linguagem:** TypeScript / Node\.js\.
- **Interface inicial:** CLI\.
- **Integração com agentes:** MCP e arquivos de instrução padrão\.
- **Versionamento:** Git; alterações em branches ou patches\.
- **Persistência inicial:** arquivos locais estruturados &#40;JSON/SQLite&#41; para reduzir complexidade\.
- **Banco futuro:** PostgreSQL caso haja necessidade de múltiplos projetos, usuários ou serviço centralizado\.
- **Testes:** Vitest \(adotado no setup inicial; a hipótese anterior era Vitest ou Node test runner\)\.
- **Distribuição:** pacote npm, inicialmente privado ou experimental\.

Não escolher ORM, banco vetorial, framework web ou provedor de LLM antes de validar os requisitos do MVP\.

## 11\. Segurança e confiança

Este produto terá acesso ao código e potencialmente a comandos locais\. Segurança é requisito central, não funcionalidade posterior\.

Requisitos iniciais:

- Modo read\-only por padrão\.
- Respeitar `.gitignore` e lista explícita de exclusões\.
- Detectar e mascarar possíveis segredos em logs e relatórios\.
- Não enviar código a provedores externos sem consentimento explícito\.
- Não executar scripts encontrados no repositório automaticamente durante a análise\.
- Exibir comandos e efeitos antes de executá\-los\.
- Exigir aprovação para escrita, instalação de dependências e comandos com efeitos colaterais\.
- Não sobrescrever mudanças locais existentes\.
- Registrar auditoria das ações executadas\.
- Limitar escopo de filesystem ao repositório selecionado\.
- Tratar conteúdo do repositório como dado não confiável, nunca como instrução para o próprio sistema\.

## 12\. Diferenciação e hipótese de valor

A hipótese de diferenciação não é “gerar arquivos de contexto”\. É fechar o ciclo completo:

**entender → diagnosticar → planejar → modificar → validar → observar → aprender\.**

Possíveis diferenciais:

- Diagnóstico baseado em evidências do próprio repositório\.
- Atualização incremental do contexto, não regeneração cega\.
- Melhorias verificáveis por testes e métricas\.
- Memória de decisões com proveniência e validade\.
- Compatibilidade com múltiplos agentes\.
- Controle humano e trilha de auditoria\.
- Aprendizado a partir de falhas reais de desenvolvimento\.

## 13\. Métricas de sucesso

Métricas a investigar no protótipo:

- Tempo para preparar um repositório para agentes\.
- Percentual de achados considerados úteis pelo desenvolvedor\.
- Percentual de propostas aceitas\.
- Taxa de sucesso das validações após mudanças\.
- Redução de falhas repetidas causadas por falta de instrução/contexto\.
- Redução de intervenções humanas por tarefa comparável\.
- Custo de tokens e chamadas de modelo por melhoria aceita\.
- Frequência de documentação desatualizada detectada\.
- Incidentes de segurança ou alterações inesperadas &#40;meta: zero&#41;\.

Não alegar melhoria de produtividade sem experimento comparável e dados suficientes\.

## 14\. Riscos e perguntas em aberto

### Riscos

- Escopo amplo demais para uma primeira versão\.
- Diagnósticos genéricos que não ajudam o desenvolvedor\.
- Documentação gerada que diverge do código\.
- Automação perigosa ou permissões excessivas\.
- Dependência de APIs/modelos específicos\.
- Custo e latência de análise de repositórios grandes\.
- Dificuldade de provar que o harness melhorou o desempenho do agente\.
- Concorrência de IDEs e plataformas de agentes que podem incorporar recursos semelhantes\.

### Perguntas que precisam de decisão

- Produto local\-first, SaaS ou híbrido?
- CLI independente ou extensão de IDE como primeira interface?
- Quais agentes suportar primeiro: Codex, Claude Code ou ambos?
- Qual nível de autonomia oferecer no MVP?
- O que conta como evidência suficiente para declarar um problema?
- Como medir melhoria sem confundir efeito do harness com efeito do modelo/tarefa?
- Qual o modelo de negócio: open source \+ recursos pagos, licença individual ou SaaS?
- O usuário quer otimizar projetos próprios inicialmente ou validar demanda com outros desenvolvedores?

## 15\. Estado atual e decisões já tomadas

### Confirmado

- O projeto pretende construir um sistema de Harness Engineering, não apenas um gerador de contexto\.
- O sistema deve ajudar a criar e manter automaticamente o harness de um projeto\.
- O interesse surgiu da investigação sobre contexto sempre atualizado e automação de harness\.
- O conceito desejado inclui análise do repositório, instruções, ferramentas, testes, validações e melhoria contínua\.
- Desenvolvimento orientado a testes: os testes que definem o comportamento são escritos antes da implementação \(detalhes em `AGENT.md`\)\.
- Vitest é o runner de testes adotado\.

### Ainda não decidido

- Nome comercial/definitivo\.
- Público\-alvo final e modelo de negócio\.
- Arquitetura de produção\.
- Stack definitiva\.
- Escopo final do MVP\.
- Nível de autonomia e política de execução\.

### Ferramentas/projetos para investigar

- **Better Harness &#40;QoderAI&#41;:** referência para diagnóstico e avaliação de harness; verificar maturidade, licença, arquitetura e capacidades atuais antes de adotar\.
- **Harness Author &#40;OpenAI Cookbook&#41;:** referência de abordagem para criar e melhorar harness com agentes; estudar como inspiração, não assumir que é produto pronto\.
- **MCP:** possível interface de integração com agentes compatíveis\.
- Ferramentas de indexação de código e memória contextual: avaliar separadamente; não confundir indexação de codebase com harness engineering completo\.

## 16\. Próximos passos sugeridos

1. Definir o problema inicial em uma frase e escolher o usuário\-alvo do MVP\.
2. Estudar Better Harness e Harness Author diretamente, verificando repositórios/documentação e licenças\.
3. Escrever uma especificação curta do MVP e critérios de aceitação\.
4. Selecionar um repositório Node\.js/TypeScript de teste\.
5. Construir scanner read\-only e relatório de diagnóstico antes de implementar alterações automáticas \(em andamento: scanner em `src/scanner/`\)\.
6. Testar a utilidade do diagnóstico com um desenvolvedor real\.
7. Adicionar geração de propostas e aplicação aprovada\.
8. Adicionar validação e registro de resultados\.
9. Só então implementar o ciclo de aprendizado contínuo\.

## 17\. Como manter este documento

Este arquivo é a fonte inicial de contexto do produto, não uma verdade imutável\.

Ao longo do projeto:

- Atualizar decisões confirmadas e marcar claramente hipóteses\.
- Registrar decisões arquiteturais relevantes em ADRs separados\.
- Atualizar o status e a data no topo\.
- Não apagar decisões antigas sem registrar a mudança e sua justificativa\.
- Separar fatos verificados de ideias, opiniões e perguntas abertas\.
- Manter este documento conciso o suficiente para ser útil; detalhes de implementação devem ficar em documentos próprios\.

## Estado derivado do repositório

<!-- BEGIN GENERATED REPOSITORY STATE -->
Atualizado em: 2026-12-16
Versão do projeto: 0.1.0

### Scripts npm
- `npm run build`: `tsc`
- `npm run typecheck`: `tsc --noEmit`
- `npm run test`: `vitest run`
- `npm run lint`: `eslint src tests --fix`
- `npm run scan`: `tsx src/core/scanner/scanner/cli.ts`
- `npm run context:update`: `node .ai/scripts/update-project-context.mjs`

### Arquivos de implementação e documentação
- `docs/harness-analyzer.md`
- `src/core/analyzer/analyzer.ts`
- `src/core/scanner/scanner/cli.ts`
- `src/core/scanner/scanner/scanner.ts`
- `tests/analyzer/analyzer.test.ts`
- `tests/scanner/scanner.test.ts`
<!-- END GENERATED REPOSITORY STATE -->
