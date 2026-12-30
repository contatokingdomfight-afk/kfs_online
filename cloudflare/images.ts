/**
 * /_next/image na Cloudflare: o binding IMAGES redimensiona, mas não guarda o resultado nem envia Cache-Control.
 * Aqui guardamos cada versão 30 dias (cache da Cloudflare + browser) e, se a transformação falhar
 * (ex.: limite mensal gratuito de 5000 versões, erro 9422), mostramos a foto original.
 */
type Ctx = { waitUntil(p: Promise<unknown>): void };
type EdgeCache = { match(r: Request): Promise<Response | undefined>; put(r: Request, res: Response): Promise<void> };

const MAX_AGE = 2592000;

export function isImageRequest(request: Request): boolean {
  return request.method === "GET" && /^\/_next\/image\/?$/.test(new URL(request.url).pathname);
}

/** Só devolve origens que o site já aceita (ficheiros próprios e Storage público do Supabase). */
export function originalImageUrl(requestUrl: string): string | null {
  const reqUrl = new URL(requestUrl);
  const raw = reqUrl.searchParams.get("url");
  if (!raw) return null;
  try {
    const u = new URL(raw, reqUrl);
    if (raw.startsWith("/")) return u.origin === reqUrl.origin && !u.pathname.startsWith("/_next/image") ? u.href : null;
    const ok = u.protocol === "https:" && u.hostname.endsWith(".supabase.co") && u.pathname.startsWith("/storage/v1/object/public/");
    return ok ? u.href : null;
  } catch {
    return null;
  }
}

export async function serveImage(request: Request, ctx: Ctx, cache: EdgeCache, render: () => Promise<Response>): Promise<Response> {
  const keyUrl = new URL(request.url);
  keyUrl.searchParams.set("_fmt", request.headers.get("accept")?.includes("image/webp") ? "webp" : "orig");
  const key = new Request(keyUrl.href);
  const hit = await cache.match(key).catch(() => undefined);
  if (hit) return hit;

  let res: Response | null = null;
  try {
    res = await render();
  } catch (e) {
    console.error("imagem: a transformação falhou", e);
  }
  if (res?.ok) {
    const out = new Response(res.body, res);
    out.headers.set("Cache-Control", `public, max-age=${MAX_AGE}`);
    ctx.waitUntil(cache.put(key, out.clone()).catch(() => undefined));
    return out;
  }
  if (res && res.status < 500) return res; // pedido inválido ou foto inexistente
  const original = originalImageUrl(request.url);
  if (original) return new Response(null, { status: 302, headers: { Location: original, "Cache-Control": "no-store" } });
  return res ?? new Response("Imagem indisponível", { status: 502 });
}
