"use client";

import Link from "next/link";
import { startTransition, useActionState, useState } from "react";
import { PaymentMethodSelect } from "@/components/admin/PaymentMethodSelect";
import { baseWithoutVat, round2 } from "@/lib/coach-revenue";
import { formatEur } from "@/lib/finance/format";
import { parseDecimalAmount } from "@/lib/parse-decimal-amount";
import type { PersonalCoachOption } from "@/lib/personal-training";
import { registerPersonalPack, type PersonalPackResult } from "./personal-actions";

const field: React.CSSProperties = { display: "flex", flexDirection: "column", gap: 4 };
const caption: React.CSSProperties = { fontSize: 13, color: "var(--text-secondary)" };
const line: React.CSSProperties = { display: "flex", justifyContent: "space-between", gap: 12, fontSize: 14 };

/** Pacote de aulas personal: valor, professor, data e a conta já feita. */
export function PersonalPackForm({
  studentId,
  options,
  defaultCoachId,
  defaultAmount,
  today,
}: {
  studentId: string;
  options: PersonalCoachOption[];
  defaultCoachId: string | null;
  defaultAmount: string;
  today: string;
}) {
  const [state, action, pending] = useActionState<PersonalPackResult, FormData>(registerPersonalPack, null);
  const [amount, setAmount] = useState(defaultAmount);
  const [coachId, setCoachId] = useState(options.some((o) => o.id === defaultCoachId) ? defaultCoachId! : "");
  const [paidOn, setPaidOn] = useState(today);

  if (options.length === 0) {
    return (
      <p style={{ margin: 0, fontSize: 14 }}>
        Nenhum professor desta escola tem percentagem de aulas personal.{" "}
        <Link href="/admin/coaches" style={{ color: "var(--primary-text)", fontWeight: 600 }}>
          Definir na ficha do professor
        </Link>
      </p>
    );
  }

  const coach = options.find((o) => o.id === coachId);
  const value = parseDecimalAmount(amount) ?? 0;
  const base = baseWithoutVat(value);
  const share = coach ? round2((base * coach.sharePct) / 100) : 0;

  return (
    <form
      // Envio manual: com `action={…}` o React limpa o formulário quando há erro.
      onSubmit={(e) => {
        e.preventDefault();
        if (pending) return;
        const data = new FormData(e.currentTarget);
        startTransition(() => action(data));
      }}
      style={{ display: "flex", flexDirection: "column", gap: 16 }}
    >
      <input type="hidden" name="studentId" value={studentId} />
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(200px, 100%), 1fr))", gap: 14 }}>
        <label style={field}>
          <span style={caption}>Valor do pacote (€) *</span>
          <input name="amount" required inputMode="decimal" autoComplete="off" placeholder="264,00" className="input mobile-form-field-scroll" value={amount} onChange={(e) => setAmount(e.target.value)} />
        </label>
        <label style={field}>
          <span style={caption}>Professor *</span>
          <select name="coachId" required className="input mobile-form-field-scroll" value={coachId} onChange={(e) => setCoachId(e.target.value)}>
            <option value="" disabled>
              Escolhe o professor
            </option>
            {options.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name} · {String(o.sharePct).replace(".", ",")}%
              </option>
            ))}
          </select>
        </label>
        <label style={field}>
          <span style={caption}>Recebido em *</span>
          <input type="date" name="paidOn" required max={today} className="input mobile-form-field-scroll" value={paidOn} onChange={(e) => setPaidOn(e.target.value)} />
        </label>
        <PaymentMethodSelect label="Forma de pagamento" defaultValue="TRANSFER" />
      </div>

      {value > 0 && coach && (
        <div style={{ background: "var(--surface)", border: "1px solid var(--border)", borderRadius: "var(--radius-md)", padding: 12, display: "grid", gap: 6 }}>
          <div style={line}>
            <span style={{ color: "var(--text-secondary)" }}>Valor sem IVA</span>
            <strong>{formatEur(base)}</strong>
          </div>
          <div style={line}>
            <span style={{ color: "var(--text-secondary)" }}>
              {coach.name} ({String(coach.sharePct).replace(".", ",")}%)
            </span>
            <strong>{formatEur(share)}</strong>
          </div>
          <div style={{ ...line, borderTop: "1px solid var(--border)", paddingTop: 8 }}>
            <strong>Fica para a escola</strong>
            <strong style={{ color: "var(--success)" }}>{formatEur(round2(base - share))}</strong>
          </div>
        </div>
      )}
      <p style={{ margin: 0, fontSize: 12.5, color: "var(--text-secondary)" }}>
        A percentagem fica gravada neste pacote: se a mudares mais tarde, este não muda. Podes registar vários pacotes no mesmo mês.
      </p>
      {state?.error && (
        <p role="alert" style={{ margin: 0, fontSize: 14, color: "var(--danger)" }}>
          {state.error}
        </p>
      )}
      <div className="mobile-form-sticky-actions" style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
        <button type="submit" className="btn btn-primary" disabled={pending}>
          {pending ? "A guardar…" : "Registar pacote"}
        </button>
        <Link href="/admin/financeiro" className="btn btn-secondary" style={{ textDecoration: "none" }}>
          Cancelar
        </Link>
      </div>
    </form>
  );
}
