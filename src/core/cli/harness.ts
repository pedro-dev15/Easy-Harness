import { runCli } from "./cli.js";

runCli("harness").catch(error => {
  console.error(`Falha no pipeline integrado: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
});
