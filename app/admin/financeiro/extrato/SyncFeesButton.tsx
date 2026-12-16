"use client";

import { useActionState } from "react";
import { syncRevolutFeesNow, type FeeSyncState } from "./actions";

/** Lê as taxas da Revolut já (normalmente faz-se sozinho todos os dias às 7h). */
export function SyncFeesButton() {
  const [state, action, pending] = useActionState<FeeSyncState | null>(syncRevolutFeesNow, null);
  return (
    <form action={action} style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
      <button type="submit" className="btn btn-secondary" disabled={pending} style={{ fontSize: 13, padding: "5px 12px" }}>
        {pending ? "A ler a Revolut…" : "Ler taxas da Revolut"}
      </button>
      {state?.message && <span style={{ fontSize: 12.5, color: "var(--text-secondary)" }}>{state.message}</span>}
      {state?.error && <span style={{ fontSize: 12.5, color: "var(--danger)" }}>{state.error}</span>}
    </form>
  );
}
