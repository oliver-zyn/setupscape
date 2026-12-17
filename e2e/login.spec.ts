import { randomBytes } from "node:crypto";
import type { Locator, Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { readMagicLink } from "./helpers";

/** Título do login (diálogo e /entrar), que dá nome ao diálogo e à região da página. */
const LOGIN_TITLE = "Entre e guarde a sua mesa";

/** E-mail novo a cada teste, num domínio reservado para testes (RFC 2606): nada sai do computador. */
function uniqueEmail(prefix: string): string {
  return `${prefix}-${randomBytes(6).toString("hex")}@example.test`;
}

/**
 * O e-mail mascarado como o leitor de tela ouve: o começo soletrado e as
 * partes ocultas ditas ("do-…@example.test" vira "d o, parte oculta, …").
 */
function spokenMask(email: string): string {
  const [first = "", second = ""] = email;
  return `${first} ${second}, parte oculta, arroba e x, parte oculta, ponto test`;
}

/** O que o leitor de tela lê de um trecho da página (sem o que está em aria-hidden). */
function heard(locator: Locator): Promise<string> {
  return locator.ariaSnapshot();
}

/** "Você vai entrar como …": a conta do link, para o leitor de tela, sem asteriscos. */
async function expectHeardAccount(main: Locator, email: string): Promise<void> {
  const spoken = await heard(main);
  expect(spoken).toMatch(/^\s*- text: Você vai entrar como$/m);
  expect(spoken.split("\n").map((line) => line.trim())).toContain(`- strong: ${spokenMask(email)}`);
  expect(spoken).not.toContain("***");
}

/**
 * Pede o link no formulário de login (diálogo ou página /entrar), confere o
 * estado "enviado" com o e-mail mascarado e devolve o caminho do link (com o
 * token) da caixa de saída de desenvolvimento.
 */
async function requestMagicLink(login: Locator, email: string): Promise<string> {
  await login.getByLabel("E-mail").fill(email);
  await login.getByRole("button", { name: "Enviar link" }).click();
  const status = login.getByRole("status");
  // Na tela, o e-mail mascarado; o leitor de tela ouve o texto falado no lugar dele.
  await expect(status).toContainText("Mandamos o link para");
  await expect(status.getByText(`${email.slice(0, 2)}***@ex***.test.`, { exact: true })).toBeVisible();
  const spoken = await heard(status);
  expect(spoken).toContain(`Mandamos o link para ${spokenMask(email)}.`);
  expect(spoken).not.toContain("***");
  await expect(login.getByRole("button", { name: "Enviar de novo" })).toBeVisible();

  let link: string | null = null;
  await expect
    .poll(async () => (link = await readMagicLink(email)), {
      message: "o link de login não chegou à caixa de saída",
    })
    .not.toBeNull();
  // O link usa APP_URL; o caminho e o token valem para o servidor dos testes.
  const magic = new URL(link!);
  expect(magic.pathname).toBe("/entrar/confirmar");
  return `${magic.pathname}${magic.search}`;
}

/** Abre a vitrine no editor ("Montar o meu"), salva sem conta e devolve o slug do link novo. */
async function saveWithoutAccount(page: Page, base: string): Promise<string> {
  await page.goto(`/?base=${base}`);
  await page.getByRole("button", { name: "Salvar e compartilhar" }).click();
  const save = page.getByRole("dialog", { name: "Salvar e compartilhar" }).getByRole("button", { name: "Criar link" });
  await expect(save).toBeEnabled({ timeout: 45_000 });
  await save.click();
  await page.waitForURL((url) => /^\/s\/[A-Za-z0-9]{10}$/.test(url.pathname));
  await expect(page.getByText(/Este link expira em/)).toBeVisible();
  return new URL(page.url()).pathname.slice("/s/".length);
}

function accountNav(page: Page) {
  return page.getByRole("navigation", { name: "Conta" });
}

function loginLink(page: Page) {
  return accountNav(page).getByRole("link", { name: "Entrar" });
}

function loginDialog(page: Page) {
  return page.getByRole("dialog", { name: LOGIN_TITLE });
}

/** Espera o React assumir o elemento: antes disso, o clique no "Entrar" navegaria para /entrar. */
async function waitForHydration(locator: Locator): Promise<void> {
  await expect
    .poll(() => locator.evaluate((element) => Object.keys(element).some((key) => key.startsWith("__reactProps$"))), {
      message: "o cabeçalho não ficou interativo",
      timeout: 45_000,
    })
    .toBe(true);
}

/** Abre o diálogo pelo "Entrar" do cabeçalho, sem sair da página. */
async function openLoginDialog(page: Page): Promise<Locator> {
  const before = page.url();
  await waitForHydration(loginLink(page));
  await loginLink(page).click();
  const dialog = loginDialog(page);
  await expect(dialog).toBeVisible();
  expect(page.url()).toBe(before);
  return dialog;
}

/** Abre o link do e-mail e confirma só com "Entrar", sem pergunta; espera voltar para `returnTo`. */
async function confirmOnly(page: Page, confirmPath: string, email: string, returnTo: string) {
  await page.goto(confirmPath);
  await expect(page.getByRole("heading", { name: "Confirmar acesso", level: 1 })).toBeVisible();
  const main = page.getByRole("main");
  await expect(main).not.toContainText(email);
  await expectHeardAccount(main, email);
  await expect(main.getByRole("button", { name: "Só entrar" })).toHaveCount(0);
  await main.getByRole("button", { name: "Entrar", exact: true }).click();
  await page.waitForURL((url) => `${url.pathname}${url.search}` === returnTo);
}

/** `confirmOnly` e, de volta, a conta no cabeçalho: "Sair" e o e-mail no lugar do "Entrar". */
async function confirmAndReturn(page: Page, confirmPath: string, email: string, returnTo: string) {
  await confirmOnly(page, confirmPath, email, returnTo);
  const account = accountNav(page);
  await expect(account.getByRole("button", { name: "Sair" })).toBeVisible();
  await expect(account).toContainText(email);
  await expect(account.getByRole("link", { name: "Entrar" })).toHaveCount(0);
}

/** O menu "Ajustes" do editor, aberto; no celular, a conta mora nele. */
async function openSettings(page: Page): Promise<Locator> {
  await page.getByRole("button", { name: "Ajustes", exact: true }).click();
  const menu = page.getByRole("menu");
  await expect(menu).toBeVisible();
  return menu;
}

test.describe("login sem JavaScript, pela rota /entrar", () => {
  test.use({ javaScriptEnabled: false });

  test("o Entrar do setup leva a /entrar com o retorno; o link e a confirmação funcionam e voltam ao setup", async ({ page }) => {
    await page.goto("/s/Vitrine002");
    await loginLink(page).click();
    await page.waitForURL((url) => url.pathname === "/entrar");
    expect(new URL(page.url()).searchParams.get("voltar")).toBe("/s/Vitrine002");

    const email = uniqueEmail("se");
    const login = page.getByRole("region", { name: LOGIN_TITLE });
    await expect(login.getByRole("heading", { level: 1, name: LOGIN_TITLE })).toBeVisible();
    const confirmPath = await requestMagicLink(login, email);
    await confirmAndReturn(page, confirmPath, email, "/s/Vitrine002");
  });
});

test.describe("login pelo diálogo do cabeçalho", () => {
  test("no editor: abre por cima sem navegar, prende o foco, fecha com Esc e com o véu, e volta para o editor", async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, "no celular, a conta do editor fica no menu Ajustes");
    test.setTimeout(150_000);
    await page.goto("/?base=Vitrine001");
    const href = await loginLink(page).getAttribute("href");
    expect(href && new URL(href, "http://site.test").searchParams.get("voltar")).toBe("/?base=Vitrine001");

    let dialog = await openLoginDialog(page);
    const field = dialog.getByLabel("E-mail");
    await expect(field).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(loginLink(page)).toBeFocused();

    // O véu (fora do diálogo) fecha; dentro, não.
    dialog = await openLoginDialog(page);
    await dialog.getByRole("heading", { name: LOGIN_TITLE }).click();
    await expect(dialog).toBeVisible();
    const viewport = page.viewportSize()!;
    await page.mouse.click(viewport.width - 8, viewport.height - 8);
    await expect(dialog).toBeHidden();
    await expect(loginLink(page)).toBeFocused();

    // O foco não sai do diálogo: depois do último controle, volta ao primeiro.
    dialog = await openLoginDialog(page);
    await expect(field).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(dialog.getByRole("button", { name: "Enviar link" })).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(dialog.getByRole("button", { name: "Fechar" })).toBeFocused();
    await page.keyboard.press("Shift+Tab");
    await expect(dialog.getByRole("button", { name: "Enviar link" })).toBeFocused();

    // E-mail recusado: a mensagem diz o que fazer e fica presa ao campo.
    await field.fill("fulano@localhost");
    await dialog.getByRole("button", { name: "Enviar link" }).click();
    const error = dialog.getByRole("alert");
    await expect(error).toHaveText("Digite um e-mail válido, como nome@exemplo.com.");
    await expect(field).toHaveAttribute("aria-invalid", "true");
    await expect(field).toHaveAccessibleDescription("Digite um e-mail válido, como nome@exemplo.com.");
    await expect(field).toBeFocused();

    const email = uniqueEmail("ed");
    const confirmPath = await requestMagicLink(dialog, email);
    await expect(error).toHaveCount(0);
    await expect(field).not.toHaveAttribute("aria-invalid", "true");
    await dialog.getByRole("button", { name: "Fechar" }).click();
    await expect(dialog).toBeHidden();
    await expect(loginLink(page)).toBeFocused();

    await confirmAndReturn(page, confirmPath, email, "/?base=Vitrine001");
  });

  test("no editor do celular: \"Entrar\" fica em Ajustes, leva a /entrar com o retorno e, de volta, Ajustes traz \"Sair da conta\"", async ({
    page,
    isMobile,
  }) => {
    test.skip(!isMobile, "no computador, a conta fica no cabeçalho");
    test.setTimeout(150_000);
    await page.goto("/?base=Vitrine001");
    // O cabeçalho de 390 px não tem lugar para a conta.
    await expect(loginLink(page)).toBeHidden();
    let menu = await openSettings(page);
    await menu.getByRole("menuitem", { name: "Entrar", exact: true }).click();
    await page.waitForURL((url) => url.pathname === "/entrar");
    expect(new URL(page.url()).searchParams.get("voltar")).toBe("/?base=Vitrine001");

    const email = uniqueEmail("cel");
    const confirmPath = await requestMagicLink(page.getByRole("region", { name: LOGIN_TITLE }), email);
    await confirmOnly(page, confirmPath, email, "/?base=Vitrine001");
    menu = await openSettings(page);
    await expect(menu.getByRole("menuitem", { name: "Sair da conta", exact: true })).toBeVisible();
    await expect(menu.getByRole("menuitem", { name: "Entrar", exact: true })).toHaveCount(0);
  });

  test("no link do setup: pede o link pelo diálogo e volta para o setup", async ({ page }) => {
    await page.goto("/s/Vitrine002");
    const dialog = await openLoginDialog(page);
    const email = uniqueEmail("sd");
    const confirmPath = await requestMagicLink(dialog, email);
    await confirmAndReturn(page, confirmPath, email, "/s/Vitrine002");
  });
});

test.describe("guardar na conta o setup salvo sem conta (T57)", () => {
  test("salva sem conta, entra a partir do setup e guarda com um clique", async ({ page, browser }, testInfo) => {
    test.setTimeout(150_000);
    const slug = await saveWithoutAccount(page, "Vitrine001");
    await page.getByRole("link", { name: "Entre para guardar este setup na sua conta" }).click();
    await page.waitForURL((url) => url.pathname === "/entrar");

    const email = uniqueEmail("dono");
    const confirmPath = await requestMagicLink(page.getByRole("region", { name: LOGIN_TITLE }), email);
    await page.goto(confirmPath);
    const choice = page.getByRole("form", { name: `Guardar este setup na conta ${spokenMask(email)}?` });
    await expect(choice).toBeVisible();
    await expect(choice).toContainText("Guardar este setup na conta do***@ex***.test?");
    await expect(page.getByRole("main")).not.toContainText(email);
    await choice.getByRole("button", { name: "Entrar e guardar o setup" }).click();

    await page.waitForURL((url) => url.pathname === `/s/${slug}`);
    await expect(accountNav(page)).toContainText(email);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByText(/Este link expira em/)).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Guardar na minha conta" })).toHaveCount(0);

    // Para qualquer outra pessoa, o link é de um setup com dono: não expira mais.
    const other = await browser.newContext({ baseURL: testInfo.project.use.baseURL });
    try {
      const visitor = await other.newPage();
      await visitor.goto(`/s/${slug}`);
      await expect(visitor.getByRole("heading", { level: 1 })).toBeVisible();
      await expect(visitor.getByText(/Este link expira em/)).toHaveCount(0);
    } finally {
      await other.close();
    }
  });

  test("já com sessão, \"Guardar na minha conta\" na página do setup guarda (mesma checagem de origem)", async ({ page }) => {
    test.setTimeout(150_000);
    const slug = await saveWithoutAccount(page, "Vitrine001");
    await page.goto("/entrar");
    const email = uniqueEmail("botao");
    await page.goto(await requestMagicLink(page.getByRole("region", { name: LOGIN_TITLE }), email));
    // Sem retorno para o setup, a confirmação não pergunta nada.
    await page.getByRole("main").getByRole("button", { name: "Entrar", exact: true }).click();
    await page.waitForURL((url) => url.pathname === "/");

    await page.goto(`/s/${slug}`);
    await page.getByRole("button", { name: "Guardar na minha conta" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Pronto" })).toHaveText(
      "Pronto: este setup está guardado na sua conta e o link não expira mais.",
    );
    await expect(page.getByText(/Este link expira em/)).toHaveCount(0);
  });

  test("ataque: outra conta pede o link com o retorno do setup; quem abre nem vê a pergunta e o setup segue sem dono", async ({ page, browser }, testInfo) => {
    test.setTimeout(150_000);
    // A vítima salvou o setup sem conta: o cookie de edição está neste navegador.
    const slug = await saveWithoutAccount(page, "Vitrine002");

    // Quem ataca, em outro navegador, pede um link para a própria conta voltando ao setup da vítima.
    const attacker = await browser.newContext({ baseURL: testInfo.project.use.baseURL });
    try {
      const attackerPage = await attacker.newPage();
      await attackerPage.goto(`/entrar?voltar=${encodeURIComponent(`/s/${slug}`)}`);
      const attackerEmail = uniqueEmail("atacante");
      const confirmPath = await requestMagicLink(
        attackerPage.getByRole("region", { name: LOGIN_TITLE }),
        attackerEmail,
      );

      // A vítima abre o link recebido: o link não foi pedido neste navegador, então a
      // tela só mostra a conta do link, mascarada, e o botão Entrar, sem a pergunta.
      await page.goto(confirmPath);
      const main = page.getByRole("main");
      await expect(main.getByText("at***@ex***.test", { exact: true })).toBeVisible();
      await expectHeardAccount(main, attackerEmail);
      await expect(main).not.toContainText(attackerEmail);
      await expect(page.getByRole("form", { name: /^Guardar este setup/ })).toHaveCount(0);
      await expect(main.getByRole("button", { name: "Só entrar" })).toHaveCount(0);
      await expect(main.getByRole("button", { name: "Entrar e guardar o setup" })).toHaveCount(0);
      await main.getByRole("button", { name: "Entrar", exact: true }).click();

      await page.waitForURL((url) => url.pathname === `/s/${slug}`);
      await expect(accountNav(page)).toContainText(attackerEmail);
      // O setup não mudou de dono: continua expirando, e este navegador ainda pode guardá-lo.
      await expect(page.getByText(/Este link expira em/)).toBeVisible();
      await expect(page.getByRole("button", { name: "Guardar na minha conta" })).toBeVisible();

      await attackerPage.goto(`/s/${slug}`);
      await expect(attackerPage.getByText(/Este link expira em/)).toBeVisible();
      await expect(attackerPage.getByRole("button", { name: "Guardar na minha conta" })).toHaveCount(0);
    } finally {
      await attacker.close();
    }
  });
});
