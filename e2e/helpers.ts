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
 * da cena, a interface do editor (cabeçalho, cartão do grupo, doca, barra da
 * câmera, aviso de desfazer, "Editar"), a do /s (o painel e a alça da
 * gaveta) e o botão do Next em desenvolvimento, preso ao canto da janela.
 */
export function sceneOverlays(page: Page): Locator[] {
  return [
    ...sceneControls(page),
    page.getByRole("banner"),
    groupCard(page),
    groupDock(page),
    cameraBar(page),
    page.getByRole("button", { name: "Editar", exact: true }),
    page.getByRole("complementary"),
    page.getByRole("tablist", { name: "Painéis" }),
    drawerHandle(page),
    page.getByRole("button", { name: "Open Next.js Dev Tools" }),
  ];
}

/** O rótulo do botão e da alça que abrem as peças do /s: "Peças do setup" e a contagem. */
export const SETUP_PARTS_NAME = /^Peças do setup \d+$/;

/**
 * O que abre as peças do /s na tela atual: no computador, o botão do
 * cabeçalho; no celular, a alça da gaveta (o outro fica fora da página).
 */
export function drawerHandle(page: Page): Locator {
  return page.getByRole("button", { name: SETUP_PARTS_NAME });
}

/** A alça "Peças do setup N" da gaveta do /s (só no celular; no computador, escondida). */
export function setupDrawerHandle(page: Page): Locator {
  return page.getByRole("complementary", { name: "Peças do setup" }).getByRole("button", { name: SETUP_PARTS_NAME });
}

/** O botão "Peças do setup N" do cabeçalho do /s (só no computador; no celular, escondido). */
export function setupPartsToggle(page: Page): Locator {
  return page.getByRole("banner").getByRole("button", { name: SETUP_PARTS_NAME });
}

/**
 * Abre as peças do /s, que começam fechadas a cada visita: o painel no
 * computador, a gaveta no celular. Tenta de novo se o clique chegar antes da
 * hidratação, sem nunca fechar o que já está aberto.
 */
export async function openSetupParts(page: Page): Promise<void> {
  const opener = drawerHandle(page);
  await expect(opener).toBeVisible();
  await expect(async () => {
    if ((await opener.getAttribute("aria-expanded")) === "false") await opener.click();
    await expect(opener).toHaveAttribute("aria-expanded", "true", { timeout: 2_000 });
  }).toPass();
}

/** A galeria de setups prontos: "Comece por um setup pronto" na primeira visita, "Setups prontos" depois. */
export function presetGallery(page: Page): Locator {
  return page.getByRole("dialog", { name: /^(Comece por um setup pronto|Setups prontos)$/ });
}

/**
 * Abre o editor (`/` ou outro caminho dele) num navegador sem setup em
 * edição: a galeria de setups prontos abre sozinha e é fechada no "Fechar",
 * como uma pessoa que quer montar do zero. A cena fica vazia e nenhum grupo
 * aberto. Para voltar a um setup em edição, use `page.goto` ou `page.reload`
 * (a galeria não abre).
 */
export async function gotoEditor(page: Page, path = "/"): Promise<void> {
  await page.goto(path);
  const gallery = presetGallery(page);
  await expect(gallery).toBeVisible({ timeout: 30_000 });
  await gallery.getByRole("button", { name: "Fechar", exact: true }).click();
  await expect(gallery).toBeHidden();
}

/**
 * Abre a galeria pelo "Setups prontos" do cabeçalho (no celular, só o
 * ícone, com o mesmo nome) e escolhe um setup pelo nome do cartão.
 */
export async function applyPreset(page: Page, name: string): Promise<void> {
  const gallery = presetGallery(page);
  if (!(await gallery.isVisible())) await page.getByRole("button", { name: "Setups prontos", exact: true }).click();
  await expect(gallery).toBeVisible();
  await gallery.getByRole("button", { name: new RegExp(`^${escapeRegExp(name)}\\b`) }).click();
  await expect(gallery).toBeHidden();
}

/** Os grupos do editor, na ordem da doca. */
export type GroupLabel = "Mesa" | "PC" | "Monitor" | "Periféricos" | "Cadeira" | "Quarto" | "Decoração";

/** A doca dos grupos, embaixo (no celular, na base da tela). */
export function groupDock(page: Page): Locator {
  return page.getByRole("navigation", { name: "Grupos" });
}

/** O botão de um grupo na doca; `aria-expanded` diz se o cartão dele está aberto. */
export function dockButton(page: Page, group: GroupLabel): Locator {
  return groupDock(page).getByRole("button", { name: group, exact: true });
}

/**
 * O cartão do grupo aberto: no computador, flutuando no canto de cima, à
 * esquerda; no celular, a folha que sobe até a metade. O título (nível 2) é
 * o nome do grupo.
 */
export function groupCard(page: Page): Locator {
  return page.getByTestId("cartao-do-grupo").filter({ visible: true });
}

/** Abre um grupo pela doca (se ainda não estiver aberto) e devolve o cartão dele. */
export async function openGroup(page: Page, group: GroupLabel): Promise<Locator> {
  const button = dockButton(page, group);
  await expect(async () => {
    if ((await button.getAttribute("aria-expanded")) !== "true") await button.click();
    await expect(button).toHaveAttribute("aria-expanded", "true", { timeout: 2_000 });
  }).toPass();
  const card = groupCard(page);
  await expect(card.getByRole("heading", { level: 2, name: group, exact: true })).toBeVisible();
  return card;
}

/** Fecha o cartão aberto pelo "Fechar <grupo>" dele. */
export async function closeGroup(page: Page): Promise<void> {
  const card = groupCard(page);
  await card.getByRole("button", { name: /^Fechar / }).click();
  await expect(card).toHaveCount(0);
}

/**
 * Abre um grupo pelo marcador da cena (o detalhe aparece no cartão) e
 * devolve o cartão. `group` é o grupo que o marcador abre.
 */
export async function openGroupByMarker(page: Page, marker: string | RegExp, group: GroupLabel): Promise<Locator> {
  const name = typeof marker === "string" ? { name: marker, exact: true } : { name: marker };
  await sceneRegion(page).getByRole("button", name).click();
  const card = groupCard(page);
  await expect(card.getByRole("heading", { level: 2, name: group, exact: true })).toBeVisible();
  return card;
}

/** A barra da câmera, embaixo da doca: a vista (Frente, 3/4, Por dentro) e a luz (Dia, Noite). */
export function cameraBar(page: Page): Locator {
  return page.getByRole("group", { name: "Câmera", exact: true });
}

export type CameraViewName = "Frente" | "3/4 (três quartos)" | "Por dentro do PC";

/** Um botão da vista na barra da câmera; o escolhido tem `aria-pressed="true"`. */
export function cameraViewButton(page: Page, name: CameraViewName): Locator {
  return cameraBar(page)
    .getByRole("group", { name: "Vista", exact: true })
    .getByRole("button", { name, exact: true });
}

/** Escolhe a vista da câmera na barra e espera o botão dela pressionado. */
export async function chooseCameraView(page: Page, name: CameraViewName): Promise<void> {
  const option = cameraViewButton(page, name);
  await option.click();
  await expect(option).toHaveAttribute("aria-pressed", "true");
}

/** Um botão da luz na barra da câmera ("Dia" ou "Noite"). */
export function lightingButton(page: Page, name: "Dia" | "Noite"): Locator {
  return cameraBar(page)
    .getByRole("group", { name: "Luz", exact: true })
    .getByRole("button", { name, exact: true });
}

/** Escolhe a luz da cena na barra da câmera e espera o botão dela pressionado. */
export async function chooseLighting(page: Page, name: "Dia" | "Noite"): Promise<void> {
  const option = lightingButton(page, name);
  await option.click();
  await expect(option).toHaveAttribute("aria-pressed", "true");
}

/** Entra no modo de visualização pelo "Visualizar" do cabeçalho: só o "Editar" fica. */
export async function enterViewMode(page: Page): Promise<void> {
  await page.getByRole("button", { name: "Visualizar", exact: true }).click();
  await expect(page.getByRole("button", { name: "Editar", exact: true })).toBeVisible();
}

/** Sai do modo de visualização pelo "Editar". */
export async function exitViewMode(page: Page): Promise<void> {
  await page.getByRole("button", { name: "Editar", exact: true }).click();
  await expect(groupDock(page)).toBeVisible();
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
 * Esconde a interface do editor (cabeçalho, cartão, doca, barra da câmera e
 * o "Editar" do modo de visualização; no /s, os painéis) e a vinheta do palco sem mudar o estado dela: a câmera
 * continua deslocada como se ela estivesse lá, e o canvas aparece inteiro,
 * inclusive sob o vidro, com as cores do quarto como o three.js desenhou.
 * Devolve quem mostra de volta.
 */
export async function hideEditorChrome(page: Page): Promise<() => Promise<void>> {
  await page
    .getByRole("banner")
    .or(groupCard(page))
    .or(groupDock(page))
    .or(cameraBar(page))
    .or(page.getByRole("button", { name: "Editar", exact: true }))
    .or(page.getByRole("complementary"))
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
 * Uma peça no cartão do grupo, pelo título: "Gabinete", "Monitor principal",
 * "Segundo monitor", "Teclado", "Mouse", "Tapete de mesa", "Cadeira",
 * "Prateleira"... As peças de dentro do PC e as decorações são linhas que
 * abrem (`row`), não peças.
 */
export function piece(card: Locator, title: string): Locator {
  return card.getByRole("region", { name: title, exact: true });
}

/** O nome da peça, embaixo do título ("Monitor plano de 27\" preto"). */
export function pieceName(pieceRegion: Locator): Locator {
  return pieceRegion.getByRole("paragraph").first();
}

/**
 * Uma opção de um campo pelo rótulo dito inteiro, com o complemento só do
 * leitor de tela ("Tamanho e estilo do gabinete"), e pelo nome dela ("Torre grande").
 */
export function optionRadio(scope: Locator, label: string, option: string): Locator {
  return scope
    .getByRole("radiogroup", { name: label, exact: true })
    .getByRole("radio", { name: option, exact: true });
}

/** Escolhe uma opção de um campo (`optionRadio`) e espera ela marcada. */
export async function chooseOption(scope: Locator, label: string, option: string): Promise<void> {
  const radio = optionRadio(scope, label, option);
  await radio.click();
  await expect(radio).toBeChecked();
}

/** Um interruptor pelo rótulo ("Luz colorida", "Barra de luz"). */
export function switchControl(scope: Locator, label: string): Locator {
  return scope.getByRole("switch", { name: label, exact: true });
}

/** Liga ou desliga um interruptor (`switchControl`) e espera o estado novo. */
export async function setSwitch(scope: Locator, label: string, on: boolean): Promise<void> {
  const control = switchControl(scope, label);
  if ((await control.getAttribute("aria-checked")) !== String(on)) await control.click();
  await expect(control).toHaveAttribute("aria-checked", String(on));
}

/** Abre o "Mais opções" de uma peça (se fechado); o nome dito pode ter um complemento. */
export async function openMoreOptions(scope: Locator): Promise<void> {
  const trigger = scope.getByRole("button", { name: /^Mais opções\b/ }).first();
  if ((await trigger.getAttribute("aria-expanded")) !== "true") await trigger.click();
  await expect(trigger).toHaveAttribute("aria-expanded", "true");
}

/**
 * Uma linha que abre (peça de dentro do PC, decoração), pelo começo do
 * nome: o botão dela diz o nome e o resumo ("Placa-mãe ATX preta"). Só os
 * botões das linhas (no cabeçalho de nível 3 delas), não os de pôr com o
 * mesmo nome em "Adicionar decoração".
 */
export function rowButton(scope: Locator, name: string): Locator {
  return scope
    .getByRole("heading", { level: 3 })
    .getByRole("button", { name: new RegExp(`^${escapeRegExp(name)}\\b`) });
}

/** Abre uma linha (`rowButton`), se fechada. */
export async function openRow(scope: Locator, name: string): Promise<void> {
  const trigger = rowButton(scope, name).first();
  if ((await trigger.getAttribute("aria-expanded")) !== "true") await trigger.click();
  await expect(trigger).toHaveAttribute("aria-expanded", "true");
}

/** O que `addPiece` põe: o grupo, o texto do botão de pôr e a peça que aparece. */
interface AddPieceOptions {
  group: GroupLabel;
  /** O botão que põe a peça: "Adicionar PC", "Adicionar monitor", "Teclado", "Mouse"... */
  add: string;
  /** O título da peça que aparece ("Gabinete", "Monitor principal", "Teclado"). */
  piece: string;
  /** Opções a escolher depois de pôr a peça, pelo rótulo dito: `{ "Tamanho e estilo do gabinete": "Torre grande" }`. */
  options?: Readonly<Record<string, string>>;
}

/**
 * Põe uma peça pelo cartão, como uma pessoa faria: a doca abre o grupo, o
 * botão de pôr põe a peça padrão e as opções a ajustam. Devolve o nome da
 * peça mostrado nela.
 */
export async function addPiece(page: Page, { group, add, piece: title, options = {} }: AddPieceOptions): Promise<string> {
  const card = await openGroup(page, group);
  await card.getByRole("button", { name: add, exact: true }).click();
  const added = piece(card, title);
  await expect(added).toBeVisible();
  for (const [label, option] of Object.entries(options)) await chooseOption(added, label, option);
  return (await pieceName(added).innerText()).trim();
}

/** A lista "Adicionar decoração" do grupo Decoração. */
export function decorationAdder(card: Locator): Locator {
  return card.getByRole("region", { name: /^Adicionar decoração/ });
}

/**
 * Põe uma decoração pelo grupo Decoração: abre o grupo e toca o tipo
 * ("Caneca", "Planta", "Prateleira"...) na lista "Adicionar decoração". A
 * linha dela abre sozinha, com o estilo, o tamanho e o lugar. Devolve o cartão.
 */
export async function addDecoration(page: Page, type: string): Promise<Locator> {
  const card = await openGroup(page, "Decoração");
  await decorationAdder(card).getByRole("button", { name: type, exact: true }).click();
  return card;
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Nomes dos marcadores de slot cheio ("Monitor: Monitor plano de 27\" preto"), na ordem da cena. */
export async function filledMarkerNames(page: Page): Promise<string[]> {
  const names = await sceneRegion(page).getByRole("button").evaluateAll((buttons) =>
    buttons.map((button) => button.getAttribute("aria-label") ?? button.textContent ?? ""),
  );
  return names.filter((name) => /^[^:(]+: /.test(name));
}

/**
 * Pares termo e descrição da lista "Peças do setup" em /s/[slug], com as
 * peças de dentro do PC. Abre o painel (a gaveta, no celular) e o "Por
 * dentro" antes de ler, como uma pessoa faria.
 */
export async function partsList(page: Page): Promise<string[]> {
  await openSetupParts(page);
  const panel = page.getByRole("complementary", { name: "Peças do setup" });
  await expect(panel.getByRole("term").first()).toBeVisible();
  const inside = panel.getByRole("button", { name: /^Por dentro \(\d+\)$/ });
  if ((await inside.count()) > 0 && (await inside.getAttribute("aria-expanded")) === "false") {
    await inside.click();
    await expect(inside).toHaveAttribute("aria-expanded", "true");
  }
  return panel
    .getByRole("term")
    .or(panel.getByRole("definition"))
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
