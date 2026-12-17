/**
 * Gera as miniaturas da galeria de setups prontos em public/setups-prontos:
 * uma por setup pronto (`<id>.webp`) e a do quarto vazio (`vazio.webp`),
 * 480 × 300, como o editor mostra cada um no modo de visualização (a vista
 * 3/4, a luz do setup e nada da interface por cima).
 *
 * Precisa do app rodando (npm run dev ou npm start): abre o editor num
 * navegador limpo, em que a galeria abre sozinha, escolhe o setup nela,
 * entra no modo de visualização, espera a cena parar de mudar e fotografa o
 * canvas. O WebP sai do próprio navegador, sem dependência nova.
 *
 * Uso: node scripts/miniaturas-setups-prontos.mjs [endereço do app]
 * (padrão: http://localhost:3000). Rode de novo quando um setup pronto ou o
 * visual da cena mudar, e confira as imagens antes de gravar.
 */
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

/** A raiz do projeto pela posição deste arquivo, não pelo diretório de onde o comando foi chamado. */
const PROJECT_ROOT = path.resolve(fileURLToPath(new URL(".", import.meta.url)), "..");

const BASE_URL = process.argv[2] ?? "http://localhost:3000";
const OUT_DIR = path.join(PROJECT_ROOT, "public", "setups-prontos");
const EMPTY_ID = "vazio";
const SIZE = { width: 480, height: 300 };
/** A janela tem o dobro da miniatura: a cena desenha mais detalhe e o WebP reduz. */
const VIEWPORT = { width: SIZE.width * 2, height: SIZE.height * 2 };
const QUALITY = 0.82;
/** Quanto esperar a cena parar de mudar (modelos e texturas carregando) antes de fotografar mesmo assim. */
const SETTLE_TIMEOUT_MS = 30_000;
const SETTLE_STEP_MS = 600;

async function openEditor(browser) {
  const context = await browser.newContext({
    viewport: VIEWPORT,
    deviceScaleFactor: 1,
    locale: "pt-BR",
    colorScheme: "light",
    reducedMotion: "reduce",
  });
  await context.addInitScript(() => localStorage.setItem("setupscape:qualidade-da-cena", "high"));
  const page = await context.newPage();
  await page.goto(BASE_URL);
  // O botão das ferramentas do Next, em desenvolvimento, fica por cima da cena.
  await page.addStyleTag({ content: "nextjs-portal { display: none !important; }" });
  const gallery = page.getByRole("dialog", { name: "Comece por um setup pronto" });
  await gallery.waitFor({ timeout: 60_000 });
  return { context, page, gallery };
}

/** Os ids dos setups prontos (o nome de cada arquivo), na ordem da galeria. */
async function listPresets(browser) {
  const { context, gallery } = await openEditor(browser);
  const presets = await gallery
    .locator("[data-preset]")
    .evaluateAll((tiles) => tiles.map((tile) => tile.dataset.preset));
  await context.close();
  return presets;
}

/** Entra no modo de visualização e tira o botão "Editar" da foto. */
async function enterViewMode(page) {
  await page.getByRole("button", { name: "Visualizar" }).click();
  const edit = page.getByRole("button", { name: "Editar" });
  await edit.waitFor();
  await edit.evaluate((button) => {
    button.style.visibility = "hidden";
  });
}

/** Fotografa o canvas até duas fotos seguidas saírem iguais (ou o tempo acabar). */
async function settledShot(page) {
  const canvas = page.getByRole("region", { name: "Cena 3D do setup" }).locator("canvas");
  await canvas.waitFor({ timeout: 60_000 });
  const deadline = Date.now() + SETTLE_TIMEOUT_MS;
  let previous = await canvas.screenshot();
  while (Date.now() < deadline) {
    await page.waitForTimeout(SETTLE_STEP_MS);
    const current = await canvas.screenshot();
    if (current.equals(previous)) return current;
    previous = current;
  }
  console.warn("  a cena não parou de mudar; vai a última foto");
  return previous;
}

/** Reduz a foto para a miniatura (cobrindo o quadro, centrada) e a codifica em WebP. */
async function toWebp(page, png) {
  const base64 = await page.evaluate(
    async ([data, size, quality]) => {
      const bytes = Uint8Array.from(atob(data), (char) => char.charCodeAt(0));
      const bitmap = await createImageBitmap(new Blob([bytes], { type: "image/png" }));
      const scale = Math.max(size.width / bitmap.width, size.height / bitmap.height);
      const width = bitmap.width * scale;
      const height = bitmap.height * scale;
      const canvas = new OffscreenCanvas(size.width, size.height);
      const context = canvas.getContext("2d");
      if (!context) throw new Error("sem contexto 2D");
      context.imageSmoothingQuality = "high";
      context.drawImage(bitmap, (size.width - width) / 2, (size.height - height) / 2, width, height);
      const blob = await canvas.convertToBlob({ type: "image/webp", quality });
      if (blob.type !== "image/webp") throw new Error(`o navegador gerou ${blob.type}, não WebP`);
      const buffer = new Uint8Array(await blob.arrayBuffer());
      let binary = "";
      for (const byte of buffer) binary += String.fromCharCode(byte);
      return btoa(binary);
    },
    [png.toString("base64"), SIZE, QUALITY],
  );
  return Buffer.from(base64, "base64");
}

async function capture(browser, id, choose) {
  const { context, page, gallery } = await openEditor(browser);
  await choose(gallery);
  await gallery.waitFor({ state: "hidden" });
  await enterViewMode(page);
  const webp = await toWebp(page, await settledShot(page));
  const file = path.join(OUT_DIR, `${id}.webp`);
  await writeFile(file, webp);
  console.log(`  ${path.relative(PROJECT_ROOT, file)} (${Math.round(webp.length / 1024)} kB)`);
  await context.close();
}

async function main() {
  await mkdir(OUT_DIR, { recursive: true });
  const browser = await chromium.launch({ args: ["--ignore-gpu-blocklist"] });
  try {
    const presets = await listPresets(browser);
    if (presets.length === 0) throw new Error("a galeria não mostrou nenhum setup pronto");
    console.log(`${presets.length} setups prontos e o quarto vazio, de ${BASE_URL}:`);
    await capture(browser, EMPTY_ID, (gallery) =>
      gallery.getByRole("button", { name: /^Montar do zero/ }).click(),
    );
    for (const id of presets) {
      await capture(browser, id, (gallery) => gallery.locator(`[data-preset="${id}"]`).click());
    }
  } finally {
    await browser.close();
  }
}

await main();
