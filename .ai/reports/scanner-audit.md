# Auditoria do Repository Scanner

Data: 2026-12-16

## Veredito

**APROVADO COM RESSALVAS.** A auditoria encontrou e corrigiu defeitos reproduzíveis. Os fluxos de erro para negação de leitura no Windows são cobertos por teste de ACL NTFS real e a suíte completa está passando. Permanecem limites de escopo na interpretação de manifests e na semântica do `.gitignore`, documentados abaixo.

## Problemas encontrados e correções

- O mapa de frameworks herdava propriedades de `Object.prototype`. Uma dependência npm com nome `constructor`, `toString` ou `__proto__` poderia ser tratada indevidamente como framework. A consulta agora exige uma chave própria do mapa; há teste de regressão.
- Ao ultrapassar `maxFiles`, o scanner emitia o mesmo erro para cada arquivo excedente. Agora emite um único diagnóstico; o teste de limites verifica a cardinalidade.
- A leitura de workflows de CI podia lançar erro e interromper a varredura. Falhas agora são registradas em `errors` com o caminho, e a varredura continua.
- Falhas ao abrir `.gitignore` eram ignoradas como se o arquivo fosse opcional. `ENOENT` continua sendo opcional; outros erros são registrados em `errors`.
- Erros de `stat` nos candidatos de documentação eram apresentados como “não encontrado”. Agora apenas `ENOENT` recebe esse rótulo; os demais erros aparecem em `errors`.

## ACL NTFS e permissões

O teste Windows cria um fixture em diretório temporário, aplica `icacls /deny *<SID-do-usuário>:(R)` a `package.json`, `.gitignore` e ao workflow de CI e comprova a falha de `readFile` (`EACCES` ou `EPERM`). O scanner registra os caminhos em `errors`, mantém a evidência do manifesto, analisa `readable.ts` e termina normalmente. Em `finally`, remove as ACEs de negação; o teste confirma que a leitura de `package.json` voltou a funcionar. O fixture é removido pelo cleanup da suíte. Nenhuma ACL fora do fixture foi alterada.

## Segurança e comportamento

- `scanRepository` não grava arquivos nem executa scripts do repositório. O teste existente confirma que a API não cria o relatório em `.ai/reports`.
- O CLI `npm run scan` grava intencionalmente o relatório em `<raiz>/.ai/reports/scan.md`; esse efeito é explícito na interface CLI.
- `.env*` é identificado sem leitura do conteúdo; diretórios como `node_modules`, `dist`, `coverage` e `.git` são excluídos; links simbólicos não são seguidos.
- A caminhada registra falhas de acesso e limita profundidade, quantidade de arquivos e tamanho por arquivo.

## Testes e desempenho

- `npm test`: passou, 14 testes. Inclui o teste NTFS real no Windows; em outros sistemas esse caso é ignorado por plataforma.
- `npm run typecheck`: passou.
- `npm run build`: passou.
- Ensaio isolado: 3.000 arquivos em diretório temporário, opção `maxFiles: 1000`; 220 ms, exatamente um erro de limite. O fixture foi removido após a medição.

## Limitações

- Inventário de dependências interpretado para campos npm em `package.json`; outros manifests são reconhecidos, mas não têm suas dependências analisadas.
- Frameworks vêm de uma lista explícita de dependências npm, sem inferência de dependências transitivas.
- O parser de `.gitignore` é próprio e cobre os casos testados, mas não reproduz integralmente a semântica do Git para padrões ancorados, escapes e re inclusão.
- O limite de arquivos limita entradas analisadas, mas o scanner ainda percorre as entradas restantes do diretório para concluir a enumeração.
- O teste de ACL NTFS só roda no Windows; plataformas sem NTFS não validam esse comportamento.
