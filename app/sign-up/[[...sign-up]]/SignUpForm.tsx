"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { persistRememberDeviceChoice } from "@/lib/auth/remember-device";
import { isShopNextPath, SHOP_ONLY_METADATA_KEY } from "@/lib/auth/shop-only";
import { buildAuthCallbackUrl } from "@/lib/auth/oauth-callback-url";
import { openOAuthAuthorizeUrl } from "@/lib/capacitor-open-oauth";
import { translateAuthErrorMessage } from "@/lib/auth/auth-error-messages";
import { isSuspiciousName } from "@/lib/auth/suspicious-name";
import { TurnstileWidget, captchaOptions, turnstileEnabled } from "@/components/TurnstileWidget";
import { getTranslations } from "@/lib/i18n";
import type { Locale } from "@/lib/i18n";

export function SignUpForm({ initialLocale, initialNext }: { initialLocale: Locale; initialNext?: string | null }) {
  const t = getTranslations(initialLocale);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [rememberDevice, setRememberDevice] = useState(true);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [captchaReset, setCaptchaReset] = useState(0);
  const router = useRouter();

  async function handleGoogleSignIn() {
    setError(null);
    setGoogleLoading(true);
    persistRememberDeviceChoice(rememberDevice);
    const supabase = createClient();
    const origin = typeof window !== "undefined" ? window.location.origin : "";
    const nextPath = initialNext && initialNext.startsWith("/") ? initialNext : "/dashboard";
    const { data, error: err } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: buildAuthCallbackUrl(origin, nextPath) },
    });
    if (err) {
      setGoogleLoading(false);
      setError(translateAuthErrorMessage(err.message, initialLocale));
      return;
    }
    if (data?.url) {
      await openOAuthAuthorizeUrl(data.url);
      setGoogleLoading(false);
      return;
    }
    setGoogleLoading(false);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!acceptedTerms) {
      setError(t("signUpTermsRequired"));
      return;
    }
    if (isSuspiciousName(name)) {
      setError(
        initialLocale === "en"
          ? "Please enter your real name (first and last name)."
          : "Introduz o teu nome real (nome e apelido)."
      );
      return;
    }
    setLoading(true);
    persistRememberDeviceChoice(rememberDevice);
    const supabase = createClient();
    const origin = typeof window !== "undefined" ? window.location.origin : "";
    const nextPath = initialNext && initialNext.startsWith("/") ? initialNext : "/onboarding";
    const { data, error: err } = await supabase.auth.signUp({
      email,
      password,
      options: {
        ...captchaOptions(captchaToken),
        data: { full_name: name.trim() || undefined, ...(isShopNextPath(initialNext) ? { [SHOP_ONLY_METADATA_KEY]: true } : {}) },
        // Vai parar a `{{ .RedirectTo }}` no template de confirmação — ver app/auth/confirm/route.ts
        // (não usa /auth/callback aqui de propósito: PKCE exige o code-verifier no mesmo browser que
        // pediu o signup, o que falha quando o link é aberto noutro contexto, ex.: Mail do iPhone).
        emailRedirectTo: `${origin}${nextPath}`,
      },
    });
    setLoading(false);
    if (err) {
      setCaptchaReset((n) => n + 1);
      setError(translateAuthErrorMessage(err.message, initialLocale));
      return;
    }
    if (data?.session) {
      const target = initialNext && initialNext.startsWith("/") ? initialNext : "/onboarding";
      router.push(target);
      router.refresh();
      return;
    }
    router.push(`/auth/verify-email?email=${encodeURIComponent(email)}`);
  }

  return (
    <main className="min-h-screen flex flex-col items-center justify-center p-6 bg-bg">
      <div className="container-mobile">
        <h1 className="text-mobile-lg font-semibold text-center mb-6" style={{ color: "var(--text-primary)" }}>
          {t("signUp")}
        </h1>
        <button
          type="button"
          onClick={handleGoogleSignIn}
          disabled={googleLoading}
          className="btn btn-secondary w-full flex items-center justify-center gap-2 mb-4"
          aria-label={t("signInWithGoogle")}
        >
          <GoogleIcon />
          {googleLoading ? (initialLocale === "en" ? "Redirecting…" : "A redirecionar…") : t("signInWithGoogle")}
        </button>
        <span className="block text-center text-mobile-sm mb-4" style={{ color: "var(--text-secondary)" }}>
          {initialLocale === "en" ? "or" : "ou"}
        </span>
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <input
            type="text"
            placeholder={t("signUpFullNamePlaceholder")}
              aria-label={t("signUpFullNamePlaceholder")}
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            className="input"
            autoComplete="name"
          />
          <input
            type="email"
            placeholder={t("email")}
              aria-label={t("email")}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            className="input"
          />
          <div style={{ position: "relative" }}>
            <input
              type={showPassword ? "text" : "password"}
              placeholder={t("passwordPlaceholder")}
              aria-label={t("passwordPlaceholder")}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={6}
              className="input"
              style={{ paddingRight: 72 }}
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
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
          {error && (
            <p className="text-mobile-sm" style={{ color: "var(--danger)", margin: 0 }}>
              {error}
            </p>
          )}
          <label className="flex items-start gap-3 text-left cursor-pointer">
            <input
              type="checkbox"
              checked={acceptedTerms}
              onChange={(e) => setAcceptedTerms(e.target.checked)}
              className="h-4 w-4 shrink-0 accent-[var(--primary)] mt-0.5"
              disabled={loading || googleLoading}
            />
            <span className="text-mobile-sm" style={{ color: "var(--text-secondary)", lineHeight: 1.45 }}>
              {initialLocale === "en" ? "I have read and accept the " : "Li e aceito os "}
              <Link href="/termos" className="font-semibold" style={{ color: "var(--primary-text)" }} target="_blank">
                {initialLocale === "en" ? "Terms of Service" : "Termos de Serviço"}
              </Link>
              {initialLocale === "en" ? " and the " : " e a "}
              <Link href="/privacidade" className="font-semibold" style={{ color: "var(--primary-text)" }} target="_blank">
                {initialLocale === "en" ? "Privacy Policy" : "Política de Privacidade"}
              </Link>
              .
            </span>
          </label>
          <TurnstileWidget onToken={setCaptchaToken} resetKey={captchaReset} locale={initialLocale} />
          <button type="submit" disabled={loading || !acceptedTerms || (turnstileEnabled && !captchaToken)} className="btn btn-primary w-full">
            {loading ? t("creatingAccount") : t("signUp")}
          </button>
        </form>
        <label className="mt-4 flex cursor-pointer items-center gap-3 text-left">
          <input
            type="checkbox"
            checked={rememberDevice}
            onChange={(e) => setRememberDevice(e.target.checked)}
            disabled={loading || googleLoading}
            className="h-4 w-4 shrink-0 accent-[var(--primary)]"
          />
          <span className="text-mobile-sm font-medium" style={{ color: "var(--text-primary)" }}>
            {t("rememberDevice")}
          </span>
        </label>
        <p className="text-mobile-base text-center mt-6" style={{ color: "var(--text-secondary)" }}>
          {t("alreadyHaveAccount")}{" "}
          <Link
            href={initialNext && initialNext.startsWith("/") ? `/sign-in?next=${encodeURIComponent(initialNext)}` : "/sign-in"}
            className="font-semibold"
            style={{ color: "var(--primary-text)" }}
          >
            {t("signIn")}
          </Link>
        </p>
        <p className="text-mobile-base text-center mt-3" style={{ color: "var(--text-secondary)" }}>
          <Link href="/auth/forgot-password" style={{ color: "var(--primary-text)", textDecoration: "none" }}>
            {t("loginTrouble")}
          </Link>
        </p>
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
