import { readFile } from "node:fs/promises";
import path from "node:path";
import type { Locator, Page } from "@playwright/test";
import { expect } from "./fixtures";

/** Chaves do navegador e cookie usados pelos controles de vista (src/store/view-store.ts, src/lib/theme). */
export const LIGHTING_KEY = "setupscape:luz-da-cena";
export const QUALITY_KEY = "setupscape:qualidade-da-cena";
export const THEME_COOKIE = "setupscape_tema";

export function sceneRegion(page: Page): Locator {
  return page.getByRole("region", { name: "Cena 3D do setup" });
}

/** Painel esquerdo do editor (aba "Peças" da gaveta no celular): os grupos e as peças. */
export function setupPanel(page: Page): Locator {
  return page.getByRole("complementary", { name: "Painel do setup" });
}

/** Painel direito do editor (aba "Cena" da gaveta no celular): vista, luz, qualidade, mesa e quarto. */
export function scenePanel(page: Page): Locator {
  return page.getByRole("complementary", { name: "Cena", exact: true });
}

export function sceneCanvas(page: Page): Locator {
  return sceneRegion(page).locator("canvas");
}

/**
 * Controles HTML da cena por cima do canvas: no editor, só os marcadores; no
 * /s, nenhum (vista, luz e qualidade ficam no cabeçalho e no painel).
 */
export function sceneControls(page: Page): Locator[] {
  const region = sceneRegion(page);
  return [region.getByRole("button"), region.getByRole("group")];
}

/**
 * Tudo o que fica por cima do canvas, mascarado nas capturas: os controles
 * da cena, a casca do editor (cabeçalho, painéis, rodapé, alça e abas da
 * gaveta), que cobre as bordas do palco da janela inteira, e o botão do Next
 * em desenvolvimento, preso ao canto de baixo da janela.
 */
export function sceneOverlays(page: Page): Locator[] {
  return [
    ...sceneControls(page),
    page.getByRole("banner"),
    page.getByRole("complementary"),
    page.getByRole("contentinfo"),
    page.getByRole("tablist", { name: "Painéis" }),
    drawerHandle(page),
    page.getByRole("button", { name: "Open Next.js Dev Tools" }),
  ];
}

/**
 * Alça da gaveta do celular: no editor, "Abrir painel" ou "Recolher painel";
 * no /s, "Peças", com o estado no `aria-expanded`.
 */
export function drawerHandle(page: Page): Locator {
  return page.getByRole("button", { name: /^((Abrir|Recolher) painel|Peças)$/ });
}

/** Alça "Peças" da gaveta do /s (só no celular; no computador, escondida). */
export function setupDrawerHandle(page: Page): Locator {
  return page.getByRole("button", { name: "Peças", exact: true });
}

/**
 * No celular, abre a gaveta do /s, que começa recolhida a cada visita; no
 * computador (sem a alça), nada. Tenta de novo se o toque chegar antes da
 * hidratação, sem nunca fechar a gaveta já aberta.
 */
export async function openSetupDrawer(page: Page): Promise<void> {
  const handle = setupDrawerHandle(page);
  if (!(await handle.isVisible())) return;
  await expect(async () => {
    if ((await handle.getAttribute("aria-expanded")) === "false") await handle.click();
    await expect(handle).toHaveAttribute("aria-expanded", "true", { timeout: 2_000 });
  }).toPass();
}

/**
 * Põe à mostra o painel de peças ou o da cena: no celular, toca a aba da
 * gaveta (que abre junto); no computador, mostra os painéis se estiverem
 * escondidos.
 */
export async function openPanel(page: Page, tab: "Peças" | "Cena"): Promise<Locator> {
  const panel = tab === "Peças" ? setupPanel(page) : scenePanel(page);
  const tabButton = page.getByRole("tab", { name: tab, exact: true });
  if (await tabButton.isVisible()) {
    await tabButton.click();
  } else {
    const show = page.getByRole("button", { name: "Mostrar painéis" });
    if (await show.isVisible()) await show.click();
  }
  await expect(panel).toBeVisible();
  return panel;
}

/**
 * Escolhe a vista da câmera no editor: no painel da cena ou, com os painéis
 * escondidos, no cabeçalho (só um dos dois está à mostra).
 */
export async function chooseCameraView(page: Page, name: "Frente" | "3/4 (três quartos)"): Promise<void> {
  const option = page
    .getByRole("group", { name: "Vista", exact: true })
    .getByRole("radio", { name, exact: true });
  await option.check();
  await expect(option).toBeChecked();
}

/** "Salvar e compartilhar" do cabeçalho: abre o popover, põe o título (se houver) e cria o link. */
export async function saveSetup(page: Page, options: { title?: string } = {}): Promise<void> {
  await page.getByRole("button", { name: "Salvar e compartilhar" }).click();
  const dialog = page.getByRole("dialog", { name: "Salvar e compartilhar" });
  await expect(dialog).toBeVisible();
  if (options.title !== undefined) await dialog.getByLabel("Título (opcional)").fill(options.title);
  await dialog.getByRole("button", { name: "Criar link" }).click();
}

export interface CanvasStats {
  /** Cores diferentes, com 4 bits por canal. */
  distinct: number;
  /** Fração dos pixels na cor mais comum. */
  dominantShare: number;
  /** Luminância média de 0 a 255. */
  meanLuma: number;
  /** Fração dos pixels em cada uma das 8 faixas de luminância. */
  lumaHistogram: number[];
}

/**
 * Lê os pixels do canvas por uma captura do elemento (o WebGL da cena não
 * guarda o quadro, então `toDataURL` sairia em branco) e resume as cores.
 * A decodificação do PNG é feita pelo próprio navegador.
 */
export async function canvasStats(page: Page): Promise<CanvasStats> {
  const png = await sceneCanvas(page).screenshot({ mask: sceneOverlays(page) });
  return page.evaluate(async (base64) => {
    const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
    const bitmap = await createImageBitmap(new Blob([bytes], { type: "image/png" }));
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const context = canvas.getContext("2d");
    if (!context) throw new Error("sem contexto 2D");
    context.drawImage(bitmap, 0, 0);
    const { data } = context.getImageData(0, 0, bitmap.width, bitmap.height);
    const counts = new Map<number, number>();
    const histogram = new Array<number>(8).fill(0);
    let lumaSum = 0;
    const total = data.length / 4;
    for (let i = 0; i < data.length; i += 4) {
      const r = data[i]!;
      const g = data[i + 1]!;
      const b = data[i + 2]!;
      const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
      counts.set(key, (counts.get(key) ?? 0) + 1);
      const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      lumaSum += luma;
      histogram[Math.min(7, Math.floor(luma / 32))]! += 1;
    }
    return {
      distinct: counts.size,
      dominantShare: Math.max(...counts.values()) / total,
      meanLuma: lumaSum / total,
      lumaHistogram: histogram.map((count) => count / total),
    };
  }, png.toString("base64"));
}

/** Pixels (r, g, b de 0 a 255) das linhas junto às bordas do canvas, de fora a fora. */
export interface CanvasEdges {
  top: number[][];
  right: number[][];
  bottom: number[][];
  left: number[][];
}

/** Atributo que `hideEditorChrome` põe no que escondeu, para mostrar de volta. */
const HIDDEN_BY_TEST = "data-e2e-escondido";

/** A vinheta do palco, por cima do canvas (decoração, sem papel acessível). */
export function stageVignette(page: Page): Locator {
  return page.getByTestId("vinheta-do-palco");
}

/**
 * Esconde a casca do editor (cabeçalho, painéis e rodapé) e a vinheta do
 * palco sem mudar o estado dela: a câmera continua deslocada como se ela
 * estivesse lá, e o canvas aparece inteiro, inclusive sob o vidro, com as
 * cores do quarto como o three.js desenhou. Devolve quem mostra de volta.
 */
export async function hideEditorChrome(page: Page): Promise<() => Promise<void>> {
  await page
    .getByRole("banner")
    .or(page.getByRole("complementary"))
    .or(page.getByRole("contentinfo"))
    .or(stageVignette(page))
    .evaluateAll((elements, attribute) => {
      for (const element of elements as HTMLElement[]) {
        element.setAttribute(attribute, "");
        element.style.visibility = "hidden";
      }
    }, HIDDEN_BY_TEST);
  return () =>
    page.locator(`[${HIDDEN_BY_TEST}]`).evaluateAll((elements, attribute) => {
      for (const element of elements as HTMLElement[]) {
        element.removeAttribute(attribute);
        element.style.visibility = "";
      }
    }, HIDDEN_BY_TEST);
}

/**
 * Lê as bordas do canvas como em `canvasStats` (os controles da cena saem em
 * magenta), `inset` pixels para dentro e sem os cantos. A casca do editor não
 * é mascarada: esconda-a antes (`hideEditorChrome`).
 */
export async function canvasEdges(page: Page, inset = 2, corner = 16): Promise<CanvasEdges> {
  const png = await sceneCanvas(page).screenshot({ mask: sceneControls(page) });
  return page.evaluate(
    async ([base64, inset, corner]) => {
      const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
      const bitmap = await createImageBitmap(new Blob([bytes], { type: "image/png" }));
      const { width, height } = bitmap;
      const canvas = new OffscreenCanvas(width, height);
      const context = canvas.getContext("2d");
      if (!context) throw new Error("sem contexto 2D");
      context.drawImage(bitmap, 0, 0);
      const { data } = context.getImageData(0, 0, width, height);
      const pixel = (x: number, y: number) => {
        const i = (y * width + x) * 4;
        return [data[i]!, data[i + 1]!, data[i + 2]!];
      };
      const along = (length: number, at: (step: number) => number[]) =>
        Array.from({ length: length - 2 * corner }, (_, step) => at(step + corner));
      return {
        top: along(width, (x) => pixel(x, inset)),
        right: along(height, (y) => pixel(width - 1 - inset, y)),
        bottom: along(width, (x) => pixel(x, height - 1 - inset)),
        left: along(height, (y) => pixel(inset, y)),
      };
    },
    [png.toString("base64"), inset, corner] as const,
  );
}

/** Espera o canvas existir e mostrar uma cena desenhada (muitas cores, nenhuma dominando). */
export async function waitForSceneDrawn(page: Page): Promise<CanvasStats> {
  await expect(sceneCanvas(page)).toBeVisible({ timeout: 45_000 });
  let last: CanvasStats | undefined;
  await expect
    .poll(
      async () => {
        last = await canvasStats(page);
        return last.distinct >= 40 && last.dominantShare < 0.9;
      },
      { message: "o canvas da cena não desenhou nada", timeout: 45_000 },
    )
    .toBe(true);
  return last!;
}

/**
 * O seletor de peça aberto, pelo título ("Escolher monitor", "Adicionar
 * extra"): uma coluna ao lado do painel de peças (no celular, no lugar dele,
 * dentro da gaveta), fora do cartão que o abriu.
 */
export function partPicker(page: Page, title: string): Locator {
  return page.getByRole("region", { name: title, exact: true });
}

/** Primeiro resultado do seletor (peça ou grupo de variantes). */
export function firstResult(picker: Locator): Locator {
  return picker.getByRole("list").first().getByRole("button").first();
}

/** Escolhe o primeiro resultado do seletor; se for um grupo de variantes, a primeira opção. */
async function chooseFirstResult(picker: Locator): Promise<void> {
  const first = firstResult(picker);
  if ((await first.getAttribute("aria-expanded")) === null) {
    await first.click();
    return;
  }
  if ((await first.getAttribute("aria-expanded")) === "false") await first.click();
  await picker.getByRole("list", { name: /^Opções de / }).getByRole("button").first().click();
}

interface PickOptions {
  /** Marcador da cena a clicar antes, como "Adicionar monitor". */
  marker?: string;
  /** Cartão do painel, como "Monitor" ou "Placa de vídeo". */
  card: string;
  /** Texto do botão que abre o seletor (e título dele), como "Escolher monitor". */
  chooser: string;
  /** Texto a buscar; o primeiro resultado precisa contê-lo. */
  query?: string;
}

/** Abaixo desta largura, os painéis viram a gaveta (`BREAKPOINTS.desk` do site). */
const DRAWER_BELOW = 900;

/**
 * Espera o seletor aberto por um clique na cena com o foco dentro: na busca,
 * no computador; no título, na gaveta do celular (o teclado virtual não sobe
 * sobre a cena). Esc fecha de qualquer um dos dois.
 */
export async function expectPickerFromScene(page: Page): Promise<void> {
  const picker = page.getByRole("region").filter({ has: page.getByRole("searchbox") });
  const drawer = (page.viewportSize()?.width ?? DRAWER_BELOW) < DRAWER_BELOW;
  await expect(drawer ? picker.getByRole("heading").first() : picker.getByRole("searchbox")).toBeFocused();
}

/**
 * Escolhe uma peça pelo painel, como uma pessoa faria: marcador, "Escolher",
 * busca no seletor e primeiro resultado. O marcador já abre o seletor da
 * primeira peça do grupo; se a peça é outra (o mouse em "Teclado e mouse"),
 * Esc fecha aquele e o botão do cartão abre o dela. Devolve o nome da peça
 * mostrado no cartão.
 */
export async function pickProduct(page: Page, options: PickOptions): Promise<string> {
  const card = setupPanel(page).getByRole("region", { name: options.card, exact: true });
  const picker = partPicker(page, options.chooser);
  if (options.marker) {
    await sceneRegion(page).getByRole("button", { name: options.marker, exact: true }).click();
    await expectPickerFromScene(page);
    if (!(await picker.isVisible())) {
      await page.keyboard.press("Escape");
      await expect(page.getByRole("searchbox")).toHaveCount(0);
    }
  }
  if (!(await picker.isVisible())) {
    await card.getByRole("button", { name: options.chooser, exact: true }).click();
  }
  if (options.query) {
    await picker.getByRole("searchbox").fill(options.query);
    await expect(firstResult(picker)).toContainText(options.query, { ignoreCase: true });
  } else {
    await expect(firstResult(picker)).toBeVisible();
  }
  await chooseFirstResult(picker);
  await expect(picker).toBeHidden();
  const name = card.getByRole("paragraph").first();
  await expect(name).not.toHaveText("Nenhuma peça escolhida.");
  return (await name.innerText()).trim();
}

/**
 * Abre um grupo pelo marcador da cena e fecha (Esc) o seletor que abre junto:
 * fica o grupo no painel (no celular, o seletor cobria o painel na gaveta).
 */
export async function openGroupByMarker(page: Page, marker: string | RegExp): Promise<void> {
  const name = typeof marker === "string" ? { name: marker, exact: true } : { name: marker };
  await sceneRegion(page).getByRole("button", name).click();
  await expectPickerFromScene(page);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("searchbox")).toHaveCount(0);
}

/** Nomes dos marcadores de slot cheio ("Monitor: LG ..."), na ordem da cena. */
export async function filledMarkerNames(page: Page): Promise<string[]> {
  const names = await sceneRegion(page).getByRole("button").evaluateAll((buttons) =>
    buttons.map((button) => button.getAttribute("aria-label") ?? button.textContent ?? ""),
  );
  return names.filter((name) => /^[^:(]+: /.test(name));
}

/**
 * Pares termo e descrição da lista "Peças do setup" em /s/[slug]. No celular,
 * abre a gaveta antes de ler, como uma pessoa faria.
 */
export async function partsList(page: Page): Promise<string[]> {
  await expect(page.getByRole("heading", { name: "Peças do setup", level: 2 })).toBeVisible();
  await openSetupDrawer(page);
  await expect(page.getByRole("main").getByRole("term").first()).toBeVisible();
  const main = page.getByRole("main");
  return main
    .getByRole("term")
    .or(main.getByRole("definition"))
    .evaluateAll((items) => items.map((item) => `${item.tagName}:${item.textContent?.trim()}`));
}

/** Largura e altura de um PNG lidas do cabeçalho IHDR. */
export async function pngSize(file: string): Promise<{ width: number; height: number }> {
  const bytes = await readFile(file);
  const signature = bytes.subarray(0, 8).toString("hex");
  const firstChunk = bytes.subarray(12, 16).toString("ascii");
  if (signature !== "89504e470d0a1a0a" || firstChunk !== "IHDR") throw new Error(`não é PNG: ${file}`);
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
}

/** Caixa de saída do e-mail de desenvolvimento (src/lib/auth/dev-mail-sender.ts, em DATA_DIR). */
export function mailOutboxFile(): string {
  return path.resolve(process.env.DATA_DIR ?? ".data", "mail-outbox.jsonl");
}

/** Linha da caixa de saída; uma linha gravada pela metade vira `null` e é lida na próxima tentativa. */
function parseOutboxLine(line: string): { para?: string; link?: string } | null {
  try {
    return JSON.parse(line) as { para?: string; link?: string };
  } catch {
    return null;
  }
}

/** Último link mandado para `email` pela caixa de saída, ou `null`. */
export async function readMagicLink(email: string): Promise<string | null> {
  let content: string;
  try {
    content = await readFile(mailOutboxFile(), "utf8");
  } catch {
    return null;
  }
  const links = content
    .split("\n")
    .filter((line) => line.trim() !== "")
    .map(parseOutboxLine)
    .filter((entry) => entry?.para === email && typeof entry.link === "string")
    .map((entry) => entry!.link!);
  return links.at(-1) ?? null;
}
