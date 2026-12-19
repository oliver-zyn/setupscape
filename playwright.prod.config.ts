import { defineConfig } from "@playwright/test";
import base, { BASE_URL, PORT } from "./playwright.config";

/**
 * Os mesmos testes contra o build de produção (`npm run test:e2e:prod`): o
 * servidor faz `next build` e sobe o `next start`, sem a compilação sob
 * demanda e o React de desenvolvimento do `next dev`. O build usa `.next` e o
 * `next dev` usa `.next/dev`, então os dois convivem na mesma pasta. APP_URL
 * aponta para a porta dos testes (os links compartilhados usam ela), e
 * FILE_STORE_IN_PRODUCTION=1 com DATABASE_URL vazia grava os setups em arquivo,
 * como no `next dev`, sem Postgres. Um servidor que já estiver na porta é reaproveitado como
 * está, sem build.
 */
export default defineConfig({
  ...base,
  webServer: {
    command: `npm run build && npx next start -p ${PORT}`,
    url: BASE_URL,
    reuseExistingServer: true,
    // O build inteiro conta dentro deste prazo.
    timeout: 600_000,
    env: { APP_URL: BASE_URL, DATABASE_URL: "", FILE_STORE_IN_PRODUCTION: "1", TRUST_PROXY: "1" },
  },
});
