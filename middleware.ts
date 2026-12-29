import { createServerClient } from "@supabase/ssr";
import { NextResponse, NextRequest } from "next/server";
import * as Sentry from "@sentry/nextjs";
import {
  REMEMBER_DEVICE_COOKIE_NAME,
  rememberLongSessionFromCookieValue,
  resolveSupabaseCookieOptions,
} from "@/lib/supabase/cookie-options";
import { edgeCacheDelete, edgeCacheGet, edgeCacheSet } from "@/lib/edge-ttl-cache";
import { isKnownAppRoute } from "@/lib/app-route-segments";
import { isShopOnlyAllowedApi, isShopOnlyUser } from "@/lib/auth/shop-only";
import { STUDENT_GATE_REFRESH_COOKIE, studentGateCacheKey } from "@/lib/student-gate-cache";
import { DEMO_READONLY_MESSAGE, isDemoAllowedWrite, isDemoEmail } from "@/lib/demo";

/** TTL do cache do "gate" do aluno (onboarding/termo/contrato/pagamento) — ver DOCS do plano de custo. */
const STUDENT_GATE_CACHE_TTL_MS = 10_000;
/** InsuranceSettings é config global de admin, muda raramente — TTL bem mais folgado, chave fixa. */
const INSURANCE_SETTINGS_CACHE_TTL_MS = 5 * 60_000;

/** Inclui `/auth/update-password`: link do email de reset traz `?code=`; tem de ser público antes da sessão existir. */
const publicPaths = [
  "/",
  "/en",
  "/sign-in",
  "/sign-up",
  "/aula-experimental",
  "/lista_espera",
  "/timer",
  "/arbitragem",
  "/julgamento",
  "/demo",
  "/auth/callback",
  "/auth/confirm",
  "/auth/forgot-password",
  "/auth/update-password",
  "/auth/verify-email",
  "/termos",
  "/privacidade",
  "/modalidades",
  "/loja",
  "/academy",
  "/certificado",
  "/muay-thai-sintra",
  "/boxe-sintra",
  "/kickboxing-sintra",
  "/jiu-jitsu-sintra",
  "/mma-sintra",
  /** Imagem de partilha (WhatsApp, Facebook, Google): quem a pede não tem sessão. */
  "/opengraph-image",
  "/robots.txt",
  "/sitemap.xml",
  /** Verificação do site na Google Search Console. */
  "/google9cb39fea2914bcd5.html",
  "/diagnostico-sessao",
];

/** Aluno sem plano: onboarding, escolher plano, adesão, callback OAuth e free tier. */
const studentAllowedWithoutPlanPrefixes = [
  "/onboarding",
  "/escolher-plano",
  "/adesao",
  "/auth/callback",
  "/auth/confirm",
  "/auth/update-password",
];

function isPublicBrowserPath(pathname: string) {
  if (pathname === "/t" || pathname.startsWith("/t/")) return true;
  return publicPaths.some((path) => pathname === path || pathname.startsWith(`${path}/`));
}

function isPublicApiPath(pathname: string) {
  return pathname === "/api/stripe/webhook" || pathname === "/api/revolut/webhook" || pathname === "/api/revolut/merchant-webhook" || pathname.startsWith("/api/cron/");
}

function isStudentAllowedWithoutPlan(pathname: string) {
  return studentAllowedWithoutPlanPrefixes.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

function isOnboardingPath(pathname: string) {
  return pathname === "/onboarding" || pathname.startsWith("/onboarding/");
}

function isAdesaoPath(pathname: string) {
  return pathname === "/adesao" || pathname.startsWith("/adesao/");
}

/**
 * Com a adesão por concluir, o aluno pode ver a página inicial (só leitura): é lá que aparece o
 * cartão «Conclui a tua adesão». Só GET/HEAD — Server Actions da página (Vou/Não vou, etc.) são
 * POST e continuam bloqueadas; todas as outras rotas continuam a ir para /adesao.
 */
function isReadOnlyDashboardHome(request: NextRequest): boolean {
  if (request.nextUrl.pathname !== "/dashboard") return false;
  if (request.method !== "GET" && request.method !== "HEAD") return false;
  return !request.headers.has("next-action");
}

/** Espelha lib/enrollment-form.ts#isEnrollmentFormCurrent — duplicado aqui (em vez de importar
 * lib/enrollment-form.ts) para não puxar as suas dependências pesadas (lib/family-tuition,
 * lib/lesson-utils) para o bundle Edge do middleware. Manter em sincronia se a lógica de
 * versão do comprovativo mudar. */
function isEnrollmentFormCurrentLite(
  row: { formCompleted?: boolean; formVersion?: string | null } | null | undefined,
  currentVersion: string
): boolean {
  if (!row?.formCompleted) return false;
  const version = row.formVersion ?? "";
  if (!version || version === "legacy") return true;
  return version === currentVersion;
}

/** Free tier: explora agenda (só leitura), biblioteca em pré-visualização e perfil; check-in mostra mensagem se sem plano. */
function isStudentFreeTierPath(pathname: string) {
  if (pathname === "/dashboard") return true;
  if (pathname.startsWith("/dashboard/biblioteca")) return true;
  if (pathname.startsWith("/dashboard/perfil")) return true;
  if (pathname.startsWith("/dashboard/documentos-adesao")) return true;
  if (pathname.startsWith("/dashboard/bem-estar")) return true;
  if (pathname === "/dashboard/treino") return true;
  if (pathname === "/dashboard/conta") return true;
  if (pathname.startsWith("/check-in/")) return true;
  return false;
}

/** Checkout Stripe: aluno autenticado ainda sem planId. */
function isStripeCheckoutApi(pathname: string) {
  return pathname === "/api/stripe/create-checkout-session";
}

/** Pagamento na escola pendente — início e área financeira até 1.º PAID. */
function isStudentAwaitingSchoolPaymentPath(pathname: string) {
  if (pathname === "/dashboard") return true;
  return pathname === "/dashboard/financeiro" || pathname.startsWith("/dashboard/financeiro/");
}

/**
 * Bots enviam POST multipart/form-data malformado; o Next.js tenta parsear como Server Action → 500.
 * Ver https://github.com/vercel/next.js/issues/81760
 */
function rejectMalformedMultipartPost(request: NextRequest): NextResponse | null {
  if (request.method !== "POST") return null;

  const contentType = request.headers.get("content-type") ?? "";
  if (!contentType.startsWith("multipart/form-data")) return null;

  const contentLength = request.headers.get("content-length");
  if (!contentLength || contentLength === "0") {
    return new NextResponse(null, { status: 400 });
  }
  if (!contentType.includes("boundary=")) {
    return new NextResponse(null, { status: 400 });
  }
  return null;
}

/**
 * Redireciona preservando cookies que `getUser()` possa ter renovado em `response`.
 * `NextResponse.redirect()` cria uma resposta nova — sem isto, um token renovado fica
 * só na resposta descartada; o browser guarda o antigo, que o Supabase já invalidou
 * (rotação de refresh token) — próximo pedido falha e força logout. Alunos passam por
 * vários redirects (onboarding/waiver/escolher-plano/gate de pagamento), por isso eram
 * os mais afectados.
 */
function redirectPreservingCookies(response: NextResponse, url: URL | string): NextResponse {
  const redirectResponse = NextResponse.redirect(url);
  response.cookies.getAll().forEach((cookie) => {
    redirectResponse.cookies.set(cookie);
  });
  return redirectResponse;
}

/** Páginas públicas só-leitura sem Server Actions — POST é scanner/bot. */
const STATIC_PUBLIC_POST_BLOCKED = new Set(["/", "/termos", "/privacidade"]);

function rejectPostToStaticPublicPage(request: NextRequest, pathname: string): NextResponse | null {
  if (request.method !== "POST" || !STATIC_PUBLIC_POST_BLOCKED.has(pathname)) return null;
  if (request.headers.get("next-action")) return null;
  return new NextResponse(null, { status: 405 });
}

export async function middleware(request: NextRequest) {
  const pathname = request.nextUrl.pathname;

  const malformedMultipart = rejectMalformedMultipartPost(request);
  if (malformedMultipart) return malformedMultipart;

  const staticPostBlocked = rejectPostToStaticPublicPage(request, pathname);
  if (staticPostBlocked) return staticPostBlocked;

  function withKfsPathname(r: NextRequest) {
    const h = new Headers(r.headers);
    h.set("x-kfs-pathname", r.nextUrl.pathname);
    return new NextRequest(r, { headers: h });
  }

  /** Playground interno de silhueta: nunca em produção na Vercel. */
  if (pathname.startsWith("/dev/") && process.env.VERCEL_ENV === "production") {
    return new NextResponse(null, { status: 404 });
  }

  /**
   * OAuth (Google): se a Site URL no Supabase for só `http://localhost:3000` (ou raiz em prod.),
   * o utilizador volta a `/?code=...` em vez de `/auth/callback?code=...`.
   * O redirect na página inicial pode falhar com cache; aqui garantimos a rota de troca de código.
   */
  if (pathname === "/" && request.nextUrl.searchParams.has("code")) {
    const dest = request.nextUrl.clone();
    dest.pathname = "/auth/callback";
    return NextResponse.redirect(dest);
  }

  /** Home estática: a versão inglesa vive em /en; o visitante continua a ver «/». */
  if (pathname === "/" && request.cookies.get("kfs-locale")?.value === "en") {
    const dest = request.nextUrl.clone();
    dest.pathname = "/en";
    return NextResponse.rewrite(dest);
  }

  /**
   * OAuth callback: não refrescar sessão no middleware — o PKCE code-verifier tem de
   * chegar intacto ao handler de troca; getUser() aqui causava exchange_failed intermitente
   * (sobretudo PWA/mobile: 1.ª tentativa falha, 2.ª funciona).
   */
  if (pathname === "/auth/callback" || pathname.startsWith("/auth/callback/")) {
    return NextResponse.next({ request: withKfsPathname(request) });
  }

  /** Confirmação por email (token_hash/verifyOtp) — mesma razão do /auth/callback acima. */
  if (pathname === "/auth/confirm" || pathname.startsWith("/auth/confirm/")) {
    return NextResponse.next({ request: withKfsPathname(request) });
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!supabaseUrl || !supabaseAnonKey) {
    console.error(
      "[middleware] Variáveis NEXT_PUBLIC_SUPABASE_URL ou NEXT_PUBLIC_SUPABASE_ANON_KEY em falta — verifica o ambiente (ex.: Vercel → Settings → Environment Variables)."
    );
    if (isPublicBrowserPath(pathname) || isPublicApiPath(pathname)) {
      return NextResponse.next({ request: withKfsPathname(request) });
    }
    const u = request.nextUrl.clone();
    u.pathname = "/sign-in";
    u.search = "";
    return NextResponse.redirect(u);
  }

  try {
    /**
     * Importante (Supabase + Next.js): ao refrescar a sessão, o cliente escreve cookies.
     * Só `response.cookies.set` não actualiza o pedido que os Server Components vão ler —
     * é preciso também `request.cookies.set` e recriar `NextResponse.next({ request })`.
     * Caso contrário o middleware vê o utilizador e o layout recebe cookies antigos →
     * `getUser()` falha e aparece `?reason=no-db-user`.
     */
    let response = NextResponse.next({ request: withKfsPathname(request) });

    const rememberLong = rememberLongSessionFromCookieValue(request.cookies.get(REMEMBER_DEVICE_COOKIE_NAME)?.value);
    const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
      cookieOptions: resolveSupabaseCookieOptions(rememberLong),
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet: { name: string; value: string; options?: Record<string, unknown> }[]) {
          // RequestCookies só aceita name+value; atributos (path, secure…) vão na resposta.
          cookiesToSet.forEach(({ name, value }) => {
            request.cookies.set(name, value);
          });
          response = NextResponse.next({ request: withKfsPathname(request) });
          cookiesToSet.forEach(({ name, value, options }) => {
            response.cookies.set(name, value, options as Parameters<typeof response.cookies.set>[2]);
          });
        },
      },
    });

    // `getUser()` valida o JWT com o Auth e renova tokens em cookie quando expiram
    // (preferível a `getSession()`, que só lê cookies sem garantir refresh).
    //
    // Cold start de PWA (app fechado de verdade no telemóvel, não só em 2.º plano — o processo
    // é morto e a rede/DNS/TLS ainda não estão "quentes" ao reabrir) faz `getUser()` falhar por
    // erro de rede, indistinguível de "sem sessão". Uma única retentativa imediata falhava quase
    // sempre pela mesma razão (rede ainda não pronta) e deslogava à força utilizadores com sessão
    // válida — via Sentry "middleware: sessão existente mas getUser() falhou (logout forçado)".
    // Só vale a pena esperar/repetir quando o erro não tem `status` HTTP (falha de rede/fetch);
    // uma sessão genuinamente inválida/expirada vem com status (401/403) e falha sempre da mesma
    // forma, pelo que aí não compensa atrasar a resposta.
    // 3 tentativas (~2.7s no pior caso) em vez de 2 (~1s): em 4G/dados móveis logo após reabrir a
    // app, o 1º pedido (DNS+TLS a frio) pode ainda não ter respondido dentro de 1s — continuava a
    // deslogar sessões válidas nesse intervalo.
    let { data: userData, error: userError } = await supabase.auth.getUser();
    const RETRY_DELAYS_MS = [400, 900, 1400];
    for (const delayMs of RETRY_DELAYS_MS) {
      if (userData?.user || !userError) break;
      const status = (userError as { status?: number } | null)?.status;
      if (status) break; // erro determinístico (sessão inválida/expirada) — repetir não ajuda.
      await new Promise((resolve) => setTimeout(resolve, delayMs));
      ({ data: userData, error: userError } = await supabase.auth.getUser());
    }
    const user = userData?.user ?? null;

    // Contas demo (só leitura): nenhuma escrita chega aos handlers/server actions.
    if (
      user &&
      request.method !== "GET" &&
      request.method !== "HEAD" &&
      isDemoEmail(user.email) &&
      !isDemoAllowedWrite(pathname)
    ) {
      return NextResponse.json(
        { error: DEMO_READONLY_MESSAGE, demo: true },
        { status: 403, headers: { "x-kfs-demo": "readonly" } }
      );
    }

    if (isPublicApiPath(pathname)) {
      return response;
    }

    if (!user) {
      // Telemetria só quando havia cookie de sessão (logout à força) — visitas
      // anónimas normais a rotas protegidas não têm este cookie e não interessam aqui.
      const hadAuthCookie = request.cookies.getAll().some((c) => /^sb-.*-auth-token/.test(c.name));
      if (hadAuthCookie) {
        Sentry.captureMessage("middleware: sessão existente mas getUser() falhou (logout forçado)", {
          level: "warning",
          tags: { pathname },
          extra: {
            userErrorMessage: userError?.message ?? null,
            userErrorName: (userError as { name?: string } | null)?.name ?? null,
            userErrorStatus: (userError as { status?: number } | null)?.status ?? null,
            userAgent: request.headers.get("user-agent") ?? "",
          },
        });
      }
      if (isPublicBrowserPath(pathname)) {
        return response;
      }
      /** Endereço que não existe: 404 a sério (Google e links antigos), em vez do login. */
      if (!isKnownAppRoute(pathname)) {
        const missing = request.nextUrl.clone();
        missing.pathname = "/pagina-nao-encontrada";
        missing.search = "";
        return NextResponse.rewrite(missing);
      }
      const url = request.nextUrl.clone();
      url.pathname = "/sign-in";
      url.searchParams.set("reason", "middleware-no-user");
      if (pathname.startsWith("/check-in/")) {
        url.searchParams.set("next", pathname);
      } else if (["/admin/a-tratar", "/admin/tarefas", "/admin/metas"].some((p) => pathname === p || pathname.startsWith(`${p}/`))) {
        // Links dos e-mails do admin: depois do login, voltar ao mesmo sítio.
        url.search = "";
        url.searchParams.set("reason", "middleware-no-user");
        url.searchParams.set("next", pathname + request.nextUrl.search);
      }
      return redirectPreservingCookies(response, url);
    }

    if (isStripeCheckoutApi(pathname)) {
      return response;
    }

    /**
     * `Student` embutido na mesma query poupa uma ida-e-volta ao Supabase por navegação.
     * O nome da FK é obrigatório: Student tem duas FKs para User (userId e
     * physicalDocumentsFiledByUserId) e, sem ele, o PostgREST recusa o embed — dbUser vinha
     * null e o gate inteiro (onboarding/adesão/pagamento) ficava desligado sem aviso.
     */
    const { data: dbUser, error: dbUserError } = await supabase
      .from("User")
      .select("id, role, Student!Student_userId_fkey(id, schoolId, planId, adminGrantedFullAccess, physicalDocumentsFiledAt, syntheticLoginEmail)")
      .eq("authUserId", user.id)
      .maybeSingle();

    if (dbUserError) {
      Sentry.captureMessage("middleware: falha a ler User/Student (gate do aluno ignorado)", {
        level: "error",
        tags: { pathname },
        extra: { message: dbUserError.message, code: dbUserError.code ?? null },
      });
    }

    if (!dbUser) {
      return response;
    }

    if (pathname.startsWith("/api/admin/") && dbUser.role !== "ADMIN") {
      return NextResponse.json({ error: "Não autorizado." }, { status: 403 });
    }

    if (dbUser.role === "ADMIN" || dbUser.role === "COACH") {
      return response;
    }

    if (dbUser.role !== "ALUNO") {
      return response;
    }

    // Conta «só loja» (registou-se a comprar na Academy/Loja): só áreas públicas e checkout.
    if (isShopOnlyUser(user)) {
      if (isPublicBrowserPath(pathname) || isShopOnlyAllowedApi(pathname)) return response;
      if (pathname.startsWith("/api/")) {
        return NextResponse.json({ error: "Não autorizado." }, { status: 403 });
      }
      const url = request.nextUrl.clone();
      url.pathname = "/academy";
      url.search = "";
      return redirectPreservingCookies(response, url);
    }

    const studentRows = (dbUser as { Student?: unknown }).Student;
    const student = (Array.isArray(studentRows) ? studentRows[0] : studentRows) as
      | { id: string; schoolId?: string | null; planId: string | null; adminGrantedFullAccess: boolean; physicalDocumentsFiledAt?: string | null; syntheticLoginEmail?: boolean | null }
      | null
      | undefined;

    if (!student?.id) {
      return response;
    }

    /**
     * "Gate" do aluno (onboarding/termo/contrato/pagamento) muda só por acção de admin —
     * cache curto por studentId evita repetir 4-6 queries em navegações seguidas (incl.
     * prefetch do <Link>). `getUser()` acima e a árvore de redirects abaixo continuam a
     * correr sempre — só a busca destes dados é que pode vir do cache.
     */
    const gateCacheKey = studentGateCacheKey(student.id);
    const gateRefreshStudentId = request.cookies.get(STUDENT_GATE_REFRESH_COOKIE)?.value;
    if (gateRefreshStudentId === student.id) {
      edgeCacheDelete(gateCacheKey);
      response.cookies.set(STUDENT_GATE_REFRESH_COOKIE, "", { path: "/", maxAge: 0 });
    }

    let gate = edgeCacheGet<{ onboardingDone: boolean; documentsSigned: boolean; hasAccess: boolean; paymentStepPending?: boolean }>(gateCacheKey);

    if (!gate) {
      /** Precisa de InsuranceSettings mesmo sem plano (para validar versão do comprovativo/contrato
       * de alunos de aula avulsa); import dinâmico mantém o bundle Edge leve. */
      const insuranceSettingsPromise = import("@/lib/insurance-settings").then(async (mod) => {
        let settings = edgeCacheGet<Awaited<ReturnType<typeof mod.getInsuranceSettings>>>("insurance-settings:global");
        if (!settings) {
          settings = await mod.getInsuranceSettings(supabase);
          edgeCacheSet("insurance-settings:global", settings, INSURANCE_SETTINGS_CACHE_TTL_MS);
        }
        return { mod, settings };
      });

      const [{ data: profile }, { data: waiver }, { data: agreement }, { data: enrollmentForm }, insuranceResult] =
        await Promise.all([
          supabase
            .from("StudentProfile")
            .select("hasCompletedOnboarding")
            .eq("studentId", student.id)
            .maybeSingle(),
          supabase.from("StudentWaiver").select("waiverSigned").eq("studentId", student.id).maybeSingle(),
          supabase
            .from("StudentMembershipAgreement")
            .select("agreementSigned, agreementVersion, agreementSignedAt, contractParty")
            .eq("studentId", student.id)
            .maybeSingle(),
          supabase
            .from("StudentEnrollmentForm")
            .select("formCompleted, formVersion, paymentMethod")
            .eq("studentId", student.id)
            .maybeSingle(),
          insuranceSettingsPromise,
        ]);

      const onboardingDone = Boolean(
        (profile as { hasCompletedOnboarding?: boolean } | null)?.hasCompletedOnboarding
      );
      const waiverSigned = Boolean((waiver as { waiverSigned?: boolean } | null)?.waiverSigned);

      let documentsSigned = false;
      let hasAccess = false;
      if (onboardingDone) {
        const { mod, settings } = insuranceResult;
        const agreementCurrent = mod.isMembershipAgreementCurrent(
          agreement as { agreementSigned?: boolean; agreementVersion?: string | null; contractParty?: unknown } | null,
          settings.membershipAgreementVersion,
          student.schoolId
        );
        const formCurrent = isEnrollmentFormCurrentLite(
          enrollmentForm as { formCompleted?: boolean; formVersion?: string | null } | null,
          settings.enrollmentFormVersion
        );
        // Comprovativo incluído de propósito: são os mesmos 3 documentos que o admin vê em
        // /admin/alunos/[id]/contrato — sem isto, um aluno podia ter waiver+contrato assinados
        // mas nunca ter preenchido o comprovativo e ainda assim passar no gate.
        // Papel arquivado pelo admin conta como os 3 documentos concluídos.
        documentsSigned = Boolean(student.physicalDocumentsFiledAt) || (waiverSigned && agreementCurrent && formCurrent);

        // hasAccess (gate de pagamento de mensalidade) só se aplica a quem tem plano —
        // aluno sem plano paga por sessão avulsa (lib/extra-sessions-grant.ts), fora deste gate.
        if (student.planId && documentsSigned) {
          const { studentHasPaymentUnlock } = await import("@/lib/family-payment-gate");
          const agreementSignedAt =
            (agreement as { agreementSignedAt?: string | null } | null)?.agreementSignedAt ?? null;
          // adminGrantedFullAccess é aplicado à parte (fora do cache, vem sempre fresco do Student) — aqui é sempre false.
          hasAccess = await studentHasPaymentUnlock(supabase, student.id, false, agreementSignedAt);
        }
      }

      // Assinou tudo mas saiu do último passo da adesão (/adesao/pagamento) sem o concluir: a ficha
      // do aluno já não grava a forma de pagamento, só esse passo. Papel arquivado pelo admin fica de fora.
      const paymentStepPending =
        Boolean(student.planId) &&
        documentsSigned &&
        !hasAccess &&
        !student.physicalDocumentsFiledAt &&
        !(enrollmentForm as { paymentMethod?: string | null } | null)?.paymentMethod;

      gate = { onboardingDone, documentsSigned, hasAccess, paymentStepPending };
      edgeCacheSet(gateCacheKey, gate, STUDENT_GATE_CACHE_TTL_MS);
    }

    const { onboardingDone, documentsSigned, hasAccess, paymentStepPending } = gate;

    if (!onboardingDone && !isOnboardingPath(pathname) && !isPublicBrowserPath(pathname)) {
      const url = request.nextUrl.clone();
      url.pathname = "/onboarding";
      url.search = "";
      return redirectPreservingCookies(response, url);
    }

    /**
     * `onboardingDone` é pré-requisito mais alto na prioridade — só verificar
     * termo/contrato/pagamento depois de concluído. Sem isto, um aluno com `planId`
     * atribuído mas ainda sem onboarding (ex.: membro de plano família criado
     * directamente pelo admin) entra em ciclo: /onboarding → (tem plano, docs por
     * assinar) → /adesao → (onboarding por concluir) → /onboarding → ...
     */
    if (student.planId && onboardingDone) {
      if (!documentsSigned) {
        // /dashboard/perfil fica acessível porque o comprovativo de adesão pode
        // exigir que o aluno complete lá dados em falta (nome, data de nascimento)
        // antes de conseguir avançar — sem isto, o link fica preso a redirecionar
        // sempre de volta para /adesao.
        if (
          isAdesaoPath(pathname) ||
          pathname.startsWith("/api/adesao/") ||
          pathname === "/dashboard/perfil" ||
          pathname.startsWith("/dashboard/perfil/") ||
          isReadOnlyDashboardHome(request)
        ) {
          return response;
        }
        // Uma API não pode ser redirecionada para uma página (o POST seria reenviado
        // para /adesao e interpretado como uma Server Action inválida) — devolve JSON.
        if (pathname.startsWith("/api/")) {
          return NextResponse.json(
            { error: "Assina os documentos de adesão antes de continuar." },
            { status: 403 }
          );
        }
        const url = request.nextUrl.clone();
        url.pathname = "/adesao";
        url.search = "";
        return redirectPreservingCookies(response, url);
      }

      const adminFree = Boolean((student as { adminGrantedFullAccess?: boolean }).adminGrantedFullAccess);
      if (!adminFree) {
        if (!hasAccess && paymentStepPending) {
          // Voltou sem concluir o pagamento da adesão: retoma em /adesao/pagamento. O Financeiro e o
          // perfil continuam abertos (é para lá que /adesao/pagamento manda quando não há nada a pagar).
          if (
            isStudentAllowedWithoutPlan(pathname) ||
            pathname === "/dashboard/financeiro" ||
            pathname.startsWith("/dashboard/financeiro/") ||
            pathname === "/dashboard/perfil" ||
            pathname.startsWith("/dashboard/perfil/")
          ) {
            return response;
          }
          if (pathname.startsWith("/api/")) {
            return NextResponse.json({ error: "Conclui o pagamento da adesão para continuar." }, { status: 403 });
          }
          const url = request.nextUrl.clone();
          url.pathname = "/adesao/pagamento";
          url.search = "";
          return redirectPreservingCookies(response, url);
        }
        if (!hasAccess) {
          // Rotas de onboarding/adesão/escolher-plano e a área de pagamento não podem
          // ser bloqueadas pelo gate; caso contrário o check de documentos assinados
          // (acima) e o gate entram em ciclo infinito (/adesao ↔ /dashboard/financeiro).
          if (isStudentAwaitingSchoolPaymentPath(pathname) || isStudentAllowedWithoutPlan(pathname)) {
            return response;
          }
          if (pathname.startsWith("/api/")) {
            return NextResponse.json(
              { error: "Efectua o pagamento na secretaria para desbloquear o acesso." },
              { status: 403 }
            );
          }
          const url = request.nextUrl.clone();
          url.pathname = "/dashboard/financeiro";
          url.search = "";
          url.searchParams.set("pagamento_escola", "1");
          return redirectPreservingCookies(response, url);
        }
      }

      return response;
    }

    /**
     * Aluno sem plano (drop-in/avulso, ou experimental convertido sem plano atribuído) mas já
     * onboarded: sem este bloco cai direto no free-tier abaixo (que inclui /dashboard) sem
     * nunca ser confrontado com comprovativo/contrato/termo — alunos criados via
     * drop-in-actions.ts entram com StudentProfile.hasCompletedOnboarding já true e zero
     * documentos assinados.
     *
     * Espelha o bloco `student.planId && onboardingDone` acima: mesmas excepções (/adesao,
     * /api/adesao/, /dashboard/perfil). /escolher-plano fica de propósito FORA da excepção —
     * um aluno sem plano com documentos por assinar é enviado para /adesao primeiro, tal como
     * já acontece hoje para quem tem plano e documentos pendentes tenta ir a /escolher-plano.
     * Não consulta isStudentFreeTierPath/isStudentAllowedWithoutPlan de propósito, para a
     * redirecção acontecer a partir de qualquer página (incl. /dashboard), como pedido.
     *
     * Não pode reintroduzir ciclo: /adesao já não bloqueia por falta de planId (ver
     * app/adesao/page.tsx, enrollment-actions.ts, actions.ts), por isso esta página nunca
     * manda este aluno de volta para /escolher-plano nem para /dashboard.
     */
    // Só a aula avulsa criada pela secretaria (login com email gerado) vai direto à adesão sem plano.
    // Quem se regista sozinho escolhe primeiro o plano (cai no /escolher-plano mais abaixo) e só
    // depois assina — senão a adesão aparecia como «Aula avulsa» com mensalidade 0 €.
    if (!student.planId && student.syntheticLoginEmail && onboardingDone && !documentsSigned) {
      if (
        isAdesaoPath(pathname) ||
        pathname.startsWith("/api/adesao/") ||
        pathname === "/dashboard/perfil" ||
        pathname.startsWith("/dashboard/perfil/") ||
        isReadOnlyDashboardHome(request)
      ) {
        return response;
      }
      if (pathname.startsWith("/api/")) {
        return NextResponse.json(
          { error: "Assina os documentos de adesão antes de continuar." },
          { status: 403 }
        );
      }
      const url = request.nextUrl.clone();
      url.pathname = "/adesao";
      url.search = "";
      return redirectPreservingCookies(response, url);
    }

    if (isStudentAllowedWithoutPlan(pathname) || isStudentFreeTierPath(pathname)) {
      return response;
    }

    // Tem planId mas ainda não concluiu onboarding/termo (bloco acima ficou de fora por
    // isso) — não é o caso "sem plano nenhum" abaixo; a rota já foi validada pelos checks
    // de onboarding/waiver mais acima, por isso deixa passar em vez de mandar para
    // escolher-plano (que seria enganoso, ela já tem um plano).
    if (student.planId) {
      return response;
    }

    if (pathname === "/api/profile/avatar") {
      return response;
    }

    if (pathname.startsWith("/api/")) {
      return NextResponse.json({ error: "É necessário um plano ativo. Escolhe um plano para continuar." }, { status: 403 });
    }

    const url = request.nextUrl.clone();
    url.pathname = "/escolher-plano";
    url.search = "";
    return redirectPreservingCookies(response, url);
  } catch (err) {
    console.error("[middleware] Erro não tratado (Edge):", err);
    if (isPublicBrowserPath(pathname) || isPublicApiPath(pathname)) {
      return NextResponse.next({ request: withKfsPathname(request) });
    }
    const fallback = request.nextUrl.clone();
    fallback.pathname = "/sign-in";
    fallback.search = "";
    fallback.searchParams.set("error", "middleware");
    return NextResponse.redirect(fallback);
  }
}

export const config = {
  matcher: [
    /* PWA: sw.js e manifest não podem ser interceptados (instalação / Lighthouse) */
    "/((?!_next/static|_next/image|favicon.ico|robots.txt|sitemap.xml|sw\\.js|manifest\\.webmanifest|.*\\.(?:svg|png|jpg|jpeg|gif|webp|mp4|webm|mov)$).*)",
  ],
};
