# ADR 0001: Publicação controlada dos relatórios

## Contexto

O CLI escrevia cada relatório diretamente em `.ai/reports`. Uma falha no meio do processo podia deixar um conjunto misturado de arquivos novos, antigos ou ausentes. A solução precisa manter os caminhos públicos existentes e funcionar em Windows e Unix sem dependências novas.

## Decisão

Os relatórios são preparados em um diretório temporário controlado dentro de `.ai` e validados antes da publicação. A publicação usa uma troca controlada de diretórios:

1. Preparar e verificar todos os arquivos do conjunto.
2. Preservar arquivos desconhecidos e relatórios conhecidos que não pertencem ao conjunto solicitado.
3. Renomear `.ai/reports` para um diretório de backup.
4. Renomear o staging para `.ai/reports`.
5. Em caso de falha no segundo renome, restaurar o backup.
6. Remover o backup somente depois da publicação bem-sucedida.

## Consequências

- Falhas de preparação não alteram o conjunto anterior.
- Falhas no segundo renome acionam rollback.
- Arquivos desconhecidos não são sobrescritos ou removidos.
- O Node.js não oferece troca de diretórios atomicamente equivalente a `renameat2(RENAME_EXCHANGE)`. Portanto, existe uma janela curta em que o diretório público pode estar ausente durante a troca.
- A estratégia não promete leitura simultânea atômica por processos externos. O conjunto fica completo após a publicação e o rollback preserva o anterior quando possível.
- Se o rollback falhar, o diretório anterior permanece no backup controlado e o staging é removido.
