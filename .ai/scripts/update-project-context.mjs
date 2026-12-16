import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join, relative, sep } from 'node:path';

const root = process.cwd();
const packageJsonText = await readFile(join(root, 'package.json'), 'utf8');
const packageJson = JSON.parse(packageJsonText.replace(/^\uFEFF/, ''));
const ignored = new Set(['.git', 'node_modules', 'dist', 'coverage']);
const files = [];

async function walk(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    if (entry.isDirectory() && ignored.has(entry.name)) continue;
    const absolute = join(directory, entry.name);
    if (entry.isDirectory()) await walk(absolute);
    else files.push(relative(root, absolute).split(sep).join('/'));
  }
}

for (const directory of ['src', 'tests', 'docs']) {
  try {
    await walk(join(root, directory));
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
}

const scripts = Object.entries(packageJson.scripts ?? {})
  .map(([name, command]) => `- \`npm run ${name}\`: \`${command}\``)
  .join('\n') || '- Nenhum script npm configurado.';
const inventory = files.sort().map((file) => `- \`${file}\``).join('\n') || '- Nenhum arquivo em src/, tests/ ou docs/.';
const generated = [
  `Atualizado em: ${new Date().toISOString().slice(0, 10)}`,
  `Versão do projeto: ${packageJson.version}`,
  '',
  '### Scripts npm',
  scripts,
  '',
  '### Arquivos de implementação e documentação',
  inventory,
].join('\n');

const markerPattern = /(<!-- BEGIN GENERATED REPOSITORY STATE -->)[\s\S]*?(<!-- END GENERATED REPOSITORY STATE -->)/;
for (const file of ['.ai/PROJECT_CONTEXT.md', '.ai/AGENT.md']) {
  const current = await readFile(join(root, file), 'utf8');
  if (!markerPattern.test(current)) throw new Error(`Marcadores de estado gerado ausentes em ${file}`);
  const updated = current.replace(markerPattern, `$1\n${generated}\n$2`);
  if (updated !== current) await writeFile(join(root, file), updated, 'utf8');
}
