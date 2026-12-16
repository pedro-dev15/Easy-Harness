import { runCli } from "../../cli/cli.js";

runCli("scan").catch(error => { console.error(`Falha na CLI do Scanner: ${error instanceof Error ? error.message : String(error)}`); process.exitCode = 1; });
