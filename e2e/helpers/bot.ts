import { expect, type Page, type TestInfo } from "@playwright/test";

/**
 * Ferramentas do «bot»: visita uma página como uma pessoa faria e regista tudo o que corre mal
 * (erros de JavaScript, respostas 5xx, ecrã «Algo correu mal», página 404, redireção para o login).
 */

const ERROR_TEXTS = [/Algo correu mal/i, /Internal Server Error/i, /Application error/i, /This page could not be found/i];

/** Erros de consola que não interessam (ruído do dev/terceiros). */
const IGNORED_CONSOLE = [
  /Download the React DevTools/i,
  /\[HMR\]/i,
  /\[Fast Refresh\]/i,
  /favicon/i,
  /Failed to load resource.*(403|401)/i, // demo só leitura / pedidos sem sessão
  /sentry/i,
  /google|gtag|analytics|clarity|facebook|hotjar/i,
];

export type Problem = { page: string; kind: string; detail: string };

export class Bot {
  readonly problems: Problem[] = [];
  /** Páginas que demoraram > 30 s (em `next dev` é quase sempre a 1.ª compilação — só aviso). */
  readonly slow: string[] = [];
  private current = "";

  constructor(private readonly page: Page) {
    page.on("pageerror", (err) => this.add("erro JavaScript", err.message));
    page.on("console", (msg) => {
      if (msg.type() !== "error") return;
      const text = msg.text();
      if (IGNORED_CONSOLE.some((re) => re.test(text))) return;
      this.add("consola", text.slice(0, 300));
    });
    page.on("response", (res) => {
      if (res.status() < 500) return;
      const url = res.url();
      if (!url.startsWith(new URL(page.url() || "http://x").origin)) return;
      this.add(`HTTP ${res.status()}`, url);
    });
  }

  private add(kind: string, detail: string) {
    this.problems.push({ page: this.current || this.page.url(), kind, detail });
  }

  /** Abre a página, espera que estabilize e confirma que não é um ecrã de erro. */
  async visit(path: string, opts: { expectPath?: RegExp; allowRedirect?: boolean } = {}) {
    this.current = path;
    const started = Date.now();
    const res = await this.page
      .goto(path, { waitUntil: "domcontentloaded", timeout: 180_000 })
      .catch((err: Error) => {
        this.add("não abriu", `${path}: ${err.message.split("\n")[0]}`);
        return null;
      });
    if (!res) return;
    const secs = (Date.now() - started) / 1000;
    if (secs > 30) this.slow.push(`${path} (${secs.toFixed(0)} s)`);
    await this.page.waitForLoadState("networkidle", { timeout: 20_000 }).catch(() => {});

    const status = res?.status() ?? 0;
    if (status >= 400) this.add(`HTTP ${status}`, path);

    const finalPath = new URL(this.page.url()).pathname;
    if (/^\/sign-in/.test(finalPath) && !/^\/sign-in/.test(path)) {
      this.add("sessão perdida", `${path} → ${finalPath}`);
    } else if (opts.expectPath && !opts.expectPath.test(finalPath) && !opts.allowRedirect) {
      this.add("redireção inesperada", `${path} → ${finalPath}`);
    }

    const body = (await this.page.locator("body").innerText().catch(() => "")) ?? "";
    for (const re of ERROR_TEXTS) {
      if (re.test(body)) this.add("ecrã de erro", `${path} mostra «${re.source}»`);
    }
    if (body.trim().length < 20) this.add("página vazia", path);
  }

  /**
   * Interage com a página: carrega em cada separador (role=tab) e abre cada <details>,
   * como um utilizador curioso. Só clica em elementos que não gravam nada.
   */
  async exploreTabs(max = 8) {
    const tabs = this.page.getByRole("tab");
    const count = Math.min(await tabs.count(), max);
    for (let i = 0; i < count; i++) {
      const tab = tabs.nth(i);
      if (!(await tab.isVisible().catch(() => false))) continue;
      const name = (await tab.innerText().catch(() => "")).trim().slice(0, 40);
      const before = this.current;
      this.current = `${before} [separador «${name}»]`;
      await tab.click({ timeout: 5_000 }).catch(() => {});
      await this.page.waitForLoadState("networkidle", { timeout: 10_000 }).catch(() => {});
      const body = await this.page.locator("body").innerText().catch(() => "");
      if (/Algo correu mal/i.test(body)) this.add("ecrã de erro", this.current);
      this.current = before;
    }
  }

  /** Falha o teste com uma lista legível de tudo o que correu mal. */
  report(testInfo: TestInfo) {
    const unique = new Map<string, Problem>();
    for (const p of this.problems) unique.set(`${p.page}|${p.kind}|${p.detail}`, p);
    const list = [...unique.values()];
    if (this.slow.length) {
      console.log(`⚠ Páginas lentas: ${this.slow.join(", ")}`);
      testInfo.annotations.push({ type: "lentas", description: this.slow.join(", ") });
    }
    if (list.length) {
      testInfo.annotations.push({ type: "problemas", description: String(list.length) });
    }
    const text = list.map((p) => `• ${p.page} — ${p.kind}: ${p.detail}`).join("\n");
    expect(list, `O bot encontrou ${list.length} problema(s):\n${text}`).toHaveLength(0);
  }
}

/** Fecha banners (instalar app, cookies) que tapam os botões. */
export async function dismissOverlays(page: Page) {
  for (const name of [/agora não|not now/i, /^aceitar$|^accept$|só essenciais|recusar/i]) {
    const btn = page.getByRole("button", { name }).first();
    if (await btn.isVisible({ timeout: 1_500 }).catch(() => false)) await btn.click().catch(() => {});
  }
}

/** Entra como aluno/professor da Escola Demo (sem palavra-passe, só leitura). */
export async function enterDemo(page: Page, como: "aluno" | "professor") {
  await page.goto(`/demo/entrar?como=${como}`, { timeout: 120_000 });
  const home = como === "aluno" ? /\/dashboard/ : /\/coach/;
  await page.waitForURL(home, { timeout: 120_000 });
  await dismissOverlays(page);
}

/** Login normal com email + palavra-passe. */
export async function signIn(page: Page, email: string, password: string) {
  await page.goto("/sign-in", { timeout: 120_000 });
  await dismissOverlays(page);
  await page.getByRole("textbox", { name: /^email$/i }).fill(email);
  await page.getByRole("textbox", { name: /^senha$|password/i }).fill(password);
  await page.getByRole("button", { name: /^entrar$|^sign in$/i }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/sign-in"), { timeout: 120_000 });
  await dismissOverlays(page);
}
