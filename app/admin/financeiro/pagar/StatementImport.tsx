"use client";

import { useRef, useState, useTransition } from "react";
import { FileUp } from "lucide-react";
import { EXPENSE_CATEGORIES, EXPENSE_CATEGORY_LABELS_PT } from "@/lib/retail/constants";
import { formatEur } from "@/lib/finance/format";
import { parseStatement, type OutflowMatch } from "@/lib/finance/statement-import";
import { importStatementExpenses, matchStatementOutflows } from "./import-actions";

type Row = OutflowMatch & { key: number; checked: boolean };
type Result = { rows: Row[]; alreadyCount: number; incoming: number; ignored: number };

const dmy = (d: string) => d.split("-").reverse().join("/");

/** Importar extrato (CSV): mostra as saídas da conta que ainda não estão lançadas e só grava as confirmadas. */
export function StatementImport() {
  const fileRef = useRef<HTMLInputElement>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function onFile(file: File | undefined) {
    if (!file) return;
    setError(null);
    setDone(null);
    setResult(null);
    startTransition(async () => {
      try {
        // Lido aqui no browser: só as saídas seguem para o servidor.
        const parsed = parseStatement(await file.text());
        if (parsed.error) return setError(parsed.error);
        if (parsed.outflows.length === 0) return setError("Este extrato não tem saídas concluídas em euros.");
        const res = await matchStatementOutflows(parsed.outflows);
        if ("error" in res) return setError(res.error);
        const { incoming, notCompleted, otherCurrency, unreadable } = parsed.skipped;
        setResult({
          rows: res.missing.map((m, key) => ({ ...m, key, checked: m.status === "new" })),
          alreadyCount: res.alreadyCount,
          incoming,
          ignored: notCompleted + otherCurrency + unreadable,
        });
      } catch {
        setError("Não foi possível ler o ficheiro. Tenta outra vez.");
      }
    });
  }

  const patch = (key: number, p: Partial<Row>) => setResult((r) => r && { ...r, rows: r.rows.map((x) => (x.key === key ? { ...x, ...p } : x)) });
  const selected = result?.rows.filter((r) => r.checked) ?? [];
  const total = selected.reduce((a, r) => a + r.amount, 0);

  function confirm() {
    setError(null);
    startTransition(async () => {
      try {
        const res = await importStatementExpenses(selected.map(({ date, amount, description, category, fixed }) => ({ date, amount, description, category, fixed })));
        if ("error" in res) return setError(res.error);
        setResult(null);
        setDone(`${res.count} ${res.count === 1 ? "despesa lançada" : "despesas lançadas"} a partir do extrato.`);
      } catch {
        setError("Não foi possível confirmar. Vê a lista de despesas antes de tentar outra vez.");
      }
    });
  }

  return (
    <section className="card" style={{ padding: "clamp(14px, 4vw, 18px)", display: "flex", flexDirection: "column", gap: 12 }}>
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 10 }}>
        <div style={{ flex: "1 1 220px", minWidth: 0 }}>
          <h2 style={{ margin: 0, fontSize: 17, fontWeight: 700 }}>Importar extrato</h2>
          <p style={{ margin: "2px 0 0", fontSize: 13, color: "var(--text-secondary)" }}>Extrato da Revolut em CSV: mostra as despesas que faltam. Nada é lançado sem confirmares.</p>
        </div>
        <input
          ref={fileRef}
          type="file"
          accept=".csv,text/csv"
          hidden
          aria-label="Extrato em CSV"
          onChange={(e) => {
            onFile(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
        <button type="button" className="btn btn-secondary" disabled={pending} onClick={() => fileRef.current?.click()} style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
          <FileUp size={16} aria-hidden /> {pending && !result ? "A ler…" : result ? "Outro ficheiro" : "Escolher CSV"}
        </button>
      </div>

      {error && (
        <p role="alert" style={{ margin: 0, fontSize: 13.5, color: "var(--danger)" }}>
          {error}
        </p>
      )}
      {done && (
        <p role="status" style={{ margin: 0, fontSize: 13.5, color: "var(--success)" }}>
          {done}
        </p>
      )}

      {result && (
        <>
          <p role="status" style={{ margin: 0, fontSize: 13.5 }}>
            <strong>{result.rows.length === 0 ? "Não falta nenhuma despesa ✓" : `${result.rows.length} por lançar ou confirmar`}</strong>
            <span style={{ color: "var(--text-secondary)" }}>
              {" "}
              · {result.alreadyCount} já {result.alreadyCount === 1 ? "lançada" : "lançadas"} · {result.incoming} {result.incoming === 1 ? "entrada ignorada" : "entradas ignoradas"}
              {result.ignored > 0 ? ` · ${result.ignored} pendentes, noutra moeda ou ilegíveis` : ""}
            </span>
          </p>
          {result.rows.length > 0 && (
            <>
              <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
                {result.rows.map((r) => (
                  <li key={r.key} style={{ display: "flex", gap: 10, padding: "12px 0", borderTop: "1px solid var(--border)" }}>
                    <input
                      type="checkbox"
                      checked={r.checked}
                      onChange={(e) => patch(r.key, { checked: e.target.checked })}
                      aria-label={`Lançar ${r.description}, ${formatEur(r.amount)}`}
                      style={{ width: 20, height: 20, marginTop: 2, flex: "none" }}
                    />
                    <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 8, opacity: r.checked ? 1 : 0.75 }}>
                      <div style={{ display: "flex", justifyContent: "space-between", gap: 10, fontSize: 14 }}>
                        <span style={{ color: "var(--text-secondary)" }}>{dmy(r.date)}</span>
                        <strong style={{ whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>{formatEur(r.amount)}</strong>
                      </div>
                      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
                        <input
                          className="input"
                          value={r.description}
                          maxLength={200}
                          aria-label={`Descrição da saída de ${dmy(r.date)}`}
                          onChange={(e) => patch(r.key, { description: e.target.value })}
                          style={{ flex: "2 1 200px", minWidth: 0 }}
                        />
                        <select
                          className="input"
                          value={r.category}
                          aria-label={`Categoria de ${r.description}`}
                          onChange={(e) => patch(r.key, { category: e.target.value as Row["category"] })}
                          style={{ flex: "1 1 150px", minWidth: 0 }}
                        >
                          {EXPENSE_CATEGORIES.map((c) => (
                            <option key={c} value={c}>
                              {EXPENSE_CATEGORY_LABELS_PT[c]}
                            </option>
                          ))}
                        </select>
                        <label style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 13, minHeight: 36 }}>
                          <input type="checkbox" checked={r.fixed} onChange={(e) => patch(r.key, { fixed: e.target.checked })} /> Fixa
                        </label>
                      </div>
                      {r.note && <span style={{ fontSize: 12.5, color: "var(--warning)" }}>{r.note}</span>}
                      {r.category === "COACHES" && (
                        <span style={{ fontSize: 12.5, color: "var(--warning)" }}>Professores: se o pagamento está na lista de cima, usa «Pagar» lá, para não ficar por pagar.</span>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
              <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "flex-end", gap: 10, borderTop: "1px solid var(--border)", paddingTop: 12 }}>
                <strong style={{ marginRight: "auto", fontVariantNumeric: "tabular-nums" }}>{formatEur(total)}</strong>
                <button type="button" className="btn btn-secondary" disabled={pending} onClick={() => setResult(null)}>
                  Cancelar
                </button>
                <button type="button" className="btn btn-primary" disabled={pending || selected.length === 0} onClick={confirm}>
                  {pending ? "A lançar…" : `Lançar ${selected.length}`}
                </button>
              </div>
            </>
          )}
        </>
      )}
    </section>
  );
}
