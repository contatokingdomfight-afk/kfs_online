import { test, expect } from "@playwright/test";
import { Bot, enterDemo } from "./helpers/bot";
import { listRoutes } from "./helpers/routes";

/**
 * Bot «aluno»: entra como Rui Almeida (Escola Demo, só leitura) e percorre toda a área do aluno,
 * carregando nos separadores de cada página. Seguro em produção: a demo não grava nada.
 */
test.describe("Bot aluno (Escola Demo)", () => {
  test.setTimeout(20 * 60_000);

  test("percorre todas as páginas do aluno", async ({ page }, testInfo) => {
    const bot = new Bot(page);
    await enterDemo(page, "aluno");
    for (const path of listRoutes("dashboard", [/\/loja(\/|$)/])) {
      await bot.visit(path);
      await bot.exploreTabs();
    }
    bot.report(testInfo);
  });

  test("a demo não deixa gravar nada", async ({ page }) => {
    await enterDemo(page, "aluno");
    const res = await page.request.post("/api/e2e-demo-escrita", { data: { teste: true } });
    expect(res.status()).toBe(403);
    expect(res.headers()["x-kfs-demo"]).toBe("readonly");
  });

  test("sair da demo termina a sessão", async ({ page }) => {
    await enterDemo(page, "aluno");
    await page.goto("/demo/sair", { timeout: 120_000 });
    await page.goto("/dashboard", { timeout: 120_000 });
    await expect(page).not.toHaveURL(/\/dashboard/);
  });
});
