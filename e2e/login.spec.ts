import { randomBytes } from "node:crypto";
import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { readMagicLink } from "./helpers";

/** E-mail novo a cada teste, num domínio reservado para testes (RFC 2606): nada sai do computador. */
function uniqueEmail(prefix: string): string {
  return `${prefix}-${randomBytes(6).toString("hex")}@example.test`;
}

/** Pede o link na tela de /entrar já aberta e devolve o caminho do link (com o token). */
async function requestMagicLink(page: Page, email: string): Promise<string> {
  const form = page.getByRole("region", { name: "Entrar" });
  await form.getByLabel("E-mail").fill(email);
  await form.getByRole("button", { name: "Enviar link" }).click();
  await expect(form.getByRole("status")).toHaveText(/^Se o e-mail for válido, mandamos um link de acesso\./);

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

test.describe("login por link mágico", () => {
  test("pede o link, abre o link da caixa de saída de desenvolvimento e entra", async ({ page }) => {
    const email = uniqueEmail("e2e");
    await page.goto("/entrar");
    const confirmPath = await requestMagicLink(page, email);

    await page.goto(confirmPath);
    await expect(page.getByRole("heading", { name: "Confirmar acesso", level: 1 })).toBeVisible();
    const main = page.getByRole("main");
    await expect(main).toContainText("Você vai entrar como");
    await expect(main).not.toContainText(email);
    await expect(main.getByRole("button", { name: "Só entrar" })).toHaveCount(0);

    await main.getByRole("button", { name: "Entrar", exact: true }).click();
    await page.waitForURL((url) => url.pathname === "/");
    const account = accountNav(page);
    await expect(account.getByRole("button", { name: "Sair" })).toBeVisible();
    await expect(account).toContainText(email);
    await expect(account.getByRole("link", { name: "Entrar" })).toHaveCount(0);
  });
});

test.describe("guardar na conta o setup salvo sem conta (T57)", () => {
  test("salva sem conta, entra a partir do setup e guarda com um clique", async ({ page, browser }, testInfo) => {
    test.setTimeout(150_000);
    const slug = await saveWithoutAccount(page, "Vitrine001");
    await page.getByRole("link", { name: "Entre para guardar este setup na sua conta" }).click();
    await page.waitForURL((url) => url.pathname === "/entrar");

    const email = uniqueEmail("dono");
    const confirmPath = await requestMagicLink(page, email);
    await page.goto(confirmPath);
    const choice = page.getByRole("form", { name: "Guardar este setup na conta do***@ex***.test?" });
    await expect(choice).toBeVisible();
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
    await page.goto(await requestMagicLink(page, email));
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
      const confirmPath = await requestMagicLink(attackerPage, attackerEmail);

      // A vítima abre o link recebido: o link não foi pedido neste navegador, então a
      // tela só mostra a conta do link, mascarada, e o botão Entrar, sem a pergunta.
      await page.goto(confirmPath);
      const main = page.getByRole("main");
      await expect(main).toContainText("Você vai entrar como at***@ex***.test neste navegador.");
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
