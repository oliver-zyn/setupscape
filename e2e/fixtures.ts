import { test as base, expect, type ConsoleMessage } from "@playwright/test";

/**
 * Avisos aceitos no console, com o texto inteiro. O "THREE.Clock" vem do
 * drei/fiber; os outros dois são do próprio Chromium (o SwiftShader avisa da
 * leitura de pixels) e do Next em desenvolvimento (CSS de /_next/static/
 * pré-carregado), não do código do site.
 */
const ACCEPTED_WARNINGS = [
  /^THREE\.Clock: This module has been deprecated\. Please use THREE\.Timer instead\.$/,
  /^\[\.WebGL-0x[0-9a-f]+\]GL Driver Message \(OpenGL, Performance, GL_CLOSE_PATH_NV, High\): GPU stall due to ReadPixels(?: \(this message will no longer repeat\))?$/,
  /^The resource http:\/\/localhost:\d+\/_next\/static\/\S+ was preloaded using link preload but not used within a few seconds from the window's load event\. Please make sure it has an appropriate `as` value and it is preloaded intentionally\.$/,
];

function formatConsoleMessage(message: ConsoleMessage): string {
  const where = message.location().url;
  return `[${message.type()}] ${message.text()}${where ? ` (${where})` : ""}`;
}

/**
 * O botão das ferramentas do Next em desenvolvimento fica preso ao canto de
 * baixo, à esquerda, por cima do primeiro grupo da doca no celular. Os
 * testes o escondem (em produção, ele nem existe).
 */
const HIDE_NEXT_DEV_TOOLS = "nextjs-portal { display: none !important; }";

/**
 * `test` com uma guarda automática: cada teste falha se a página mostrar um
 * erro no console, uma exceção sem tratamento ou um aviso fora da lista acima.
 * E, também automático, sem o botão das ferramentas do Next por cima da página.
 */
export const test = base.extend<{ consoleGuard: void; hideNextDevTools: void }>({
  hideNextDevTools: [
    async ({ page }, use) => {
      await page.addInitScript((css) => {
        const add = () => {
          const style = document.createElement("style");
          style.textContent = css;
          document.head.append(style);
        };
        if (document.head) add();
        else document.addEventListener("DOMContentLoaded", add, { once: true });
      }, HIDE_NEXT_DEV_TOOLS);
      await use();
    },
    { auto: true },
  ],
  consoleGuard: [
    async ({ page }, use) => {
      const problems: string[] = [];
      page.on("console", (message) => {
        const type = message.type();
        if (type === "error") problems.push(formatConsoleMessage(message));
        if (type === "warning" && !ACCEPTED_WARNINGS.some((rule) => rule.test(message.text()))) {
          problems.push(formatConsoleMessage(message));
        }
      });
      page.on("pageerror", (error) => problems.push(`[pageerror] ${error.message}`));
      await use();
      expect(problems, "erros ou avisos no console do navegador").toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };
