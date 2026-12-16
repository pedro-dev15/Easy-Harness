# Easy Harness

Easy Harness reúne ferramentas para inventariar um repositório e produzir diagnósticos objetivos sobre o harness usado por agentes de programação. O projeto está em desenvolvimento; o Scanner e o Analyzer são os componentes disponíveis atualmente.

## Requisitos

- Node.js 24 ou versão compatível com as dependências do projeto.
- npm (incluído com Node.js).
- Git é necessário para coletar informações de branch e histórico; a análise continua sem esses dados se o repositório ou Git não estiver disponível.

## Instalação

Clone o repositório e instale as dependências de desenvolvimento:

```bash
git clone <URL_DO_REPOSITÓRIO>
cd Easy-Harness
npm install
```

## Executar o Repository Scanner

Analise o diretório atual:

```bash
npm run scan
```

Ou informe o caminho do repositório a analisar:

```bash
npm run scan -- ../meu-projeto
```

O comando grava os fatos em `<raiz-analisada>/.ai/reports/scan.json` e o relatório em `scan.md`. Arquivos de saída com esses nomes são sobrescritos, com aviso no terminal. A API `scanRepository()` não grava arquivos; a gravação é feita pelo CLI para salvar os relatórios.

## Usar o Harness Analyzer

Execute o Scanner e o Analyzer em sequência, sem repetir a varredura:

```bash
npm run analyze -- ../meu-projeto
```

Para analisar um resultado JSON previamente salvo, sem precisar do repositório original:

```bash
npm run analyze -- --input .ai/reports/scan.json
```

No modo conjunto são gerados `scan.json`, `scan.md`, `analysis.json`, `analysis.md` e `full-analysis.md` em `<raiz>/.ai/reports/`. No modo `--input`, os relatórios do Analyzer são escritos em `.ai/reports/` do diretório atual. Saídas existentes são avisadas e sobrescritas.

Também é possível usar o Analyzer como API TypeScript:

```ts
import { scanRepository } from "./src/core/scanner/scanner/scanner.js";
import { analyzeHarness } from "./src/core/analyzer/analyzer.js";

const facts = await scanRepository("../meu-projeto");
const findings = analyzeHarness(facts);
console.log(findings);
```

O Analyzer é determinístico e somente leitura. Ele não executa scripts detectados nem aplica recomendações. As evidências disponíveis dependem dos fatos coletados pelo Scanner; metadados de documentos não incluem o conteúdo dos arquivos.

## Desenvolvimento e validação

```bash
npm test                 # executa a suíte Vitest
npm run typecheck        # verifica os tipos sem emitir arquivos
npm run build            # compila TypeScript para dist/
npm run lint             # executa ESLint com correções automáticas
npm run context:update   # atualiza os inventários de contexto em .ai/
```

## Estrutura principal

- `src/core/scanner/`: coleta fatos do repositório.
- `src/core/analyzer/`: converte fatos em findings rastreáveis.
- `tests/`: testes do Scanner e do Analyzer.
- `.ai/`: contexto e relatórios do projeto.
- `docs/`: documentação técnica.
