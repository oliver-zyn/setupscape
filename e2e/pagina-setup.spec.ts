import { expect, test } from "./fixtures";

test.describe("lista de peças da /s", () => {
  test("a linha é focável, sem botão nem seta, e mostra o nome completo no hover e no foco", async ({ page, isMobile }) => {
    await page.goto("/s/Vitrine002");
    const panel = page.getByRole("complementary", { name: "Peças do setup" });
    await expect(panel.getByRole("button", { name: /UltraGear/ })).toHaveCount(0);

    const focusable = panel.locator("dd[tabindex='0']").filter({ hasText: "UltraGear" });
    const tip = panel.getByRole("tooltip").filter({ hasText: "Gaming Monitor" });
    await expect(tip).toBeHidden();

    if (!isMobile) {
      await focusable.hover();
      await expect(tip).toBeVisible();
      await page.mouse.move(0, 0);
      await expect(tip).toBeHidden();
    }

    await focusable.focus();
    await page.keyboard.press("Shift+Tab");
    await page.keyboard.press("Tab");
    await expect(focusable).toBeFocused();
    await expect(tip).toBeVisible();
    await expect(tip).toContainText('Gaming Monitor 27" 144Hz 4K');
    await expect(focusable).toHaveAccessibleDescription(/Gaming Monitor/);
  });

  test('"Montar o meu" usa o mesmo primário do editor', async ({ page }) => {
    const bg = (locator: ReturnType<typeof page.locator>) =>
      locator.evaluate((el) => getComputedStyle(el).backgroundColor);
    await page.goto("/s/Vitrine002");
    const onShare = await bg(page.getByRole("link", { name: "Montar o meu" }));
    await page.goto("/");
    const onEditor = await bg(page.getByRole("button", { name: "Salvar e compartilhar" }));
    expect(onShare).toBe(onEditor);
  });
});
