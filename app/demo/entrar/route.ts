import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { getAdminClientOrNull } from "@/lib/supabase/admin";
import { DEMO_ACCOUNTS, parseDemoRole } from "@/lib/demo";
import { VIEW_AS_COOKIE } from "@/lib/view-as";
import { resolveSupabaseCookieOptions } from "@/lib/supabase/cookie-options";

/** Cada link novo invalida o anterior da mesma conta: com visitas simultâneas é preciso repetir. */
const MAX_ATTEMPTS = 4;

export const dynamic = "force-dynamic";

/**
 * Entrada na demo sem palavra-passe: gera um magic link para a conta demo (sem enviar email) e
 * troca-o logo aqui pela sessão. Todos os visitantes partilham a conta, por isso validar noutro
 * pedido (/auth/confirm) falhava com «link expirado» quando duas pessoas entravam ao mesmo tempo.
 */
export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const role = parseDemoRole(searchParams.get("como"));
  if (!role) return NextResponse.redirect(new URL("/sign-in", origin));

  const admin = getAdminClientOrNull().client;
  if (!admin) return NextResponse.redirect(new URL("/sign-in?error=demo_unavailable", origin));

  const account = DEMO_ACCOUNTS[role];
  const response = NextResponse.redirect(new URL(account.home, origin));
  const cookieStore = await cookies();
  const supabase = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookieOptions: resolveSupabaseCookieOptions(false),
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll(cookiesToSet: { name: string; value: string; options?: Record<string, unknown> }[]) {
        cookiesToSet.forEach(({ name, value, options }) => {
          response.cookies.set(name, value, options as Parameters<typeof response.cookies.set>[2]);
        });
      },
    },
  });

  let signedIn = false;
  for (let attempt = 0; attempt < MAX_ATTEMPTS && !signedIn; attempt++) {
    if (attempt > 0) await new Promise((r) => setTimeout(r, 100 + Math.random() * 300));
    const { data, error } = await admin.auth.admin.generateLink({ type: "magiclink", email: account.email });
    const tokenHash = data?.properties?.hashed_token;
    if (error || !tokenHash) {
      console.error("[demo] generateLink", error?.message);
      continue;
    }
    const { error: otpError } = await supabase.auth.verifyOtp({ type: "magiclink", token_hash: tokenHash });
    if (otpError) console.warn("[demo] verifyOtp", otpError.message);
    else signedIn = true;
  }
  if (!signedIn) return NextResponse.redirect(new URL("/sign-in?error=demo_unavailable", origin));

  response.headers.set("Cache-Control", "no-store");
  // Um admin que experimente a demo não deve ficar preso no «ver como».
  response.cookies.set(VIEW_AS_COOKIE, "", { path: "/", maxAge: 0 });
  return response;
}
