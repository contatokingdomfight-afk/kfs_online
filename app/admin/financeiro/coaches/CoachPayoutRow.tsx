"use client";

import { formatEur } from "@/lib/finance/format";
import { useActionState, useEffect, useState } from "react";
import { markCoachPayoutPaid, undoCoachPayout, type CoachPayoutResult } from "./actions";
import { paymentMethodLabelPt } from "@/lib/finance-payment-method";
import styles from "./PayCoachDialog.module.css";
import { useRouter } from "next/navigation";
import { useFinanceToast } from "../_components/FinanceToast";

export type CoachPayoutRowView = {
  coachId: string;
  schoolId: string;
  month: string;
  name: string;
  modalities: string;
  studentCount: number;
  received: number;
  /** Já ganho no mês, separado em mensalidades e pacotes personal. */
  parts: { tuition: { amount: number; students: number }; personal: { amount: number; packs: number } };
  forecast: number;
  canMark: boolean;
  /** Forma usada da última vez com este professor (vem escolhida). */
  lastMethod: string;
  /** Dinheiro em espécie registado na secretaria (para avisar se não chega). */
  cashOnHand: number;
  /** Hoje em Lisboa (AAAA-MM-DD). */
  today: string;
  paid: { at: string; by: string; amount: number; method: string | null } | null;
};

const eur = formatEur;

const METHODS: { id: string; label: string; hint: (cash: number) => string }[] = [
  { id: "TRANSFER", label: "Transferência", hint: () => "sai da conta" },
  { id: "CASH", label: "Espécie", hint: (cash) => `sai da secretaria · ${eur(cash)} em mão` },
  { id: "MBWAY", label: "MBWay", hint: () => "sai da conta" },
];

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");
}

export function CoachPayoutRow({ row, first = false }: { row: CoachPayoutRowView; first?: boolean }) {
  const [open, setOpen] = useState(false);
  const [method, setMethod] = useState(row.lastMethod === "CASH" || row.lastMethod === "MBWAY" ? row.lastMethod : "TRANSFER");
  const [markState, markAction, marking] = useActionState<CoachPayoutResult | null, FormData>(markCoachPayoutPaid, null);
  const [undoState, undoAction, undoing] = useActionState<CoachPayoutResult | null, FormData>(undoCoachPayout, null);
  const error = markState?.error ?? undoState?.error;

  const toast = useFinanceToast();
  const router = useRouter();
  useEffect(() => {
    if (!markState?.ok) return;
    setOpen(false);
    toast.show(`${row.name} · ${eur(row.received)} pago`, async () => {
      const fd = new FormData();
      fd.set("coachId", row.coachId);
      fd.set("schoolId", row.schoolId);
      fd.set("month", row.month);
      const r = await undoCoachPayout(null, fd);
      if (r.error) return r.error;
      router.refresh();
    });
    // Só quando o pagamento acaba de ser confirmado.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [markState]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  const hidden = (
    <>
      <input type="hidden" name="coachId" value={row.coachId} />
      <input type="hidden" name="schoolId" value={row.schoolId} />
      <input type="hidden" name="month" value={row.month} />
    </>
  );
  const firstName = row.name.split(/\s+/)[0] ?? row.name;
  const lastLabel = paymentMethodLabelPt(row.lastMethod);
  const { tuition, personal } = row.parts;
  const packsLabel = `${personal.packs} ${personal.packs === 1 ? "pacote" : "pacotes"}`;
  const short = method === "CASH" && row.received > row.cashOnHand;

  return (
    <li className={styles.row} style={first ? { borderTop: 0 } : undefined}>
      <span className={styles.avatar} aria-hidden>
        {initials(row.name)}
      </span>
      <div className={styles.who}>
        <strong>{row.name}</strong>
        <span>
          {row.paid
            ? `✓ Pago ${new Date(row.paid.at).toLocaleDateString("pt-PT", { day: "2-digit", month: "2-digit" })}${row.paid.method ? ` · ${paymentMethodLabelPt(row.paid.method)}` : ""} · ${row.paid.by}`
            : `${row.modalities || "—"} · ${row.studentCount} ${row.studentCount === 1 ? "aluno pago" : "alunos pagos"}`}
        </span>
        {!row.paid && personal.packs > 0 && (
          <span>
            Mensalidades {eur(tuition.amount)} · Personal {eur(personal.amount)} ({packsLabel})
          </span>
        )}
      </div>
      <div className={styles.amount}>
        {eur(row.paid ? row.paid.amount : row.received)}
        {!row.paid && row.forecast > row.received && <small>previsão {eur(row.forecast)}</small>}
      </div>

      {row.paid ? (
        <form action={undoAction}>
          {hidden}
          <button type="submit" className={styles.paidBtn} disabled={undoing} title="Anular pagamento (apaga também a saída no Extrato)">
            {undoing ? "A anular…" : "Anular"}
          </button>
        </form>
      ) : row.canMark && row.received > 0 ? (
        <button type="button" className="btn btn-primary" style={{ fontSize: 13.5, padding: "7px 14px" }} onClick={() => setOpen(true)}>
          Pagar
        </button>
      ) : null}

      {error && !open && (
        <p role="alert" className={styles.error}>
          {error}
        </p>
      )}

      {open && (
        <div className={styles.overlay} onMouseDown={(e) => e.target === e.currentTarget && setOpen(false)}>
          <form action={markAction} className={styles.dialog} role="dialog" aria-modal="true" aria-label={`Pagar a ${row.name}`}>
            {hidden}
            <input type="hidden" name="paymentMethod" value={method} />
            <div className={styles.grab} aria-hidden />
            <h3 className={styles.title}>Pagar a {row.name}</h3>
            <p className={styles.sub}>
              {row.modalities || "—"} · {row.studentCount} {row.studentCount === 1 ? "aluno pago" : "alunos pagos"}
            </p>

            {personal.packs > 0 && (
              <>
                <div className={styles.field}>
                  <span>Mensalidades · {tuition.students} {tuition.students === 1 ? "aluno" : "alunos"}</span>
                  <strong>{eur(tuition.amount)}</strong>
                </div>
                <div className={styles.field}>
                  <span>Aulas personal · {packsLabel}</span>
                  <strong>{eur(personal.amount)}</strong>
                </div>
              </>
            )}
            <div className={styles.field}>
              <span>{personal.packs > 0 ? "A pagar" : "Valor (regras do contrato)"}</span>
              <strong>{eur(row.received)}</strong>
            </div>

            <p className={styles.label}>Como pagaste?</p>
            <div className={styles.methods} role="radiogroup" aria-label="Forma de pagamento">
              {METHODS.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  role="radio"
                  aria-checked={method === m.id}
                  className={`${styles.method} ${method === m.id ? styles.methodOn : ""}`}
                  onClick={() => setMethod(m.id)}
                >
                  {m.label}
                  <small>{m.hint(row.cashOnHand)}</small>
                </button>
              ))}
            </div>
            {row.lastMethod && (
              <p className={styles.hint}>
                Da última vez pagaste a {firstName} por <strong>{lastLabel}</strong>, por isso já vem escolhido.
              </p>
            )}
            {short && (
              <p className={`${styles.hint} ${styles.warn}`}>
                ⚠ Só tens {eur(row.cashOnHand)} em espécie registados. Confirma se há entradas em espécie por lançar.
              </p>
            )}

            <label className={styles.field}>
              <span>Data</span>
              <input type="date" name="paidOn" defaultValue={row.today} max={row.today} className={styles.input} />
            </label>
            <label className={styles.field}>
              <span>Recibo (opcional)</span>
              <input type="file" name="proof" accept="application/pdf,image/png,image/jpeg" className={styles.file} />
            </label>
            <label className={styles.field}>
              <span>Nota (opcional)</span>
              <input name="notes" maxLength={300} className={styles.input} />
            </label>

            <p className={styles.hint}>
              Ao confirmar, {firstName} fica <strong>✓ Pago</strong> e entra no <strong>Extrato</strong> a saída de {eur(row.received)}{" "}
              {method === "CASH" ? "em espécie" : "da conta"}. Se anulares, a saída desaparece também.
            </p>
            {error && (
              <p role="alert" className={styles.error}>
                {error}
              </p>
            )}
            <div className={styles.actions}>
              <button type="button" className="btn btn-secondary" onClick={() => setOpen(false)} disabled={marking}>
                Cancelar
              </button>
              <button type="submit" className="btn btn-primary" disabled={marking} style={{ flex: 2 }}>
                {marking ? "A guardar…" : "Confirmar pagamento"}
              </button>
            </div>
          </form>
        </div>
      )}
    </li>
  );
}
