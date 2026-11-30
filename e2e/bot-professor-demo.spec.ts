import { test } from "@playwright/test";
import { Bot, enterDemo } from "./helpers/bot";
import { listRoutes } from "./helpers/routes";

/**
 * Bot «professor»: entra como André Costa (Escola Demo, só leitura) e percorre toda a área do
 * professor, carregando nos separadores de cada página.
 */
test.describe("Bot professor (Escola Demo)", () => {
  test.setTimeout(20 * 60_000);

  test("percorre todas as páginas do professor", async ({ page }, testInfo) => {
    const bot = new Bot(page);
    await enterDemo(page, "professor");
    for (const path of listRoutes("coach")) {
      await bot.visit(path);
      await bot.exploreTabs();
    }
    bot.report(testInfo);
  });
});
