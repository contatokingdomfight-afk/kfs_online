"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Settings } from "lucide-react";
import {
  setThemeCookieValue,
  setLocaleCookieValue,
  type Theme,
  type Locale,
  LOCALE_CHANGE_EVENT,
} from "@/lib/theme-locale";

const label: Record<Locale, { theme: string; light: string; dark: string; lang: string; pt: string; en: string }> = {
  pt: {
    theme: "Tema",
    light: "Claro",
    dark: "Escuro",
    lang: "Idioma",
    pt: "PT",
    en: "EN",
  },
  en: {
    theme: "Theme",
    light: "Light",
    dark: "Dark",
    lang: "Language",
    pt: "PT",
    en: "EN",
  },
};

export function ThemeLocaleSwitcher({
  initialTheme,
  initialLocale,
  variant = "fixed",
}: {
  initialTheme: Theme;
  initialLocale: Locale;
  variant?: "fixed" | "inline";
}) {
  const router = useRouter();
  const [currentTheme, setCurrentTheme] = useState<Theme>(initialTheme);
  const [currentLocale, setCurrentLocale] = useState<Locale>(initialLocale);
  useEffect(() => setCurrentTheme(initialTheme), [initialTheme]);
  useEffect(() => setCurrentLocale(initialLocale), [initialLocale]);
  const t = label[currentLocale];
  const [isExpanded, setIsExpanded] = useState(false);

  function setTheme(theme: Theme) {
    document.cookie = setThemeCookieValue(theme);
    document.documentElement.setAttribute("data-theme", theme);
    setCurrentTheme(theme);
    router.refresh();
  }

  function setLocale(locale: Locale) {
    document.cookie = setLocaleCookieValue(locale);
    document.documentElement.setAttribute("lang", locale);
    setCurrentLocale(locale);
    window.dispatchEvent(new Event(LOCALE_CHANGE_EVENT));
    router.refresh();
  }

  const wrapper: React.CSSProperties =
    variant === "inline"
      ? {
          display: "flex",
          flexWrap: "wrap",
          gap: "10px 16px",
          padding: "10px 16px",
          marginTop: "auto",
          borderTop: "1px solid var(--border)",
        }
      : {
          display: "flex",
          alignItems: "center",
          gap: 12,
          padding: "8px 12px",
          borderRadius: 10,
          backgroundColor: "var(--bg-secondary)",
          border: "1px solid var(--border)",
          boxShadow: "0 2px 8px rgba(0,0,0,0.15)",
        };

  const group: React.CSSProperties = {
    display: "flex",
    alignItems: "center",
    gap: 6,
  };

  const groupLabel: React.CSSProperties = {
    fontSize: 12,
    color: "var(--text-secondary)",
    marginRight: 4,
  };

  const btn: React.CSSProperties = {
    padding: "6px 10px",
    fontSize: 12,
    fontWeight: 500,
    border: "1px solid var(--border)",
    borderRadius: 6,
    cursor: "pointer",
    backgroundColor: "var(--bg)",
    color: "var(--text-primary)",
  };

  const btnActive: React.CSSProperties = {
    ...btn,
    backgroundColor: "var(--primary)",
    borderColor: "var(--primary)",
    color: "#fff",
  };

  const separator = variant === "inline" ? null : (
    <div style={{ width: 1, height: 20, backgroundColor: "var(--border)" }} />
  );

  const showMinimized = variant === "fixed" && !isExpanded;

  if (variant === "fixed" && showMinimized) {
    return (
      <button
        type="button"
        onClick={() => setIsExpanded(true)}
        className="fixed bottom-4 right-4 z-[9999] flex h-12 w-12 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--bg-secondary)] shadow-md md:bottom-auto md:top-3 md:right-3"
        style={{ boxShadow: "0 2px 8px rgba(0,0,0,0.15)" }}
        aria-label="Abrir tema e idioma"
        title="Tema e idioma"
      >
        <Settings size={18} aria-hidden />
      </button>
    );
  }

  return (
    <div
      style={variant === "fixed" ? undefined : wrapper}
      className={
        variant === "fixed"
          ? "fixed bottom-4 right-4 z-[9999] flex items-center gap-3 rounded-[10px] border border-[var(--border)] bg-[var(--bg-secondary)] p-2 shadow-md md:bottom-auto md:top-3 md:right-3"
          : undefined
      }
      role="group"
      aria-label="Tema e idioma"
    >
      {variant === "fixed" && (
        <button
          type="button"
          onClick={() => setIsExpanded(false)}
          className="ml-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-[var(--border)] bg-[var(--bg)] text-[var(--text-secondary)] hover:bg-[var(--bg)]"
          aria-label="Recolher"
          title="Recolher"
        >
          <span style={{ fontSize: 14, lineHeight: 1 }}>−</span>
        </button>
      )}
      <div style={variant === "inline" ? { ...group, flexDirection: "column" as const, alignItems: "stretch", gap: 6 } : group}>
        <span style={groupLabel}>{t.theme}</span>
        <div style={{ display: "flex", gap: 6 }}>
          <button
            type="button"
            style={currentTheme === "dark" ? btnActive : btn}
            onClick={() => setTheme("dark")}
            aria-pressed={currentTheme === "dark"}
          >
            {t.dark}
          </button>
          <button
            type="button"
            style={currentTheme === "light" ? btnActive : btn}
            onClick={() => setTheme("light")}
            aria-pressed={currentTheme === "light"}
          >
            {t.light}
          </button>
        </div>
      </div>
      {separator}
      <div style={variant === "inline" ? { ...group, flexDirection: "column" as const, alignItems: "stretch", gap: 6 } : group}>
        <span style={groupLabel}>{t.lang}</span>
        <div style={{ display: "flex", gap: 6 }}>
          <button
            type="button"
            style={currentLocale === "pt" ? btnActive : btn}
            onClick={() => setLocale("pt")}
            aria-pressed={currentLocale === "pt"}
          >
            {t.pt}
          </button>
          <button
            type="button"
            style={currentLocale === "en" ? btnActive : btn}
            onClick={() => setLocale("en")}
            aria-pressed={currentLocale === "en"}
          >
            {t.en}
          </button>
        </div>
      </div>
    </div>
  );
}
