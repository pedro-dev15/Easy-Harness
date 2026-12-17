# Limitações dos relatórios

Este documento registra os limites conhecidos do Repository Scanner, do Harness Analyzer, do Improvement Planner e dos relatórios Markdown. Os relatórios devem apresentar essas incertezas sem converter falta de evidência em afirmação de inexistência.

## Coleta do Scanner

- O Scanner coleta principalmente caminhos, nomes, metadados e alguns dados estruturados de manifestos e workflows. Ele não faz uma análise geral do conteúdo dos arquivos.
- A detecção depende das convenções reconhecidas pelo Scanner. Arquivos, ferramentas, linguagens ou estruturas fora dessas convenções podem não ser identificados.
- Erros de acesso, limites de tamanho, profundidade ou quantidade de arquivos podem deixar a varredura parcial. Quando reportados, devem aparecer como limitações da coleta.
- Os módulos são contagens derivadas dos caminhos coletados; não representam uma análise semântica da arquitetura.
- Fatos de Git dependem de o repositório Git estar disponível e acessível. Branch ou quantidade de commits podem não ser identificados.

## Conteúdo e execução não verificados

- O Analyzer usa somente o `ScanResult` recebido. Não relê o repositório nem executa comandos encontrados nele.
- A presença de um script de teste, build, typecheck ou lint não confirma que o comando funcione, passe ou rode em CI.
- A identificação de um workflow não confirma que ele esteja ativo, tenha sido executado ou tenha passado.
- Metadados de documentação não permitem avaliar seu conteúdo, clareza, atualidade ou consistência.
- Arquivos `.env` e variantes são identificados por nome e caminho. Seus valores não são lidos; portanto, sua presença não confirma que contenham segredos.
- `.env.example` é apresentado como modelo de configuração. Outros nomes são classificados apenas como arquivos `.env` ou variantes, sem inferir seu conteúdo.

## Segurança dos relatórios

- A publicação prepara o conjunto em staging e usa troca controlada com backup e rollback. A API do Node.js não oferece troca de diretório atomically equivalente a uma operação de exchange do kernel; leitores externos podem observar uma janela curta sem diretório.
- `.ai` e `.ai/reports` são rejeitados quando são links simbólicos. A revalidação reduz TOCTOU, mas não elimina uma corrida criada por outro processo após a verificação.
- A redação cobre formatos comuns de credenciais. Ela não é um detector universal e não garante que formatos desconhecidos, codificados ou fragmentados sejam reconhecidos.

## Propostas do Improvement Planner

- O Planner usa somente findings e evidências recebidos do Analyzer; não relê o repositório nem executa recomendações.
- Prioridades são qualitativas e combinam severidade, confiança e sinais explícitos de impacto ou complexidade. O Planner não estima esforço ou impacto numericamente.
- Caminhos sugeridos são separados de caminhos observados nas evidências. Uma proposta nunca confirma que um caminho hipotético já existe.
- Finding informativo pode não gerar ação. A ausência de ação fica registrada com sua justificativa no JSON e no Markdown.
- Propostas sobre arquivos `.env` não leem nem expõem valores e não presumem que a presença do arquivo confirme um segredo exposto.
- `execution_readiness: ready` significa que há dados para preparar uma proposta; não é permissão para executar comandos ou gravar alterações.
- O estado `not_found` vale somente para o caminho explicitamente indicado como não encontrado. Caminhos fora das evidências ficam `not_checked`, nunca são inferidos como ausentes.

## Como interpretar ausência e incerteza

| Situação | Interpretação | Como apresentar |
|---|---|---|
| Caminho explicitamente marcado como não encontrado | Ausência confirmada apenas para aquele caminho e naquela coleta | Dizer qual caminho não foi encontrado; não generalizar para o repositório inteiro |
| Campo ou conteúdo não coletado | A análise não recebeu essa informação | Identificar o dado como não coletado |
| Erro ou limite de coleta | A informação pode existir, mas não pôde ser verificada | Relatar o erro ou limite e indicar que a conclusão pode estar incompleta |
| Nenhum fato reconhecido pelo Scanner | A coleta não identificou evidência compatível com suas regras | Dizer “não identificado pelo Scanner”; não afirmar inexistência |

## Dados detalhados e concisão

Os arquivos `scan.json` e `analysis.json` preservam os fatos, findings, metadados e evidências completos. Os relatórios Markdown resumem inventários e evidências para facilitar a leitura; evidências adicionais e detalhes devem ser consultados nos JSON. A compactação do Markdown não deve remover findings relevantes nem alterar os dados coletados.
