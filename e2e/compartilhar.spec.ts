import type { Locator, Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import {
  openSetupParts,
  partsList,
  pngSize,
  sceneCanvas,
  setupDrawerHandle,
  setupPartsToggle,
  waitForSceneDrawn,
} from "./helpers";

/** Painel "Peças do setup" da página do setup (gaveta no celular). */
function setupPartsPanel(page: Page): Locator {
  return page.getByRole("complementary", { name: "Peças do setup" });
}

/** Linha de peça do painel: a definição focável com o nome (a dica traz os detalhes e a cor). */
function partRow(panel: Locator, name: RegExp): Locator {
  return panel.getByRole("definition").filter({ hasText: name });
}

test.describe("link compartilhado", () => {
  test("a vitrine /s/Vitrine001 abre com cena e peças, a mesa primeiro e as de dentro do PC", async ({ page }) => {
    const response = await page.goto("/s/Vitrine001");
    expect(response?.status()).toBe(200);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Setup compartilhado");
    const parts = await partsList(page);
    expect(parts.slice(0, 2)).toEqual(["DT:Mesa", "DD:Mesa reta de 120 × 60 cm, estrutura branca120 × 60 cm"]);
    expect(parts).toContain("DT:Placa-mãe");
    await expect(page.getByRole("link", { name: "Montar o meu" })).toHaveAttribute(
      "href",
      "/?base=Vitrine001",
    );
    await waitForSceneDrawn(page);
  });

  test("um setup salvo antes das opções visuais (/s/Antiga0001) responde 404 com a página de link que não existe", async ({
    request,
  }) => {
    // Pelo pedido, não pela página: o 404 do documento sairia como erro no console do navegador.
    const response = await request.get("/s/Antiga0001");
    expect(response.status()).toBe(404);
    expect(await response.text()).toContain("Este setup não existe ou o link expirou");
  });

  test("\"Montar o meu\" de um setup antigo abre o editor vazio, com o aviso", async ({ page }) => {
    await page.goto("/?base=Antiga0001");
    await expect(page.getByText(/Não achamos o setup para copiar/)).toBeVisible();
    await waitForSceneDrawn(page);
    expect(
      await page.getByRole("region", { name: "Cena 3D do setup" }).getByRole("button", { name: /^[^:(]+: / }).count(),
    ).toBe(0);
  });

  test("a vitrine com dois monitores lista o nome com o 2× e a medida, e a dica traz a cor", async ({ page }) => {
    await page.goto("/s/Vitrine002");
    await openSetupParts(page);
    const panel = setupPartsPanel(page);
    const row = partRow(panel, /^2× Monitor plano de 27" branco/);
    await expect(row).toContainText('27"');
    await expect(row).not.toHaveAttribute("title");
    await expect(row).toHaveAccessibleDescription(/Monitor plano de 27" branco/);
    const tip = panel.getByRole("tooltip").filter({ hasText: 'Monitor plano de 27" branco' });
    await row.focus();
    await page.keyboard.press("Shift+Tab");
    await page.keyboard.press("Tab");
    await expect(row).toBeFocused();
    await expect(tip).toBeVisible();
    await expect(tip).toContainText("#f1f1f1");
  });

  test("\"Copiar link\" copia o endereço do setup e vira \"Link copiado\"", async ({ page, context, baseURL }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: baseURL });
    await page.goto("/s/Vitrine002");
    await page.getByRole("button", { name: "Copiar link" }).click();
    await expect(page.getByRole("button", { name: "Link copiado" })).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(/\/s\/Vitrine002$/);
  });

  test("o menu \"Baixar card\" abre pelo teclado, anda pelas setas e o Esc devolve o foco", async ({ page }) => {
    await page.goto("/s/Vitrine002");
    const trigger = page.getByRole("button", { name: "Baixar card" });
    await expect(trigger).toHaveAttribute("aria-haspopup", "menu");
    await expect(trigger).toHaveAttribute("aria-expanded", "false");
    await trigger.focus();
    await page.keyboard.press("ArrowDown");
    const menu = page.getByRole("menu", { name: "Baixar card" });
    await expect(menu).toBeVisible();
    await expect(trigger).toHaveAttribute("aria-expanded", "true");
    await expect(menu.getByRole("menuitem", { name: /^Story/ })).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await expect(menu.getByRole("menuitem", { name: /^Feed/ })).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await expect(menu.getByRole("menuitem", { name: /^Story/ })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(menu).toBeHidden();
    await expect(trigger).toBeFocused();
  });

  for (const [format, size] of [
    ["Story", { width: 1080, height: 1920 }],
    ["Feed", { width: 1080, height: 1350 }],
  ] as const) {
    test(`"Baixar card" > ${format} baixa um PNG de ${size.width} × ${size.height}`, async ({ page }, testInfo) => {
      await page.goto("/s/Vitrine002");
      await waitForSceneDrawn(page);
      await page.getByRole("button", { name: "Baixar card" }).click();
      const downloading = page.waitForEvent("download");
      await page.getByRole("menu", { name: "Baixar card" }).getByRole("menuitem", { name: new RegExp(`^${format}`) }).click();
      const download = await downloading;
      expect(download.suggestedFilename()).toBe(`setupscape-Vitrine002-${format.toLowerCase()}.png`);
      const file = testInfo.outputPath(download.suggestedFilename());
      await download.saveAs(file);
      expect(await pngSize(file)).toEqual(size);
      await expect(page.getByRole("menu", { name: "Baixar card" })).toBeHidden();
    });
  }

  test("\"Montar o meu\" abre o editor com uma cópia do setup", async ({ page }) => {
    await page.goto("/s/Vitrine002");
    await page.getByRole("link", { name: "Montar o meu" }).click();
    await page.waitForURL((url) => url.pathname === "/" && url.searchParams.get("base") === "Vitrine002");
    await expect(page.getByText(/Você está editando uma cópia de um setup compartilhado/)).toBeVisible();
  });
});

/** O texto que "Copiar lista" leva da Vitrine002: grupos na ordem do que se vê, a mesa e as de dentro do PC. */
const VITRINE002_TEXT = `Mesa
- Mesa: Mesa reta de 120 × 60 cm, estrutura branca · tampo de madeira

Monitor
- Monitor: 2× Monitor plano de 27" branco

Periféricos
- Teclado: Teclado TKL branco
- Mouse: Mouse branco

Cadeira
- Cadeira: Cadeira gamer preta

PC
- Gabinete: Gabinete torre média preto com frente de malha · lateral de vidro
- Placa de vídeo: Placa de vídeo preta com 2 ventoinhas
- Placa-mãe: Placa-mãe ATX preta
- Cooler: Cooler de torre preto
- Memória: 2× Pente de memória preto com RGB
- Ventoinhas: 5× Ventoinha preta com RGB · 2 na frente · 2 no topo · 1 atrás
- Fonte: Fonte ATX preta

Decoração
- Luminária: Luminária articulada preta
- Planta: Planta média em vaso cinza
- Pôster: Pôster A3 com moldura branca`;

test.describe("painel \"Peças do setup\"", () => {
  test("no computador, o link abre com a cena na tela toda; \"Peças do setup 15\" e o \\ mostram e escondem o painel", async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, "no celular, o painel é a gaveta");
    await page.goto("/s/Vitrine002");
    const panel = setupPartsPanel(page);
    const toggle = setupPartsToggle(page);
    await expect(toggle).toHaveAccessibleName("Peças do setup 15");
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await expect(toggle).toHaveAttribute("aria-keyshortcuts", "\\");
    const controlled = page.locator(`[id="${await toggle.getAttribute("aria-controls")}"]`);
    await expect(panel).toBeHidden();
    // A alça da gaveta é só do celular.
    await expect(setupDrawerHandle(page)).toBeHidden();
    // As ações e o título ficam à mostra.
    await expect(page.getByRole("link", { name: "Montar o meu" })).toBeVisible();

    await openSetupParts(page);
    await expect(panel).toBeVisible();
    await expect(controlled).toHaveAccessibleName("Peças do setup");
    await expect(toggle).toHaveAttribute("aria-expanded", "true");

    // Fechar pelo teclado com o foco lá dentro devolve o foco ao botão.
    await panel.getByRole("button", { name: "Copiar lista" }).focus();
    await page.keyboard.press("\\");
    await expect(panel).toBeHidden();
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await expect(toggle).toBeFocused();
    await page.keyboard.press("\\");
    await expect(panel).toBeVisible();
    await toggle.click();
    await expect(panel).toBeHidden();
  });

  test("a escolha vale só nesta visita: recarregada, a página volta com o painel fechado", async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, "no celular, o painel é a gaveta");
    await page.goto("/s/Vitrine002");
    await openSetupParts(page);
    await expect(setupPartsPanel(page)).toBeVisible();
    await page.reload();
    await expect(setupPartsToggle(page)).toHaveAttribute("aria-expanded", "false");
    await expect(setupPartsPanel(page)).toBeHidden();
  });

  test("no celular, a lista é uma gaveta recolhida: a alça \"Peças do setup 15\" abre e recolhe, e \"Copiar lista\" fica à mostra", async ({
    page,
    isMobile,
  }) => {
    test.skip(!isMobile, "a gaveta só existe na tela estreita");
    await page.goto("/s/Vitrine002");
    const panel = setupPartsPanel(page);
    const row = partRow(panel, /^2× Monitor plano de 27" branco/);
    const handle = setupDrawerHandle(page);
    await expect(handle).toHaveAccessibleName("Peças do setup 15");
    await expect(handle).toHaveAttribute("aria-expanded", "false");
    await expect(row).toBeHidden();
    await expect(panel.getByRole("button", { name: "Copiar lista" })).toBeVisible();
    // No celular, o botão do cabeçalho dá lugar à alça.
    await expect(setupPartsToggle(page)).toBeHidden();
    // O título e as ações continuam no topo do palco.
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByRole("button", { name: "Baixar card" })).toBeVisible();

    await openSetupParts(page);
    await expect(row).toBeVisible();
    await handle.click();
    await expect(handle).toHaveAttribute("aria-expanded", "false");
    await expect(row).toBeHidden();
  });

  test("no PC, gabinete e placa de vídeo à mostra; \"Por dentro (5)\" começa fechado e abre pelo teclado", async ({
    page,
  }) => {
    await page.goto("/s/Vitrine002");
    await openSetupParts(page);
    const panel = setupPartsPanel(page);
    await expect(partRow(panel, /^Gabinete torre média preto/)).toBeVisible();
    await expect(partRow(panel, /^Placa de vídeo preta/)).toBeVisible();
    const inside = panel.getByRole("button", { name: "Por dentro (5)" });
    const board = partRow(panel, /^Placa-mãe ATX preta/);
    await expect(inside).toHaveAttribute("aria-expanded", "false");
    await expect(board).toBeHidden();

    await inside.focus();
    await page.keyboard.press("Enter");
    await expect(inside).toHaveAttribute("aria-expanded", "true");
    await expect(board).toBeVisible();
    await expect(page.locator(`[id="${await inside.getAttribute("aria-controls")}"]`).getByRole("term")).toHaveText([
      "Placa-mãe",
      "Cooler",
      "Memória",
      "Ventoinhas",
      "Fonte",
    ]);
    // As linhas de dentro também são focáveis, com a dica.
    await page.keyboard.press("Tab");
    await expect(board).toBeFocused();
    await expect(board).toHaveAccessibleDescription(/Placa-mãe ATX preta/);

    await inside.focus();
    await page.keyboard.press("Space");
    await expect(inside).toHaveAttribute("aria-expanded", "false");
    await expect(board).toBeHidden();
  });

  test("\"Copiar lista\" leva os grupos na ordem do que se vê, com a mesa e as de dentro do PC, mesmo fechadas", async ({
    page,
    context,
    baseURL,
  }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: baseURL });
    await page.goto("/s/Vitrine002");
    await openSetupParts(page);
    const panel = setupPartsPanel(page);
    await expect(panel.getByRole("button", { name: "Por dentro (5)" })).toHaveAttribute("aria-expanded", "false");
    await panel.getByRole("button", { name: "Copiar lista" }).click();
    await expect(panel.getByRole("button", { name: "Lista copiada" })).toBeVisible();
    // A área de transferência do Windows troca as quebras por CRLF.
    const copied = await page.evaluate(() => navigator.clipboard.readText());
    expect(copied.replace(/\r\n/g, "\n")).toBe(VITRINE002_TEXT);
  });

  test("setup sem peças: só a cena, sem botão, painel, gaveta nem atalho", async ({ page }) => {
    const response = await page.goto("/s/Vitrine003");
    expect(response?.status()).toBe(200);
    await waitForSceneDrawn(page);
    await expect(page.getByRole("button", { name: /^Peças do setup/ })).toHaveCount(0);
    await expect(setupPartsPanel(page)).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Copiar lista" })).toHaveCount(0);
    // As ações do setup continuam: o card e o link não dependem das peças.
    await expect(page.getByRole("button", { name: "Baixar card" })).toBeVisible();
    // Vista e luz ficam ao alcance: no cabeçalho do computador ou na faixa do pé, no celular.
    for (const name of ["Vista", "Luz"]) {
      await expect(page.getByRole("group", { name, exact: true })).toBeVisible();
    }
    await expect(page.getByRole("link", { name: "Montar o meu" })).toBeVisible();

    // Com o foco no palco, onde o \ valeria.
    const box = await sceneCanvas(page).boundingBox();
    expect(box).not.toBeNull();
    await page.mouse.click(box!.x + box!.width / 2, box!.y + box!.height * 0.95);
    await page.keyboard.press("\\");
    await expect(setupPartsPanel(page)).toHaveCount(0);
    await expect(page.getByRole("button", { name: /^Peças do setup/ })).toHaveCount(0);
  });
});
