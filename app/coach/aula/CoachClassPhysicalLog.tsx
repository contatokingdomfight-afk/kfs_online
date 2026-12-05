"use client";

import { useMemo, useState, useTransition } from "react";
import { Dumbbell } from "lucide-react";
import { CUSTOM_UNIT_LABEL, CUSTOM_UNITS, exerciseOptions, normalizeValue, PHYSICAL_LOG_DAYS, scoreFor, type CustomExercise, type PhysicalSex } from "@/lib/physical-training/exercises";
import { createPhysicalExercise, savePhysicalLogs } from "./actions";

type Student = { studentId: string; name: string; age: number | null; sex: PhysicalSex };
type Existing = { studentId: string; exercise: string; value: number };

const gradeColor = (s: number) => (s >= 7 ? "var(--success, #22c55e)" : s >= 5 ? "#eab308" : "#f87171");
const NEW = "__novo__";
const label = { fontSize: 13, color: "var(--text-secondary)" } as const;

/**
 * «Registo físico»: o professor escolhe um exercício (da app ou da escola) e escreve o que cada aluno
 * presente fez. A nota (1–10) aparece logo, por idade e sexo; conta 25% no Físico durante 30 dias.
 */
export function CoachClassPhysicalLog({ lessonId, occurrenceDate, students, existing, custom }: { lessonId: string; occurrenceDate: string; students: Student[]; existing: Existing[]; custom: CustomExercise[] }) {
  const [open, setOpen] = useState(false);
  const [schoolEx, setSchoolEx] = useState(custom);
  const options = useMemo(() => exerciseOptions(schoolEx), [schoolEx]);
  const [exercise, setExercise] = useState(options[0].id);
  const prefill = (ex: string) => Object.fromEntries(existing.filter((e) => e.exercise === ex).map((e) => [e.studentId, String(e.value)]));
  const [values, setValues] = useState<Record<string, string>>(() => prefill(options[0].id));
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  // Novo exercício
  const [creating, setCreating] = useState(false);
  const [nf, setNf] = useState({ name: "", unit: "repetições" as string });
  // «Valor para todos»: preenche todos os presentes de uma vez (depois ajusta-se quem fez diferente).
  const [allValue, setAllValue] = useState("");

  const opt = options.find((o) => o.id === exercise) ?? options[0];
  const doneByEx = useMemo(() => new Set(existing.map((e) => e.exercise)), [existing]);
  const filled = students.filter((s) => Number((values[s.studentId] ?? "").replace(",", ".")) > 0).length;
  // Exercícios da escola sem referências: a turma também conta para a média (igual ao servidor).
  const batch = students.flatMap((s) => { const n = Number((values[s.studentId] ?? "").replace(",", ".")); return n > 0 ? [normalizeValue(n, s.age, s.sex)] : []; });
  const changeExercise = (id: string) => {
    if (id === NEW) { setCreating(true); setMsg(null); return; }
    setCreating(false); setExercise(id); setValues(prefill(id)); setMsg(null);
  };

  const save = () => {
    setMsg(null);
    start(async () => {
      const res = await savePhysicalLogs({
        lessonId, occurrenceDate, exercise,
        entries: students.map((s) => ({ studentId: s.studentId, value: values[s.studentId] ? Number(values[s.studentId].replace(",", ".")) : null })),
      });
      setMsg(res.error ? { ok: false, text: res.error } : { ok: true, text: `${res.saved} ${res.saved === 1 ? "registo guardado" : "registos guardados"}. Já conta no Físico dos alunos.` });
    });
  };

  const create = () => {
    setMsg(null);
    start(async () => {
      const res = await createPhysicalExercise({ lessonId, name: nf.name, unit: nf.unit });
      if (res.error || !res.exercise) { setMsg({ ok: false, text: res.error ?? "Não foi possível criar." }); return; }
      setSchoolEx((list) => [...list, res.exercise!].sort((a, b) => a.name.localeCompare(b.name)));
      setExercise(res.exercise.id); setValues({}); setCreating(false);
      setNf({ name: "", unit: "repetições" });
      setMsg({ ok: true, text: `«${res.exercise.name}» criado. Já podes registar.` });
    });
  };

  if (students.length === 0) return null;
  return (
    <section style={{ border: "1px solid var(--border)", borderRadius: "var(--radius-lg, 12px)", background: "var(--surface)", padding: 12, marginBottom: 12 }}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        style={{ display: "flex", alignItems: "center", gap: 8, width: "100%", background: "none", border: 0, padding: 0, cursor: "pointer", color: "var(--text-primary)", fontWeight: 700, fontSize: 15, minHeight: 40, textAlign: "left" }}
      >
        <Dumbbell size={18} aria-hidden />
        <span style={{ flex: 1 }}>Registo físico</span>
        <span style={{ fontSize: 12, fontWeight: 500, color: "var(--text-secondary)" }}>{doneByEx.size > 0 ? `${doneByEx.size} ${doneByEx.size === 1 ? "exercício registado" : "exercícios registados"} hoje` : "Agachamentos, flexões, prancha…"}</span>
        <span aria-hidden style={{ color: "var(--text-secondary)" }}>{open ? "▾" : "▸"}</span>
      </button>

      {open && (
        <div style={{ marginTop: 10 }}>
          <label style={{ display: "flex", flexDirection: "column", gap: 4, marginBottom: 10 }}>
            <span style={label}>Exercício</span>
            <select className="input" value={creating ? NEW : exercise} onChange={(e) => changeExercise(e.target.value)} style={{ minHeight: 44, fontSize: 15 }}>
              <optgroup label="Da app">
                {options.filter((o) => !o.custom).map((o) => <option key={o.id} value={o.id}>{o.name}{doneByEx.has(o.id) ? " ✓" : ""}</option>)}
              </optgroup>
              {schoolEx.length > 0 && (
                <optgroup label="Da escola">
                  {options.filter((o) => o.custom).map((o) => <option key={o.id} value={o.id}>{o.name}{doneByEx.has(o.id) ? " ✓" : ""}</option>)}
                </optgroup>
              )}
              <option value={NEW}>+ Novo exercício da escola…</option>
            </select>
            {!creating && <span style={{ fontSize: 12, color: "var(--text-secondary)" }}>{opt.hint} A nota tem em conta a idade e o sexo de cada aluno.</span>}
          </label>

          {creating ? (
            <div style={{ border: "1px dashed var(--border)", borderRadius: 10, padding: 12, display: "flex", flexDirection: "column", gap: 10 }}>
              <b style={{ fontSize: 14 }}>Novo exercício da escola</b>
              <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                <span style={label}>Nome do exercício</span>
                <input className="input" value={nf.name} maxLength={60} placeholder="Ex.: Chutes no saco" onChange={(e) => setNf({ ...nf, name: e.target.value })} style={{ minHeight: 44, fontSize: 15 }} />
              </label>
              <div role="radiogroup" aria-label="Como se mede" style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                {CUSTOM_UNITS.map((u) => (
                  <button
                    key={u}
                    type="button"
                    role="radio"
                    aria-checked={nf.unit === u}
                    onClick={() => setNf({ ...nf, unit: u })}
                    style={{ minHeight: 44, padding: "8px 14px", borderRadius: 999, fontSize: 14, fontWeight: 600, cursor: "pointer", border: `1px solid ${nf.unit === u ? "var(--primary, #f97316)" : "var(--border)"}`, background: nf.unit === u ? "rgba(249,115,22,.13)" : "transparent", color: "var(--text-primary)" }}
                  >
                    {CUSTOM_UNIT_LABEL[u]}
                  </button>
                ))}
              </div>
              <span style={{ fontSize: 12, color: "var(--text-secondary)" }}>A nota compara cada aluno com a média da escola neste exercício, ajustada à idade e ao sexo.</span>
              <div style={{ display: "flex", gap: 8 }}>
                <button type="button" className="btn btn-primary" onClick={create} disabled={pending} style={{ minHeight: 44, fontWeight: 800 }}>{pending ? "A criar…" : "Criar exercício"}</button>
                <button type="button" className="btn btn-secondary" onClick={() => changeExercise(exercise)} disabled={pending} style={{ minHeight: 44 }}>Cancelar</button>
              </div>
            </div>
          ) : (
            <>
              <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8, padding: "8px 10px", marginBottom: 10, borderRadius: 10, background: "var(--bg-secondary)" }}>
                <span style={{ fontSize: 14, fontWeight: 600 }}>Valor para todos</span>
                <input
                  className="input"
                  inputMode="decimal"
                  aria-label={`${opt.unit} para todos os presentes`}
                  placeholder={opt.unit === "minutos" ? "min" : opt.unit === "segundos" ? "seg." : "—"}
                  value={allValue}
                  onChange={(e) => setAllValue(e.target.value.replace(/[^\d.,]/g, ""))}
                  style={{ width: 92, minHeight: 40, fontSize: 15, textAlign: "right" }}
                />
                <button type="button" className="btn btn-secondary" disabled={!allValue} onClick={() => setValues(Object.fromEntries(students.map((s) => [s.studentId, allValue])))} style={{ minHeight: 40, fontWeight: 700 }}>
                  Aplicar a todos ({students.length})
                </button>
                {Object.values(values).some(Boolean) && (
                  <button type="button" className="btn btn-secondary" onClick={() => setValues({})} style={{ minHeight: 40 }}>Limpar</button>
                )}
              </div>
              <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 6 }}>
                {students.map((s) => {
                  const raw = values[s.studentId] ?? "";
                  const n = Number(raw.replace(",", "."));
                  const score = n > 0 ? scoreFor(opt, n, s.age, s.sex, batch) : null;
                  return (
                    <li key={s.studentId} style={{ display: "grid", gridTemplateColumns: "1fr 92px 46px", gap: 8, alignItems: "center" }}>
                      <span style={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", fontSize: 14 }}>
                        {s.name}
                        <span style={{ color: "var(--text-secondary)", fontSize: 12 }}>{s.age != null ? ` · ${s.age} a` : ""}{s.sex ? ` · ${s.sex}` : ""}</span>
                      </span>
                      <input
                        className="input"
                        inputMode="decimal"
                        aria-label={`${opt.unit} de ${s.name}`}
                        placeholder={opt.unit === "minutos" ? "min" : opt.unit === "segundos" ? "seg." : "—"}
                        value={raw}
                        onChange={(e) => setValues((v) => ({ ...v, [s.studentId]: e.target.value.replace(/[^\d.,]/g, "") }))}
                        style={{ minHeight: 40, fontSize: 15, textAlign: "right" }}
                      />
                      <span style={{ fontFamily: "ui-monospace, monospace", fontWeight: 700, fontSize: 13, textAlign: "center", color: score != null ? gradeColor(score) : "var(--text-secondary)" }}>
                        {score != null ? score.toFixed(1).replace(".", ",") : "—"}
                      </span>
                    </li>
                  );
                })}
              </ul>
              <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 10, marginTop: 12 }}>
                <button type="button" className="btn btn-primary" onClick={save} disabled={pending} style={{ minHeight: 44, fontWeight: 800 }}>
                  {pending ? "A guardar…" : filled > 0 ? `Guardar ${filled} ${filled === 1 ? "registo" : "registos"}` : "Guardar"}
                </button>
                <span style={{ fontSize: 12, color: "var(--text-secondary)" }}>Conta 25% no Físico da avaliação durante {PHYSICAL_LOG_DAYS} dias. Deixar vazio apaga o registo de hoje.</span>
              </div>
            </>
          )}
          {msg && <p role="status" style={{ margin: "8px 0 0", fontSize: 13, color: msg.ok ? "var(--success, #22c55e)" : "#f87171" }}>{msg.text}</p>}
        </div>
      )}
    </section>
  );
}
