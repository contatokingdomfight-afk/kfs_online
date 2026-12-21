import { test } from "@playwright/test";
import { Bot, signIn } from "./helpers/bot";
import { listRoutes } from "./helpers/routes";

/**
 * Bot «admin»: faz login com uma conta de administrador e percorre todas as páginas /admin.
 * Só abre páginas e separadores — não carrega em «Guardar», «Apagar», «Enviar», etc.
 *
 * Precisa de PLAYWRIGHT_ADMIN_EMAIL e PLAYWRIGHT_ADMIN_PASSWORD em .env.e2e.local
 * (ficheiro só teu, nunca vai para o Git).
 */
const email = process.env.PLAYWRIGHT_ADMIN_EMAIL ?? "";
const password = process.env.PLAYWRIGHT_ADMIN_PASSWORD ?? "";

test.describe("Bot admin", () => {
  test.skip(!email || !password, "Definir PLAYWRIGHT_ADMIN_EMAIL e PLAYWRIGHT_ADMIN_PASSWORD em .env.e2e.local");
  test.setTimeout(30 * 60_000);

  test("percorre todas as páginas do admin", async ({ page }, testInfo) => {
    const bot = new Bot(page);
    await signIn(page, email, password);
    for (const path of listRoutes("admin", [/\/loja(\/|$)/])) {
      await bot.visit(path);
      await bot.exploreTabs();
    }
    bot.report(testInfo);
  });
});
