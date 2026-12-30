/**
 * Entrada do Worker no Cloudflare: o `fetch` é o do OpenNext; o `scheduled` substitui os
 * crons do vercel.json (Cron Triggers em wrangler.jsonc, horas em UTC como na Vercel).
 * Cada cron chama a rota /api/cron/* com `Authorization: Bearer <CRON_SECRET>`, tal como a Vercel.
 */
// @ts-expect-error — gerado por `opennextjs-cloudflare build`
import { default as handler } from "../.open-next/worker.js";
import { isImageRequest, serveImage } from "./images";

type Env = { CRON_SECRET?: string; NEXT_PUBLIC_SITE_URL?: string };
type Ctx = { waitUntil(p: Promise<unknown>): void };

/** Mesma tabela do vercel.json (manter as duas em sincronia enquanto ambas existirem). */
const CRON_ROUTES: Record<string, string[]> = {
  "0 6 * * *": ["/api/cron/lesson-reminders"],
  "30 7 * * *": ["/api/cron/payment-suspension", "/api/cron/todo-weekly-email?ritmo=diario"],
  "0 6 1 * *": ["/api/cron/generate-monthly-payments?force=1"],
  "0 8 * * MON": ["/api/cron/insurance-expiry-check", "/api/cron/financial-weekly-alert", "/api/cron/todo-weekly-email"],
  "0 9 * * *": ["/api/cron/reengagement-check", "/api/cron/arena-tournament"],
  "0 3 * * *": ["/api/cron/xp-snapshot"],
  "0 7 * * *": ["/api/cron/revolut-sync"],
  "0 10 * * *": ["/api/cron/autopay-daily"],
};

export default {
  async fetch(request: Request, env: Env, ctx: Ctx): Promise<Response> {
    if (!isImageRequest(request)) return handler.fetch(request, env, ctx);
    const edgeCache = (caches as unknown as { default: Parameters<typeof serveImage>[2] }).default;
    return serveImage(request, ctx, edgeCache, () => handler.fetch(request, env, ctx));
  },

  async scheduled(event: { cron: string }, env: Env, ctx: Ctx) {
    const origin = env.NEXT_PUBLIC_SITE_URL ?? "https://www.kingdomfight.com";
    for (const path of CRON_ROUTES[event.cron] ?? []) {
      const req = new Request(new URL(path, origin), {
        headers: { authorization: `Bearer ${env.CRON_SECRET ?? ""}`, "user-agent": "cloudflare-cron" },
      });
      ctx.waitUntil(
        Promise.resolve(handler.fetch(req, env, ctx)).then(async (res: Response) => {
          if (!res.ok) console.error(`cron ${path} → ${res.status}: ${(await res.text()).slice(0, 300)}`);
        }),
      );
    }
  },
};
