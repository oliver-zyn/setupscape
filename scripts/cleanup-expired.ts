/**
 * Apaga de fato o que venceu: setups sem dono depois dos 7 dias (e a imagem da prévia deles), tokens de login e
 * sessões vencidos. O site só deixa de mostrá-los; este script deve ser agendado no servidor, por exemplo com cron:
 *
 *   0 4 * * * cd /caminho/do/setupscape && npm run limpar:expirados
 *
 * Sai com código 1 se algum repositório falhar (os outros são limpos mesmo assim), para o agendador acusar o erro.
 * Usa as fábricas do site (src/lib/server/repositories.ts) com a DATA_DIR do ambiente ou, sem ela, a do .env.local.
 * Roda com scripts/tsconfig.server.json, que resolve o import "server-only".
 */
import { existsSync } from "node:fs";
import path from "node:path";
import { cleanupExpired, reportCleanup } from "../src/lib/server/cleanup";
import {
  getLoginTokenRepository,
  getSessionRepository,
  getSetupImageStore,
  getSetupRepository,
} from "../src/lib/server/repositories";
import { PROJECT_ROOT } from "./paths";

/** Como no Next, o que já está no ambiente vale mais que o .env.local. */
function loadLocalEnv(): void {
  const file = path.join(PROJECT_ROOT, ".env.local");
  if (existsSync(file)) process.loadEnvFile(file);
}

async function main(): Promise<number> {
  // As fábricas resolvem DATA_DIR a partir do diretório atual, como o next dev.
  process.chdir(PROJECT_ROOT);
  loadLocalEnv();
  const agora = new Date();
  console.log(`Limpando o que venceu até ${agora.toISOString()}.`);
  const results = await cleanupExpired(
    {
      setups: getSetupRepository(),
      setupImages: getSetupImageStore(),
      loginTokens: getLoginTokenRepository(),
      sessions: getSessionRepository(),
    },
    agora,
  );
  return reportCleanup(results, console);
}

main().then(
  (code) => {
    process.exitCode = code;
  },
  (error: unknown) => {
    console.error(`Erro: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  },
);
