import { test, expect } from "@playwright/test";
import { Bot } from "./helpers/bot";

test.describe("Smoke público", () => {
  test("homepage carrega", async ({ page }) => {
    await page.goto("/", { timeout: 120_000 });
    await expect(page).toHaveTitle(/PM Team|Kingdom/i);
  });

  test("sign-in carrega", async ({ page }) => {
    await page.goto("/sign-in", { timeout: 120_000 });
    await expect(page.getByRole("button", { name: /^entrar$|^sign in$/i })).toBeVisible();
    await expect(page.getByRole("button", { name: /google/i })).toBeVisible();
  });

  test("manifest PWA existe", async ({ request }) => {
    const res = await request.get("/manifest.webmanifest");
    expect(res.ok()).toBeTruthy();
  });

  test("robots e sitemap respondem", async ({ request }) => {
    expect((await request.get("/robots.txt")).ok()).toBeTruthy();
    expect((await request.get("/sitemap.xml")).ok()).toBeTruthy();
  });
});

const PUBLIC_PAGES = [
  "/",
  "/en",
  "/sign-in",
  "/sign-up",
  "/auth/forgot-password",
  // /loja fica de fora: está oculta de propósito (STORE_ENABLED em lib/retail/store-flag.ts → 404).
  "/academy",
  "/modalidades",
  "/aula-experimental",
  "/muay-thai-sintra",
  "/boxe-sintra",
  "/jiu-jitsu-sintra",
  "/kickboxing-sintra",
  "/mma-sintra",
  "/timer",
  "/lista_espera",
  "/privacidade",
  "/termos",
];

test("bot visita todas as páginas públicas", async ({ page }, testInfo) => {
  test.setTimeout(10 * 60_000);
  const bot = new Bot(page);
  for (const path of PUBLIC_PAGES) await bot.visit(path);
  bot.report(testInfo);
});

test("página inexistente não dá erro 500 (sem sessão vai para o login)", async ({ page }) => {
  const res = await page.goto("/esta-pagina-nao-existe-e2e", { timeout: 120_000 });
  expect(res?.status() ?? 0).toBeLessThan(500);
  await expect(page).toHaveURL(/\/sign-in|esta-pagina-nao-existe/);
});
