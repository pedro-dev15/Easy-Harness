# Harness Analyzer

`analyzeHarness(scanResult)` recebe o `ScanResult` do Repository Scanner e retorna uma lista estável de `Finding`. A função é determinística, síncrona e somente leitura: não acessa filesystem, não executa comandos e não altera os fatos de entrada.

Cada finding contém `id`, `category`, `severity`, `title`, `description`, `evidence`, `impact`, `confidence`, `recommendation` e `source`. Cada evidência separa a observação feita pelo Scanner da interpretação do Analyzer, e pode apontar um caminho relativo.

As categorias iniciais são `instructions`, `documentation`, `testing`, `validation`, `tooling`, `consistency` e `security`. A severidade descreve impacto; a confiança descreve o suporte dado pelas evidências. Ausência de evidência recebe baixa confiança e não é tratada como confirmação de inexistência.

O Scanner atual fornece caminhos e metadados para documentos, não seus conteúdos. Portanto, o Analyzer não pode avaliar clareza, duplicidade, conflito de instruções, conteúdo de README ou detalhes de arquitetura. Ele declara essa impossibilidade em findings informativos. Não executa comandos de validação; apenas identifica scripts e workflows registrados pelo Scanner.

Exemplo:

```ts
const facts = await scanRepository(repositoryPath);
const findings = analyzeHarness(facts);
```
