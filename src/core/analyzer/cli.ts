import { runCli } from "../cli/cli.js";

runCli("analyze").catch(error => { console.error(`Falha na CLI do Analyzer: ${error instanceof Error ? error.message : String(error)}`); process.exitCode = 1; });
