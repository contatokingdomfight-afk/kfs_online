import { defineConfig, devices } from "@playwright/test";
import { config } from "dotenv";
import { resolve } from "node:path";

// Contas de teste (admin, etc.) — ficheiro só teu, fora do Git. Ver DOCS/MANUAL_Testes_Bot.md.
config({ path: resolve(process.cwd(), ".env.e2e.local") });

/**
 * Testes E2E («bot» num browser real).
 * Forma simples: `npm run testar:bot` (ver DOCS/MANUAL_Testes_Bot.md).
 * Primeira vez: `npx playwright install chromium`.
 */
export default defineConfig({
  testDir: "e2e",
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: 0,
  workers: 1,
  reporter: [["list"], ["html", { open: "never", outputFolder: "playwright-report" }]],
  use: {
    baseURL: process.env.PLAYWRIGHT_BASE_URL ?? "http://localhost:3000",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    navigationTimeout: 120_000,
  },
  projects: [
    // Computador: páginas públicas, professor, admin.
    { name: "computador", use: { ...devices["Desktop Chrome"] }, testIgnore: /bot-aluno/ },
    // Telemóvel: o que os alunos usam no dia a dia.
    {
      name: "telemovel",
      use: { ...devices["Pixel 5"] },
      testMatch: /(public-smoke|signup-onboarding|bot-aluno)/,
    },
  ],
});
