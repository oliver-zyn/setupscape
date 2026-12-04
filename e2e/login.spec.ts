import { randomBytes } from "node:crypto";
import { expect, test } from "./fixtures";
import { readMagicLink } from "./helpers";

test.describe("login por link mágico", () => {
  test("pede o link, abre o link da caixa de saída de desenvolvimento e entra", async ({ page }) => {
    // Domínio reservado para testes (RFC 2606): nada sai do computador.
    const email = `e2e-${randomBytes(6).toString("hex")}@example.test`;
    await page.goto("/entrar");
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
    await page.goto(`${magic.pathname}${magic.search}`);
    await expect(page.getByRole("heading", { name: "Confirmar acesso", level: 1 })).toBeVisible();
    const main = page.getByRole("main");
    await expect(main).toContainText("Você vai entrar como");
    await expect(main).not.toContainText(email);

    await main.getByRole("button", { name: "Entrar", exact: true }).click();
    await page.waitForURL((url) => url.pathname === "/");
    const account = page.getByRole("navigation", { name: "Conta" });
    await expect(account.getByRole("button", { name: "Sair" })).toBeVisible();
    await expect(account).toContainText(email);
    await expect(account.getByRole("link", { name: "Entrar" })).toHaveCount(0);
  });
});
