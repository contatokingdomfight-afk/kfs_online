"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";

/** Mês atual em Lisboa (AAAA-MM). */
export function lisbonMonthNow(): string {
  return new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Lisbon" }).slice(0, 7);
}

function shift(month: string, delta: number): string {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 15));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

function label(month: string): string {
  const [y, m] = month.split("-").map(Number);
  const s = new Date(Date.UTC(y, m - 1, 15)).toLocaleDateString("pt-PT", { month: "short", year: "numeric", timeZone: "UTC" }).replace(".", "").replace(" de ", " ");
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** «‹ Dez 2026 ›»: um só mês para todo o financeiro (vai no endereço como ?month= e passa entre separadores). */
export function FinanceMonthStepper() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const now = lisbonMonthNow();
  const raw = params.get("month") ?? "";
  const month = /^\d{4}-(0[1-9]|1[0-2])$/.test(raw) && raw <= now ? raw : now;

  const go = (m: string) => {
    const next = new URLSearchParams(params.toString());
    if (m === now) next.delete("month");
    else next.set("month", m);
    // Filtros e erros de outra vista não fazem sentido noutro mês.
    next.delete("f");
    const qs = next.toString();
    router.push(qs ? `${pathname}?${qs}` : pathname);
  };

  const btn: React.CSSProperties = {
    width: 32,
    height: 32,
    borderRadius: "50%",
    border: 0,
    background: "none",
    color: "var(--text-secondary)",
    fontSize: 18,
    lineHeight: 1,
    cursor: "pointer",
  };

  return (
    <div
      role="group"
      aria-label="Mês do financeiro"
      style={{ display: "inline-flex", alignItems: "center", gap: 2, padding: 3, borderRadius: 999, background: "var(--bg-secondary)", border: "1px solid var(--border)" }}
    >
      <button type="button" style={btn} onClick={() => go(shift(month, -1))} aria-label="Mês anterior">
        ‹
      </button>
      <strong style={{ minWidth: 78, textAlign: "center", fontSize: 13.5, fontVariantNumeric: "tabular-nums" }}>{label(month)}</strong>
      <button
        type="button"
        style={{ ...btn, opacity: month >= now ? 0.25 : 1, cursor: month >= now ? "default" : "pointer" }}
        onClick={() => month < now && go(shift(month, 1))}
        disabled={month >= now}
        aria-label="Mês seguinte"
      >
        ›
      </button>
    </div>
  );
}
