# Inventário factual do repositório

Raiz: `C:\Users\Pedro\Desktop\-\programação\Easy-Harness`

## 1. Stack e linguagens

- JavaScript — evidência: `.ai/scripts/update-project-context.mjs` _(fonte: path)_
- JavaScript — evidência: `eslint.config.mjs` _(fonte: path)_
- TypeScript — evidência: `src/core/scanner/scanner/cli.ts` _(fonte: path)_
- TypeScript — evidência: `src/core/scanner/scanner/scanner.ts` _(fonte: path)_
- TypeScript — evidência: `tests/scanner/scanner.test.ts` _(fonte: path)_
- package.json — evidência: `package.json` _(fonte: path)_
- tsconfig.json — evidência: `tsconfig.json` _(fonte: path)_

## 2. Gerenciadores de pacotes e lockfiles

- npm — evidência: `package-lock.json` _(fonte: path)_

## 3. Scripts npm

- {"name":"build","command":"tsc"} — evidência: `package.json` _(fonte: config)_
- {"name":"typecheck","command":"tsc --noEmit"} — evidência: `package.json` _(fonte: config)_
- {"name":"test","command":"vitest run"} — evidência: `package.json` _(fonte: config)_
- {"name":"lint","command":"eslint src tests --fix"} — evidência: `package.json` _(fonte: config)_
- {"name":"scan","command":"tsx src/core/scanner/scanner/cli.ts"} — evidência: `package.json` _(fonte: config)_
- {"name":"context:update","command":"node .ai/scripts/update-project-context.mjs"} — evidência: `package.json` _(fonte: config)_

## 4. Pontos de entrada

- não encontrado

## 5. Testes

- tests/scanner/scanner.test.ts _(fonte: path)_

## 6. Qualidade e validação

- eslint.config.mjs _(fonte: path)_
- tsconfig.json _(fonte: path)_

## 7. Documentação de agentes

- AGENTS.md: não encontrado _(fonte: path)_
- CLAUDE.md: não encontrado _(fonte: path)_
- .cursor/rules: não encontrado _(fonte: path)_
- .github/copilot-instructions.md: não encontrado _(fonte: path)_
- README.md (823 bytes) _(fonte: path)_
- docs/ (0 arquivos) _(fonte: path)_

## Registro de arquivos .env*

- não encontrado

## 8. Hooks

- core.hooksPath: não encontrado _(fonte: git)_
- .ai/hooks/post-commit _(fonte: path)_

## 9. Mapa de módulos

- src: 0 arquivos _(fonte: path)_
- src/core/scanner/scanner: 2 arquivos _(fonte: path)_
- tests: 0 arquivos _(fonte: path)_
- tests/scanner: 1 arquivos _(fonte: path)_
- docs: 0 arquivos _(fonte: path)_

## 10. Git

- Branch: main _(fonte: git)_
- Commits: 3 _(fonte: git)_
- 05525df Add repository scanner and ESLint workflow _(fonte: git)_
- b775be8 Organize AI project context and tooling _(fonte: git)_
- 4118d96 Initial commit _(fonte: git)_

## 11. Frameworks

- Vitest — evidência: `package.json: devDependencies.vitest=^3.2.0` _(fonte: config)_

## 12. Dependências declaradas

- {"name":"@eslint/js","version":"^10.0.1","group":"development","manifest":"package.json"} _(fonte: config)_
- {"name":"@types/node","version":"^24.19.5","group":"development","manifest":"package.json"} _(fonte: config)_
- {"name":"eslint","version":"^10.17.0","group":"development","manifest":"package.json"} _(fonte: config)_
- {"name":"tsx","version":"^4.20.0","group":"development","manifest":"package.json"} _(fonte: config)_
- {"name":"typescript","version":"^5.9.0","group":"development","manifest":"package.json"} _(fonte: config)_
- {"name":"typescript-eslint","version":"^8.76.0","group":"development","manifest":"package.json"} _(fonte: config)_
- {"name":"vitest","version":"^3.2.0","group":"development","manifest":"package.json"} _(fonte: config)_

## 13. Erros e limites

- não encontrado
