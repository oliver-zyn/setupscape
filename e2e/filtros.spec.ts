import type { Locator, Page, Response } from "@playwright/test";
import { expect, test } from "./fixtures";
import { expectPickerFromScene, firstResult, partPicker, sceneRegion, waitForSceneDrawn } from "./helpers";

const PICKER = "Escolher monitor";
/** Respiro da linha de chips para o anel de foco não ser cortado (`--space-xs`). */
const FOCUS_ROOM = 4;
const count = new Intl.NumberFormat("pt-BR");

interface SearchPage {
  produtos: { nome: string; nome_grupo?: string; specs: Record<string, unknown> }[];
  total: number;
  facetas?: { id: string; total: number }[];
}

/** Abre um seletor pelo marcador da cena (o de monitor, por padrão). */
async function openPicker(page: Page, marker = "Adicionar monitor", title = PICKER): Promise<Locator> {
  await page.goto("/");
  await waitForSceneDrawn(page);
  await sceneRegion(page).getByRole("button", { name: marker, exact: true }).click();
  await expectPickerFromScene(page);
  const picker = partPicker(page, title);
  await expect(firstResult(picker)).toBeVisible();
  return picker;
}

/** A próxima resposta da busca (de monitores, por padrão) cuja query tem todos estes pares. */
function nextSearch(page: Page, params: Record<string, string | null>, categoria = "monitor"): Promise<Response> {
  return page.waitForResponse((response) => {
    const url = new URL(response.url());
    if (url.pathname !== "/api/catalog/search" || url.searchParams.get("categoria") !== categoria) return false;
    return Object.entries(params).every(([name, value]) => url.searchParams.get(name) === value);
  });
}

function chips(picker: Locator, group = "Filtrar monitores"): Locator {
  return picker.getByRole("group", { name: group });
}

function chip(picker: Locator, label: string, group?: string): Locator {
  return chips(picker, group).getByRole("button", { name: new RegExp(`^${label}, `) });
}

/**
 * O total de "Mostrando 20 de 160 resultados." ou "57 resultados
 * encontrados."; enquanto busca, o próprio texto do status.
 */
async function shownTotal(picker: Locator): Promise<string> {
  const text = (await picker.getByRole("status").innerText()).trim();
  const match = /de ([\d.]+) resultados\.$/.exec(text) ?? /^([\d.]+) resultados? encontrados?\.$/.exec(text);
  return match?.[1] ?? text;
}

/**
 * A maior tela de cada grupo, na ordem da página: as peças de um grupo vêm
 * em sequência, com o mesmo `nome_grupo` (um grupo pode juntar tamanhos).
 */
function groupSizes(page: SearchPage): number[] {
  const sizes: number[] = [];
  let previous: string | undefined;
  for (const { nome_grupo, specs } of page.produtos) {
    const size = Number(specs.tamanho_pol);
    if (nome_grupo !== previous) sizes.push(size);
    else sizes[sizes.length - 1] = Math.max(sizes.at(-1) ?? size, size);
    previous = nome_grupo;
  }
  return sizes;
}

test.describe("filtros do seletor de peças", () => {
  test.skip(({ isMobile }) => isMobile, "o celular tem o caso próprio abaixo");

  test("chips com contagem, busca por característica, ordem por tamanho e limpar filtros", async ({ page }) => {
    test.setTimeout(120_000);
    const picker = await openPicker(page);
    await expect.poll(() => shownTotal(picker)).toMatch(/^[\d.]+$/);
    const all = await shownTotal(picker);

    // Do campo, o Tab chega ao primeiro chip; Espaço liga.
    await expect(picker.getByRole("searchbox")).toBeFocused();
    await page.keyboard.press("Tab");
    const ultrawide = chip(picker, "Ultrawide");
    await expect(ultrawide).toBeFocused();
    await expect(ultrawide).toHaveAttribute("aria-pressed", "false");
    await page.keyboard.press("Space");
    await expect(ultrawide).toHaveAttribute("aria-pressed", "true");

    const filtered = nextSearch(page, { filtros: "ultrawide,curvo" });
    await chip(picker, "Curvo").click();
    const body = (await (await filtered).json()) as SearchPage;
    await expect(chip(picker, "Curvo")).toHaveAttribute("aria-pressed", "true");

    // Os resultados são ultrawide curvos; a contagem mostrada é a do chip ligado.
    expect(body.produtos.length).toBeGreaterThan(0);
    for (const { nome, specs } of body.produtos) {
      expect(["21:9", "32:9"], nome).toContain(specs.proporcao);
      expect(specs.curvo, nome).toBe(true);
    }
    const total = count.format(body.total);
    await expect(picker.getByRole("status")).toHaveText(
      body.total > 20 ? `Mostrando 20 de ${total} resultados.` : `${total} resultados encontrados.`,
    );
    await expect(chip(picker, "Curvo")).toHaveAccessibleName(`Curvo, ${total} resultados`);
    await expect(chip(picker, "Ultrawide")).toHaveAccessibleName(`Ultrawide, ${total} resultados`);
    await expect(firstResult(picker)).toContainText("curvo");
    // Nenhum ultrawide curvo é 4K de 16:9: o chip fica apagado, mas anunciado.
    await expect(chip(picker, "4K")).toHaveAttribute("aria-disabled", "true");
    await expect(chip(picker, "4K")).toHaveAccessibleName("4K, nenhum resultado");

    // "Limpar filtros" desliga tudo e devolve o foco ao primeiro chip.
    await picker.getByRole("button", { name: "Limpar filtros" }).click();
    await expect(chips(picker).getByRole("button", { pressed: true })).toHaveCount(0);
    await expect(ultrawide).toBeFocused();
    await expect(picker.getByRole("button", { name: "Limpar filtros" })).toHaveCount(0);
    await expect.poll(() => shownTotal(picker)).toBe(all);

    // A busca entende tamanho e resolução.
    const typed = nextSearch(page, { texto: "27 4k", filtros: null });
    await picker.getByRole("searchbox").fill("27 4k");
    const sized = (await (await typed).json()) as SearchPage;
    expect(sized.produtos.length).toBeGreaterThan(0);
    for (const { nome, specs } of sized.produtos) {
      expect(specs.resolucao, nome).toBe("3840x2160");
      expect(Number(specs.tamanho_pol), nome).toBeGreaterThanOrEqual(26.5);
      expect(Number(specs.tamanho_pol), nome).toBeLessThanOrEqual(27.9);
    }
    await expect(firstResult(picker)).toContainText("4K");

    // Ordem por tamanho, maior primeiro.
    await picker.getByRole("searchbox").fill("");
    await expect.poll(() => shownTotal(picker)).toBe(all);
    const bySize = nextSearch(page, { ordem: "tamanho", texto: null });
    await picker.getByRole("combobox", { name: "Ordenar por" }).selectOption("tamanho");
    const largest = (await (await bySize).json()) as SearchPage;
    const sizes = groupSizes(largest);
    expect(sizes.length).toBeGreaterThan(1);
    expect(sizes).toEqual([...sizes].sort((a, b) => b - a));
    await expect(firstResult(picker)).toContainText(largest.produtos[0]?.nome_grupo ?? "?");

    // Esc continua fechando o seletor.
    await chip(picker, "QHD").focus();
    await page.keyboard.press("Escape");
    await expect(picker).toBeHidden();
  });

  test("gabinetes por tipo e cor: Panorâmico e Branco", async ({ page }) => {
    test.setTimeout(120_000);
    const picker = await openPicker(page, "Adicionar PC", "Escolher gabinete");
    const group = "Filtrar gabinetes";
    await chip(picker, "Panorâmico", group).click();
    const filtered = nextSearch(page, { filtros: "panoramico,branco" }, "pc_case");
    await chip(picker, "Branco", group).click();
    const body = (await (await filtered).json()) as SearchPage & {
      produtos: { params_3d: { cor?: string } }[];
    };
    expect(body.produtos.length).toBeGreaterThan(0);
    for (const { nome, specs, params_3d } of body.produtos) {
      expect(specs.tipo, nome).toBe("panoramico");
      expect(params_3d.cor, nome).toBe("#f1f1f1");
    }
    await expect(chip(picker, "Branco", group)).toHaveAccessibleName(
      `Branco, ${count.format(body.total)} ${body.total === 1 ? "resultado" : "resultados"}`,
    );
  });
});

test.describe("filtros do seletor no celular", () => {
  test.skip(({ isMobile }) => !isMobile, "caso do celular (390 px)");

  test("os chips rolam numa linha dentro da gaveta, com alvo de toque de 44 px", async ({ page }) => {
    test.setTimeout(120_000);
    const picker = await openPicker(page);
    const group = chips(picker);
    await expect(group).toBeVisible();

    const pickerBox = await picker.boundingBox();
    const groupBox = await group.boundingBox();
    expect(pickerBox && groupBox).toBeTruthy();
    if (!pickerBox || !groupBox) return;
    // A linha passa da coluna só pelo respiro do anel de foco (`--space-xs`).
    expect(groupBox.x).toBeGreaterThanOrEqual(pickerBox.x - FOCUS_ROOM);
    expect(groupBox.x + groupBox.width).toBeLessThanOrEqual(pickerBox.x + pickerBox.width + FOCUS_ROOM);
    // Sem estourar a janela: a página não rola de lado.
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);

    const curvo = chip(picker, "Curvo");
    const curvoBox = await curvo.boundingBox();
    expect(curvoBox?.height ?? 0).toBeGreaterThanOrEqual(44);

    const filtered = nextSearch(page, { filtros: "curvo" });
    await curvo.tap();
    const body = (await (await filtered).json()) as SearchPage;
    await expect(curvo).toHaveAttribute("aria-pressed", "true");
    await expect(curvo).toHaveAccessibleName(`Curvo, ${count.format(body.total)} resultados`);
    await expect(picker.getByRole("button", { name: "Limpar filtros" })).toBeVisible();
    await expect(firstResult(picker)).toContainText("curvo");
  });
});
