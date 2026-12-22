"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { exerciseOptions, scoreFor, type CustomExercise, type PhysicalSex } from "@/lib/physical-training/exercises";
import { deletePhysicalLog, savePhysicalLogForStudent } from "./actions";

type Log = { id: string; exercise: string; name: string; unit: string; date: string; value: number; score: number };

const fmt = (n: number) => String(Math.round(n * 10) / 10).replace(".", ",");
const shortDate = (ymd: string) => ymd.split("-").reverse().join("/");
const label = { fontSize: 13, color: "var(--text-secondary)" } as const;

/** Lançar, corrigir e apagar registos físicos de um aluno (ficha do aluno). */
export function PhysicalLogManager({ studentId, age, sex, custom, logs, today }: { studentId: string; age: number | null; sex: PhysicalSex; custom: CustomExercise[]; logs: Log[]; today: string }) {
  const router = useRouter();
  const options = useMemo(() => exerciseOptions(custom), [custom]);
  const [exercise, setExercise] = useState(options[0].id);
  const [value, setValue] = useState("");
  const [date, setDate] = useState(today);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const opt = options.find((o) => o.id === exercise) ?? options[0];
  const n = Number(value.replace(",", "."));
  const preview = n > 0 ? scoreFor(opt, n, age, sex) : null;

  const save = () => {
    setMsg(null);
    start(async () => {
      const res = await savePhysicalLogForStudent({ studentId, exercise, value: n, date });
      if (res.error) { setMsg({ ok: false, text: res.error }); return; }
      setMsg({ ok: true, text: `Guardado: ${opt.name} ${fmt(n)} ${opt.unit} · nota ${fmt(res.score ?? 0)}.` });
      setValue("");
      router.refresh();
    });
  };
  const edit = (l: Log) => {
    setExercise(l.exercise); setValue(String(l.value).replace(".", ",")); setDate(l.date); setMsg(null);
    if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "smooth" });
  };
  const remove = (l: Log) => {
    if (!window.confirm(`Apagar o registo de ${l.name} (${fmt(l.value)} ${l.unit}) de ${shortDate(l.date)}?`)) return;
    start(async () => {
      const res = await deletePhysicalLog({ studentId, logId: l.id });
      setMsg(res.error ? { ok: false, text: res.error } : { ok: true, text: "Registo apagado." });
      router.refresh();
    });
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <section style={{ border: "1px solid var(--border)", borderRadius: 12, background: "var(--surface)", padding: 14 }}>
        <h2 style={{ margin: "0 0 10px", fontSize: 16, fontWeight: 800 }}>Lançar ou corrigir um registo</h2>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 180px), 1fr))", gap: 10, alignItems: "end" }}>
          <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            <span style={label}>Exercício</span>
            <select className="input" value={exercise} onChange={(e) => setExercise(e.target.value)} style={{ minHeight: 44, fontSize: 15 }}>
              <optgroup label="Da app">{options.filter((o) => !o.custom).map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</optgroup>
              {custom.length > 0 && <optgroup label="Da escola">{options.filter((o) => o.custom).map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</optgroup>}
            </select>
          </label>
          <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            <span style={label}>Valor ({opt.unit})</span>
            <input className="input" inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value.replace(/[^\d.,]/g, ""))} style={{ minHeight: 44, fontSize: 15 }} />
          </label>
          <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            <span style={label}>Data</span>
            <input className="input" type="date" value={date} max={today} onChange={(e) => setDate(e.target.value)} style={{ minHeight: 44, fontSize: 15 }} />
          </label>
          <div style={{ display: "flex", alignItems: "center", gap: 10, minHeight: 44 }}>
            <button type="button" className="btn btn-primary" onClick={save} disabled={pending || !(n > 0)} style={{ minHeight: 44, fontWeight: 800 }}>{pending ? "A guardar…" : "Guardar"}</button>
            <span style={{ fontFamily: "ui-monospace, monospace", fontWeight: 700, color: preview == null ? "var(--text-secondary)" : preview >= 7 ? "#22c55e" : preview >= 5 ? "#eab308" : "#f87171" }}>
              {preview == null ? "—" : `nota ${fmt(preview)}`}
            </span>
          </div>
        </div>
        <p style={{ margin: "8px 0 0", fontSize: 12, color: "var(--text-secondary)" }}>{opt.hint} No mesmo exercício e dia, gravar de novo substitui o valor.</p>
        {msg && <p role="status" style={{ margin: "8px 0 0", fontSize: 13, color: msg.ok ? "#22c55e" : "#f87171" }}>{msg.text}</p>}
      </section>

      <section style={{ border: "1px solid var(--border)", borderRadius: 12, background: "var(--surface)", padding: 14 }}>
        <h2 style={{ margin: "0 0 10px", fontSize: 16, fontWeight: 800 }}>Todos os registos</h2>
        {logs.length === 0 ? (
          <p style={{ margin: 0, fontSize: 14, color: "var(--text-secondary)" }}>Ainda não há registos.</p>
        ) : (
          <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column" }}>
            {logs.map((l) => (
              <li key={l.id} style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 0", borderTop: "1px solid var(--border)", flexWrap: "wrap" }}>
                <span style={{ width: 82, fontSize: 13, color: "var(--text-secondary)", fontVariantNumeric: "tabular-nums" }}>{shortDate(l.date)}</span>
                <span style={{ flex: 1, minWidth: 140, fontSize: 14 }}>{l.name} · <b>{fmt(l.value)}</b> {l.unit}</span>
                <span style={{ fontFamily: "ui-monospace, monospace", fontWeight: 700, fontSize: 13, color: l.score >= 7 ? "#22c55e" : l.score >= 5 ? "#eab308" : "#f87171" }}>{fmt(l.score)}</span>
                <button type="button" className="btn btn-secondary" onClick={() => edit(l)} disabled={pending} style={{ minHeight: 36, fontSize: 13 }}>Corrigir</button>
                <button type="button" className="btn btn-secondary" onClick={() => remove(l)} disabled={pending} style={{ minHeight: 36, fontSize: 13, color: "#f87171" }}>Apagar</button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
