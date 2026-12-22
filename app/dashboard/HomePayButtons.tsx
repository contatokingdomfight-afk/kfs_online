"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { PAY_LATER_COOKIE } from "./home-pay-cookie";


export function HomePayNowButton({ paymentIds, label, danger }: { paymentIds: string[]; label: string; danger: boolean }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function pay() {
    setError(null);
    setPending(true);
    try {
      const res = await fetch("/api/tuition-checkout", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ paymentIds }) });
      const data = (await res.json().catch(() => ({}))) as { url?: string; error?: string };
      if (res.ok && data.url) {
        window.location.href = data.url;
        return;
      }
      setError(data.error ?? "Não foi possível iniciar o pagamento.");
    } catch {
      setError("Erro de rede. Tenta outra vez.");
    }
    setPending(false);
  }

  return (
    <>
      <button
        type="button"
        onClick={pay}
        disabled={pending}
        style={{ minHeight: 46, borderRadius: 12, border: "none", font: "inherit", fontSize: 15, fontWeight: 800, cursor: pending ? "wait" : "pointer", background: danger ? "var(--danger)" : "#f5c542", color: danger ? "#fff" : "#111", opacity: pending ? 0.7 : 1 }}
      >
        {pending ? "A abrir o pagamento…" : label}
      </button>
      {error ? <span role="alert" style={{ fontSize: 13, color: "var(--danger)" }}>{error}</span> : null}
    </>
  );
}

export function HomePayLaterButton({ today }: { today: string }) {
  const router = useRouter();
  return (
    <button
      type="button"
      onClick={() => {
        document.cookie = `${PAY_LATER_COOKIE}=${today}; path=/; max-age=${2 * 24 * 3600}; samesite=lax`;
        router.refresh();
      }}
      style={{ background: "none", border: "none", font: "inherit", fontSize: 13, color: "var(--text-secondary)", textDecoration: "underline", cursor: "pointer", padding: 4 }}
    >
      Mais tarde
    </button>
  );
}
