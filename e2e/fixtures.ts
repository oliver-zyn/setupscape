import { randomBytes } from "node:crypto";
import { test as base, expect, type ConsoleMessage } from "@playwright/test";

/**
 * Avisos aceitos no console, com o texto inteiro: o "THREE.Clock" vem do drei/fiber, os outros do Chromium
 * (o SwiftShader avisa da leitura de pixels) e do Next em desenvolvimento, não do código do site.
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

/** O botão das ferramentas do Next (só em desenvolvimento) fica por cima da doca no celular: os testes o escondem. */
const HIDE_NEXT_DEV_TOOLS = "nextjs-portal { display: none !important; }";

/** Chave da dica da câmera livre (src/store/view-store.ts): com ela, a dica já foi vista. */
export const CAMERA_HINT_KEY = "setupscape:dica-da-camera";

interface Fixtures {
  consoleGuard: void;
  hideNextDevTools: void;
  cameraHint: void;
  cameraHintSeen: boolean;
  clientIp: void;
}

/**
 * `test` que falha com erro, exceção ou aviso fora da lista no console, sem o botão do Next por cima e com a dica da
 * câmera já vista (as capturas não mudam); os testes da dica usam `test.use({ cameraHintSeen: false })`. Cada teste
 * vem de um IP próprio no X-Forwarded-For (o servidor roda com TRUST_PROXY=1), para o limite de links por IP valer
 * por teste, e não para a suíte toda, que salva dezenas de vezes.
 */
export const test = base.extend<Fixtures>({
  clientIp: [
    async ({ context }, use) => {
      const [a, b, c] = randomBytes(3);
      await context.setExtraHTTPHeaders({ "x-forwarded-for": `10.${a}.${b}.${c}` });
      await use();
    },
    { auto: true },
  ],
  cameraHintSeen: [true, { option: true }],
  cameraHint: [
    async ({ context, cameraHintSeen }, use) => {
      if (cameraHintSeen) {
        await context.addInitScript((key) => {
          try {
            window.localStorage.setItem(key, "vista");
          } catch {
            // Sem armazenamento (about:blank): a dica não importa ali.
          }
        }, CAMERA_HINT_KEY);
      }
      await use();
    },
    { auto: true },
  ],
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
