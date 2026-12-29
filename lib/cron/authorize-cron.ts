import type { NextRequest } from "next/server";

/**
 * Autoriza pedidos a /api/cron/*: só com `Authorization: Bearer <CRON_SECRET>`
 * (é o que o worker da Cloudflare envia, ver cloudflare/worker.ts no ramo de publicação).
 * Sem CRON_SECRET definido recusa tudo. Nunca confiar em cabeçalhos sem segredo (ex.: x-vercel-cron):
 * qualquer pessoa os pode enviar.
 */
export function authorizeCronRequest(request: Pick<NextRequest, "headers">): boolean {
  const secret = process.env.CRON_SECRET?.trim();
  return Boolean(secret) && request.headers.get("authorization") === `Bearer ${secret}`;
}
