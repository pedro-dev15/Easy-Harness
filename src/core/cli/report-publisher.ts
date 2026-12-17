import {
  cp,
  lstat,
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  realpath,
  rename,
  rm,
  stat,
  writeFile,
} from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { isAbsolute, join, relative, resolve, sep } from "node:path";

export type ReportOutput = readonly [name: string, content: string];

interface PublisherOperations {
  writeFile(path: string, content: string): Promise<void>;
  rename(source: string, destination: string): Promise<void>;
}

export interface PublisherOverrides {
  writeFile?: PublisherOperations["writeFile"];
  rename?: PublisherOperations["rename"];
}

const reportNames = new Set([
  "scan.json",
  "scan.md",
  "analysis.json",
  "analysis.md",
  "full-analysis.md",
  "improvement-plan.json",
  "improvement-plan.md",
]);

function isNodeError(error: unknown): error is NodeJS.ErrnoException {
  return error instanceof Error && "code" in error;
}

function isInside(root: string, target: string): boolean {
  const rel = relative(root, target);
  return rel === "" || (!rel.startsWith(`..${sep}`) && rel !== ".." && !isAbsolute(rel));
}

function validateOutputName(name: string): void {
  if (
    !name ||
    name === "." ||
    name === ".." ||
    name.includes("/") ||
    name.includes("\\") ||
    isAbsolute(name) ||
    !reportNames.has(name)
  ) {
    throw new Error(`Nome de relatório inválido: '${name}'.`);
  }
}

async function ensureDirectory(path: string, label: string): Promise<string> {
  let info;
  try {
    info = await lstat(path);
  } catch (error) {
    if (!isNodeError(error) || error.code !== "ENOENT") throw error;
    await mkdir(path);
    info = await lstat(path);
  }
  if (info.isSymbolicLink()) throw new Error(`${label} é um link simbólico; isso não é permitido.`);
  if (!info.isDirectory()) throw new Error(`${label} não é um diretório.`);
  return realpath(path);
}

async function resolveSafeRoot(rootPath: string): Promise<string> {
  const resolved = resolve(rootPath);
  const real = await realpath(resolved);
  if (!(await stat(real)).isDirectory()) throw new Error("A raiz informada não é um diretório.");
  return real;
}

async function resolveReportPaths(rootPath: string): Promise<{ root: string; ai: string; reports: string; reportsExists: boolean }> {
  const root = await resolveSafeRoot(rootPath);
  const ai = await ensureDirectory(join(root, ".ai"), "O diretório .ai");
  if (!isInside(root, ai)) throw new Error("O diretório .ai escapou da raiz do repositório.");
  const reportsPath = join(ai, "reports");
  let reportsExists = true;
  try {
    const info = await lstat(reportsPath);
    if (info.isSymbolicLink()) throw new Error("O diretório .ai/reports é um link simbólico; isso não é permitido.");
    if (!info.isDirectory()) throw new Error("O caminho .ai/reports não é um diretório.");
    const realReports = await realpath(reportsPath);
    if (!isInside(root, realReports)) throw new Error("O diretório .ai/reports escapou da raiz do repositório.");
  } catch (error) {
    if (!isNodeError(error) || error.code !== "ENOENT") throw error;
    reportsExists = false;
  }
  return { root, ai, reports: reportsPath, reportsExists };
}

async function copyUnknownEntries(
  reports: string,
  stage: string,
  outputNames: ReadonlySet<string>,
): Promise<void> {
  const entries = await readdir(reports, { withFileTypes: true });
  for (const entry of entries) {
    if (outputNames.has(entry.name)) continue;
    await cp(join(reports, entry.name), join(stage, entry.name), {
      recursive: true,
      dereference: false,
      errorOnExist: true,
      force: false,
    });
  }
}

async function prepareStage(
  root: string,
  ai: string,
  reports: string,
  reportsExists: boolean,
  outputs: ReportOutput[],
  operations: PublisherOperations,
): Promise<string> {
  const stage = await mkdtemp(join(ai, ".reports-stage-"));
  try {
    const realStage = await realpath(stage);
    if (!isInside(root, realStage)) throw new Error("O diretório temporário escapou da raiz do repositório.");
    if (reportsExists) {
      await revalidateBeforePublication(root, ai, reports, true);
      await copyUnknownEntries(reports, stage, new Set(outputs.map(([name]) => name)));
    }
    for (const [name, content] of outputs) {
      validateOutputName(name);
      await operations.writeFile(join(stage, name), content);
    }
    for (const [name, content] of outputs) {
      const prepared = await readFile(join(stage, name), "utf8");
      if (prepared !== content) throw new Error(`O relatório preparado '${name}' não corresponde ao conteúdo esperado.`);
    }
    return stage;
  } catch (error) {
    await rm(stage, { recursive: true, force: true });
    throw error;
  }
}

async function revalidateBeforePublication(
  root: string,
  ai: string,
  reports: string,
  expectedExists: boolean,
): Promise<boolean> {
  const currentAi = await ensureDirectory(ai, "O diretório .ai");
  if (currentAi !== ai || !isInside(root, currentAi)) throw new Error("O diretório .ai mudou durante a publicação.");
  try {
    const info = await lstat(reports);
    if (info.isSymbolicLink()) throw new Error("O diretório .ai/reports é um link simbólico; isso não é permitido.");
    if (!info.isDirectory()) throw new Error("O caminho .ai/reports não é um diretório.");
    const realReports = await realpath(reports);
    if (!isInside(root, realReports)) throw new Error("O diretório .ai/reports escapou da raiz do repositório.");
    if (!expectedExists) throw new Error("O diretório .ai/reports foi criado durante a preparação.");
    return true;
  } catch (error) {
    if (!isNodeError(error) || error.code !== "ENOENT") throw error;
    if (expectedExists) {
      throw new Error("O diretório .ai/reports foi removido durante a preparação.", {
        cause: error,
      });
    }
    return false;
  }
}

function backupPath(ai: string): string {
  return join(ai, `.reports-backup-${process.pid}-${randomUUID()}`);
}

export async function publishReportSet(
  rootPath: string,
  outputs: ReportOutput[],
  overrides: PublisherOverrides = {},
): Promise<string> {
  const names = new Set<string>();
  for (const [name] of outputs) {
    validateOutputName(name);
    if (names.has(name)) throw new Error(`Nome de relatório duplicado: '${name}'.`);
    names.add(name);
  }

  const operations: PublisherOperations = {
    writeFile: overrides.writeFile ?? ((path, content) => writeFile(path, content, "utf8")),
    rename: overrides.rename ?? rename,
  };
  const paths = await resolveReportPaths(rootPath);
  const stage = await prepareStage(
    paths.root,
    paths.ai,
    paths.reports,
    paths.reportsExists,
    outputs,
    operations,
  );
  let backup: string | undefined;
  let reportMoved = false;
  let stageMoved = false;
  try {
    const reportsExist = await revalidateBeforePublication(
      paths.root,
      paths.ai,
      paths.reports,
      paths.reportsExists,
    );
    if (reportsExist) {
      backup = backupPath(paths.ai);
      await operations.rename(paths.reports, backup);
      reportMoved = true;
    }
    await operations.rename(stage, paths.reports);
    stageMoved = true;
    if (backup) {
      await rm(backup, { recursive: true, force: true });
      backup = undefined;
    }
  } catch (error) {
    if (reportMoved && !stageMoved && backup) {
      try {
        await operations.rename(backup, paths.reports);
        backup = undefined;
      } catch (rollbackError) {
        throw new Error(
          `Falha na publicação e no rollback: ${error instanceof Error ? error.message : String(error)}; rollback: ${rollbackError instanceof Error ? rollbackError.message : String(rollbackError)}`,
          { cause: rollbackError },
        );
      }
    }
    throw error;
  } finally {
    if (!stageMoved) await rm(stage, { recursive: true, force: true });
  }
  return paths.reports;
}
