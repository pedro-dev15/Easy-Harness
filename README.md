# Harness Engineering Platform

Projeto em estágio de setup inicial para explorar diagnóstico da qualidade de harnesses usados por agentes de programação. As funcionalidades ainda não foram implementadas.

## Requisitos

Node.js 24 ou compatível com as dependências de desenvolvimento; npm.

## Comandos

```bash
npm install
npm run context:update
npm run typecheck
npm run build
npm test
```

Os arquivos relacionados a agentes e IA ficam em `.ai/`: contexto do produto, instruções para agentes, atualizador e hook Git. Ative o hook neste clone com `git config core.hooksPath .ai/hooks`. Após commits que alterem código, testes ou configuração, ele atualiza os inventários factuais em `.ai/PROJECT_CONTEXT.md` e `.ai/AGENT.md`. Decisões de produto e arquitetura continuam exigindo atualização manual.
