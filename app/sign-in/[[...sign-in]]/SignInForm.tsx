"use client";

import { useEffect, useState } from "react";
import { readThemeLocaleFromDocument } from "@/lib/theme-locale";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { persistRememberDeviceChoice } from "@/lib/auth/remember-device";
import { LoadingOverlay } from "@/components/LoadingOverlay";
import { buildAuthCallbackUrl } from "@/lib/auth/oauth-callback-url";
import { openOAuthAuthorizeUrl } from "@/lib/capacitor-open-oauth";
import { isEmailNotConfirmedError } from "@/lib/auth/email-confirmation";
import { translateAuthErrorMessage } from "@/lib/auth/auth-error-messages";
import { TurnstileWidget, captchaOptions, turnstileEnabled } from "@/components/TurnstileWidget";
import { getTranslations } from "@/lib/i18n";
import { BRAND_LOGO_PNG } from "@/lib/brand";
import type { Locale } from "@/lib/i18n";

export function SignInForm() {
  // Língua lida no browser (cookie) para a página poder ser estática.
  const [initialLocale, setInitialLocale] = useState<Locale>("pt");
  useEffect(() => {
    setInitialLocale(readThemeLocaleFromDocument().locale);
  }, []);
  const t = getTranslations(initialLocale);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savePhase, setSavePhase] = useState<"idle" | "saving" | "success">("idle");
  const [rememberDevice, setRememberDevice] = useState(true);
  const [googleLoading, setGoogleLoading] = useState(false);
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextUrl = searchParams.get("next");
  const urlError = searchParams.get("error");
  const accountDeleted = searchParams.get("deleted") === "1";
  const [showResendVerification, setShowResendVerification] = useState(false);
  const [resendMessage, setResendMessage] = useState<string | null>(null);
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [captchaReset, setCaptchaReset] = useState(0);

  const overlayOpen = savePhase !== "idle" || googleLoading;
  const overlayMessage = googleLoading
    ? t("signInOpeningGoogle")
    : savePhase === "success"
      ? t("signInSuccessRedirect")
      : t("signingIn");
  const overlayShowSpinner = googleLoading || savePhase === "saving";

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSavePhase("saving");
    persistRememberDeviceChoice(rememberDevice);
    const supabase = createClient();
    const { error: err } = await supabase.auth.signInWithPassword({
      email,
      password,
      options: captchaOptions(captchaToken),
    });
    if (err) {
      setCaptchaReset((n) => n + 1);
      setSavePhase("idle");
      if (isEmailNotConfirmedError(err.message)) {
        setShowResendVerification(true);
        setError(t("emailNotVerified"));
      } else {
        setShowResendVerification(false);
        setError(translateAuthErrorMessage(err.message, initialLocale));
      }
      return;
    }
    setSavePhase("success");
    const target = nextUrl && nextUrl.startsWith("/") ? nextUrl : "/dashboard";
    router.push(target);
    router.refresh();
  }

  async function handleGoogleSignIn() {
    setError(null);
    setGoogleLoading(true);
    persistRememberDeviceChoice(rememberDevice);
    if (urlError) {
      const qs = nextUrl && nextUrl.startsWith("/") ? `?next=${encodeURIComponent(nextUrl)}` : "";
      router.replace(`/sign-in${qs}`);
    }
    const supabase = createClient();
    const origin = typeof window !== "undefined" ? window.location.origin : "";
    const redirectTo = buildAuthCallbackUrl(origin, nextUrl);
    const { data, error: err } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo },
    });
    if (err) {
      setGoogleLoading(false);
      setError(translateAuthErrorMessage(err.message, initialLocale));
      return;
    }
    if (data?.url) {
      await openOAuthAuthorizeUrl(data.url);
      return;
    }
    setGoogleLoading(false);
  }

  async function handleResendVerification() {
    if (!email.trim()) return;
    setResendMessage(null);
    const supabase = createClient();
    const { error: err } = await supabase.auth.resend({ type: "signup", email: email.trim(), options: captchaOptions(captchaToken) });
    setCaptchaReset((n) => n + 1);
    if (err) {
      setResendMessage(translateAuthErrorMessage(err.message, initialLocale));
      return;
    }
    setResendMessage(t("verifyEmailResent"));
  }

  return (
    <main className="min-h-[100dvh] flex flex-col items-center justify-center px-6 py-4 bg-bg">
      <LoadingOverlay open={overlayOpen} message={overlayMessage} showSpinner={overlayShowSpinner} />

      <div className="container-mobile">
        <Link href="/" aria-label="Kingdom Fight School" className="mx-auto mb-3 block" style={{ width: "min(34vw, 140px, 17dvh)" }}>
          {/* eslint-disable-next-line @next/next/no-img-element -- logo estático */}
          <img
            src={BRAND_LOGO_PNG}
            alt="Kingdom Fight School"
            width={1024}
            height={1024}
            style={{ width: "100%", height: "auto", display: "block" }}
          />
        </Link>
        <h1 className="text-mobile-lg font-semibold text-center mb-4" style={{ color: "var(--text-primary)" }}>
          {t("signIn")}
        </h1>
        {accountDeleted && (
          <p className="text-mobile-sm text-center mb-4" style={{ color: "var(--success)", margin: 0 }}>
            {t("accountDeletedMessage")}
          </p>
        )}
        <button
          type="button"
          onClick={handleGoogleSignIn}
          disabled={googleLoading}
          className="btn btn-secondary w-full flex items-center justify-center gap-2 mb-2"
          aria-label={t("signInWithGoogle")}
        >
          <GoogleIcon />
          {googleLoading ? (initialLocale === "en" ? "Redirecting…" : "A redirecionar…") : t("signInWithGoogle")}
        </button>
        <span className="block text-center text-mobile-sm mb-2" style={{ color: "var(--text-secondary)" }}>
          {initialLocale === "en" ? "or" : "ou"}
        </span>
        <form onSubmit={handleSubmit} className="flex flex-col gap-3">
          <input
            type="email"
            placeholder={t("email")}
              aria-label={t("email")}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            className="input"
            disabled={overlayOpen}
          />
          <div style={{ position: "relative" }}>
            <input
              type={showPassword ? "text" : "password"}
              placeholder={t("passwordPlaceholder")}
              aria-label={t("passwordPlaceholder")}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              className="input"
              disabled={overlayOpen}
              style={{ paddingRight: 72 }}
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              disabled={overlayOpen}
              style={{
                position: "absolute",
                right: 10,
                top: "50%",
                transform: "translateY(-50%)",
                background: "none",
                border: "none",
                padding: "4px 6px",
                color: "var(--text-secondary)",
                fontSize: 13,
                fontWeight: 500,
                cursor: "pointer",
              }}
              aria-label={showPassword ? t("hidePassword") : t("showPassword")}
            >
              {showPassword ? t("hidePassword") : t("showPassword")}
            </button>
          </div>
          <p className="text-mobile-sm text-right" style={{ margin: "-8px 0 0 0" }}>
            <Link href="/auth/forgot-password" style={{ color: "var(--primary-text)", textDecoration: "none" }}>
              {t("forgotPassword")}
            </Link>
          </p>
          {(error || urlError) && (
            <p className="text-mobile-sm" style={{ color: "var(--danger)", margin: 0 }}>
              {error ||
                (urlError === "exchange_failed" && (initialLocale === "en" ? "Login failed. Please try again." : "Falha ao iniciar sessão. Tenta novamente.")) ||
                (urlError === "missing_code" && (initialLocale === "en" ? "Invalid callback." : "Callback inválido.")) ||
                (urlError === "no_user" && (initialLocale === "en" ? "No user returned." : "Sessão não encontrada.")) ||
                (urlError === "verify_failed" &&
                  (initialLocale === "en"
                    ? "This confirmation link already expired or was used. If you already confirmed your account, just log in below."
                    : "Este link de confirmação já expirou ou foi usado. Se já confirmaste a conta, faz login abaixo.")) ||
                (urlError === "missing_token" && (initialLocale === "en" ? "Invalid confirmation link." : "Link de confirmação inválido.")) ||
                (urlError === "demo_unavailable" && (initialLocale === "en" ? "The demo is unavailable right now." : "A demonstração não está disponível agora."))}
            </p>
          )}
          {showResendVerification && (
            <p className="text-mobile-sm" style={{ margin: 0 }}>
              <button
                type="button"
                onClick={handleResendVerification}
                style={{ background: "none", border: "none", padding: 0, color: "var(--primary-text)", fontWeight: 600, cursor: "pointer", textDecoration: "underline" }}
              >
                {t("resendVerificationEmail")}
              </button>
            </p>
          )}
          {resendMessage && (
            <p className="text-mobile-sm" style={{ color: "var(--success)", margin: 0 }}>
              {resendMessage}
            </p>
          )}
          <TurnstileWidget onToken={setCaptchaToken} resetKey={captchaReset} locale={initialLocale} />
          <button type="submit" disabled={overlayOpen || (turnstileEnabled && !captchaToken)} className="btn btn-primary w-full">
            {t("signIn")}
          </button>
        </form>
        <label className="mt-3 flex cursor-pointer items-center gap-3 text-left">
          <input
            type="checkbox"
            checked={rememberDevice}
            onChange={(e) => setRememberDevice(e.target.checked)}
            disabled={overlayOpen}
            className="h-4 w-4 shrink-0 accent-[var(--primary)]"
          />
          <span className="text-mobile-sm font-medium" style={{ color: "var(--text-primary)" }}>
            {t("rememberDevice")}
          </span>
        </label>
        <p className="text-mobile-base text-center mt-4" style={{ color: "var(--text-secondary)" }}>
          {t("noAccountYet")}{" "}
          <Link href="/sign-up" className="font-semibold" style={{ color: "var(--primary-text)" }}>
            {t("signUp")}
          </Link>
        </p>
        <div className="mt-4" style={{ borderTop: "1px solid var(--border)", paddingTop: 12 }}>
          <p className="text-mobile-sm text-center mb-3" style={{ color: "var(--text-secondary)", margin: "0 0 12px" }}>
            {initialLocale === "en" ? "Or explore without an account" : "Ou explora sem conta"}
          </p>
          <div className="grid grid-cols-2 gap-3">
            {/* <a> e não <Link>: a rota gera um link de sessão e não deve ser pré-carregada. */}
            <a href="/demo/entrar?como=aluno" className="btn btn-secondary w-full" rel="nofollow">
              {initialLocale === "en" ? "View as student" : "Ver como aluno"}
            </a>
            <a href="/demo/entrar?como=professor" className="btn btn-secondary w-full" rel="nofollow">
              {initialLocale === "en" ? "View as coach" : "Ver como professor"}
            </a>
          </div>
        </div>
      </div>
    </main>
  );
}

function GoogleIcon() {
  return (
    <svg className="w-5 h-5" viewBox="0 0 24 24" aria-hidden>
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
      />
    </svg>
  );
}
