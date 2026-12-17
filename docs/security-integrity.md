# Segurança e integridade

## Publicação dos relatórios

Todos os modos do CLI usam o mesmo publicador. O conjunto solicitado é preparado em `.ai/.reports-stage-*`, dentro da raiz real do repositório. Cada arquivo é escrito e relido para confirmar o conteúdo esperado antes da publicação.

O publicador preserva:

- arquivos desconhecidos presentes em `.ai/reports`;
- arquivos conhecidos do Easy Harness que não fazem parte do conjunto solicitado.

Arquivos do conjunto solicitado são substituídos somente após a preparação completa. A publicação usa troca controlada de diretório com backup e rollback. Se o segundo renome falhar, o diretório anterior é restaurado. Temporários são removidos após falhas.

### Limitações da publicação

A API de filesystem do Node.js não oferece uma troca de diretórios atomicamente equivalente a uma operação de exchange no kernel. Há uma janela curta entre o renome do diretório anterior e o renome do staging. Processos que observarem o diretório nesse intervalo podem vê-lo ausente. A implementação não afirma leitura simultânea atômica; ela evita conjunto incompleto após falhas e faz rollback quando possível.

## Caminhos e links simbólicos

O publicador resolve a raiz real com `realpath`, valida containment com caminhos normalizados e aceita somente nomes de relatório conhecidos e sem separadores. `.ai` e `.ai/reports` devem ser diretórios reais, não links simbólicos.

Antes da publicação, os componentes são revalidados. Essa revalidação reduz condições de TOCTOU, mas não elimina totalmente a corrida entre verificação e escrita. O Node.js usado pelo projeto não oferece uma API de diretório com `openat`/`O_NOFOLLOW` portátil para toda a sequência. Um processo externo pode substituir um componente após a verificação.

O publicador não segue links simbólicos ao copiar entradas desconhecidas: eles são copiados como links, sem resolver o destino. O conteúdo desses links não é usado para escrever fora da raiz.

## Redação de segredos

O Scanner aplica redação a valores e evidências antes de montar os fatos. A política cobre, de forma conservadora:

- Bearer tokens e JWT;
- blocos de chaves privadas;
- credenciais AWS;
- cookies e tokens de sessão;
- URIs com usuário e senha;
- tokens com prefixos conhecidos;
- credenciais em scripts npm;
- credenciais em comandos de workflows;
- nomes comuns de variável sensível.

A redação preserva estrutura útil, como o tipo do dado, caminho, categoria e origem, quando isso não expõe o valor original. O Scanner não lê conteúdo de arquivos `.env`.

### Limitações da redação

Não existe detector universal de segredos. Formatos desconhecidos, codificados ou fragmentados podem escapar. A proteção é conservadora, mas não deve ser tratada como garantia absoluta. Quando uma evidência não puder ser redigida com segurança, o Scanner deve omitir o dado desnecessário em vez de persistir o valor.
