import { defineConfig } from "@playwright/test";

/** Porta do servidor dos testes (E2E_PORT, padrão 3210). */
export const PORT = Number(process.env.E2E_PORT ?? 3210);
export const BASE_URL = `http://localhost:${PORT}`;

/**
 * Testes de ponta a ponta (pasta `e2e/`), só no Chromium: um projeto de
 * computador e um de celular com toque. Se o servidor da porta já estiver de
 * pé, ele é reaproveitado e nunca é encerrado pelos testes. Antes dos testes,
 * o global-setup grava as vitrines que faltam (npm run seed:vitrines). Aqui o
 * servidor é o `next dev`; `playwright.prod.config.ts` (npm run test:e2e:prod)
 * roda os mesmos testes contra o build de produção. TRUST_PROXY=1 faz o
 * servidor ler o IP que cada teste manda (e2e/fixtures.ts); um servidor
 * reaproveitado sem ela junta todos os testes no limite de links de um IP.
 */
export default defineConfig({
  testDir: "e2e",
  globalSetup: "./e2e/global-setup.ts",
  // O WebGL roda no processador (SwiftShader): a CPU é o limite. Um quarto dos
  // núcleos lógicos: numa máquina de 8 núcleos (16 lógicos), dá 4, o ponto bom
  // medido (6 já é mais lento que 4); numa de 8 lógicos, 2.
  workers: process.env.CI ? 1 : "25%",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  timeout: 90_000,
  expect: {
    timeout: 15_000,
    // O SwiftShader varia alguns pixels entre execuções: até 2% de diferença.
    toHaveScreenshot: { maxDiffPixelRatio: 0.02 },
  },
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: BASE_URL,
    browserName: "chromium",
    locale: "pt-BR",
    timezoneId: "America/Sao_Paulo",
    colorScheme: "light",
    // Na falha: ações, console, rede e a tira de prints. Sem os snapshots do DOM,
    // que custam ~6% da suíte e não mostram o canvas da cena (o contexto do erro
    // ainda traz a árvore acessível da página).
    trace: { mode: "retain-on-failure", snapshots: false },
    screenshot: "only-on-failure",
  },
  projects: [
    {
      name: "desktop",
      use: { viewport: { width: 1280, height: 800 } },
    },
    {
      name: "celular",
      use: {
        viewport: { width: 390, height: 844 },
        hasTouch: true,
        isMobile: true,
        deviceScaleFactor: 2,
      },
    },
  ],
  webServer: {
    command: `npx next dev -p ${PORT}`,
    url: BASE_URL,
    reuseExistingServer: true,
    timeout: 180_000,
    // Vazia, o .env.local não a preenche: o servidor grava em arquivo, onde o seed:vitrines põe as vitrines.
    env: { DATABASE_URL: "", TRUST_PROXY: "1" },
  },
});
