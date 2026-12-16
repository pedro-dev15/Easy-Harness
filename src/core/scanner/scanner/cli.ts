import { mkdir, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { renderReport, scanRepository } from "./scanner.js";

const root = resolve(process.argv[2] ?? process.cwd());
const result = await scanRepository(root);
const report = renderReport(result);
const outputDirectory = join(root, ".ai", "reports");
await mkdir(outputDirectory, { recursive: true });
await writeFile(join(outputDirectory, "scan.md"), report, "utf8");
console.log(
  `Varredura concluída: ${result.manifests.length} manifestos, ${result.tests.length} evidências de teste, ${result.git.length} fatos Git.`,
);
console.log(`Relatório: ${join(outputDirectory, "scan.md")}`);
