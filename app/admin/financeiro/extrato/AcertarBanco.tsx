"use client";

import { formatEur } from "@/lib/finance/format";
import { useState, useTransition } from "react";
import { saveBankReconciliation } from "./actions";

const eur = formatEur;

/** Mete o saldo que a Revolut mostra e vê logo se bate com a conta registada na plataforma. */
export function AcertarBanco({ bankTotal, lastAt }: { bankTotal: number; lastAt: string | null }) {
  const [open, setOpen] = useState(false);
  const [saved, setSaved] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [value, setValue] = useState("");
  const real = parseFloat(value.replace(/\s/g, "").replace(/\.(?=\d{3}(\D|$))/g, "").replace(",", "."));
  const diff = Number.isFinite(real) ? Math.round((real - bankTotal) * 100) / 100 : null;

  return (
    <div
      className="card"
      style={{
        padding: "12px 14px",
        display: "flex",
        flexWrap: "wrap",
        alignItems: "center",
        gap: 10,
        background: "color-mix(in srgb, var(--success) 6%, var(--bg-secondary))",
        borderColor: "color-mix(in srgb, var(--success) 30%, var(--border))",
      }}
    >
      <div style={{ flex: "1 1 220px", minWidth: 0 }}>
        <strong style={{ display: "block" }}>Acertar com o banco</strong>
        <span style={{ fontSize: 12.5, color: "var(--text-secondary)" }}>
          Mete o saldo que a Revolut mostra; a plataforma diz se bate com a conta registada.
          {lastAt ? ` Último acerto: ${new Date(lastAt).toLocaleDateString("pt-PT", { day: "2-digit", month: "2-digit", year: "numeric" })}.` : " Ainda sem acertos guardados."}
        </span>
      </div>
      {!open ? (
        <button type="button" className="btn btn-secondary" onClick={() => setOpen(true)}>
          Acertar
        </button>
      ) : (
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 10, flexBasis: "100%" }}>
          <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13.5 }}>
            Saldo na Revolut
            <input
              className="input"
              inputMode="decimal"
              placeholder="0,00"
              value={value}
              onChange={(e) => setValue(e.target.value)}
              style={{ width: 130 }}
              autoFocus
            />
          </label>
          {diff !== null &&
            (Math.abs(diff) < 0.01 ? (
              <span style={{ color: "var(--success)", fontWeight: 600 }}>✓ Bate certo com a plataforma ({eur(bankTotal)}).</span>
            ) : (
              <span style={{ color: "var(--warning)", fontSize: 13.5 }}>
                {diff > 0 ? (
                  <>
                    O banco tem <strong>{eur(diff)} a mais</strong>: falta lançar entradas (ou um depósito de espécie).
                  </>
                ) : (
                  <>
                    O banco tem <strong>{eur(-diff)} a menos</strong>: falta lançar saídas (despesas, taxas da Revolut) ou há um pagamento marcado na forma errada.
                  </>
                )}
              </span>
            ))}
          {diff !== null && !saved && (
            <button
              type="button"
              className="btn btn-secondary"
              disabled={pending}
              style={{ fontSize: 13, padding: "5px 12px" }}
              onClick={() =>
                startTransition(async () => {
                  const r = await saveBankReconciliation(real);
                  setSaved(r.error ? `⚠ ${r.error}` : "✓ Acerto guardado.");
                })
              }
            >
              {pending ? "A guardar…" : "Guardar acerto"}
            </button>
          )}
          {saved && <span style={{ fontSize: 13, color: saved.startsWith("✓") ? "var(--success)" : "var(--danger)" }}>{saved}</span>}
        </div>
      )}
    </div>
  );
}
