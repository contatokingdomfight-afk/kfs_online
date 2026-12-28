/**
 * Verificação do site na Google Search Console: não apagar, senão perde-se o acesso.
 * É uma rota e não um ficheiro em public/ porque a Cloudflare redireciona os .html estáticos.
 */
export const dynamic = "force-static";

export function GET() {
  return new Response("google-site-verification: google9cb39fea2914bcd5.html", {
    headers: { "Content-Type": "text/html; charset=utf-8" },
  });
}
