"use client";

import { useState } from "react";
import type { CoachLessonStudentRow } from "@/lib/coach-lesson-eligible-students";
import { MIND_COLOR, MIND_LOAD_META, isMindLoad, mindLoadFromAverage, type MindLoad } from "@/lib/mind-load";
import type { LessonFocus } from "@/lib/rpe-labels";
import { lessonFocusLabel } from "@/lib/rpe-labels";

type Scope = "all" | "going" | "present";

const ORDER: MindLoad[] = [4, 3, 2, 1];

/**
 * «Carga cognitiva da turma»: o que os alunos responderam a «E a cabeça, quanto puxou?», no mesmo formato
 * do «Carga da turma». Compara com o foco que o coach marcou (aula tática deve puxar pela cabeça).
 */
export function CoachClassMindSummary({ students, focus = [] }: { students: CoachLessonStudentRow[]; focus?: LessonFocus[] }) {
  const [scope, setScope] = useState<Scope>("present");
  const inScope = (s: CoachLessonStudentRow) =>
    scope === "all" ? true : scope === "going" ? s.status === "PENDING" || s.status === "CONFIRMED" : s.status === "CONFIRMED";
  const answered = (s: CoachLessonStudentRow) => isMindLoad(s.mindLoad);
  const list = students.filter((s) => answered(s) && inScope(s));
  const scopeTotal = students.filter(inScope).length;
  const counts = new Map<MindLoad, number>();
  for (const s of list) counts.set(s.mindLoad as MindLoad, (counts.get(s.mindLoad as MindLoad) ?? 0) + 1);
  const total = list.length;
  const avg = total ? list.reduce((t, s) => t + (s.mindLoad as number), 0) / total : null;
  const avgLevel = avg != null ? mindLoadFromAverage(avg) : null;
  const highCount = (counts.get(3) ?? 0) + (counts.get(4) ?? 0);
  const light = list.filter((s) => s.mindLoad === 1);
  const tactical = focus.includes("TACTICS");

  const tabs: { key: Scope; label: string; n: number }[] = [
    { key: "all", label: "Todos", n: students.filter(answered).length },
    { key: "going", label: "Vou", n: students.filter((s) => answered(s) && (s.status === "PENDING" || s.status === "CONFIRMED")).length },
    { key: "present", label: "Presentes", n: students.filter((s) => answered(s) && s.status === "CONFIRMED").length },
  ];

  // Linha de destaque: compara o que a turma sentiu com o foco planeado.
  let insight: string | null = null;
  if (total >= 3) {
    const share = highCount / total;
    if (tactical && share >= 0.5) insight = `✅ Bate com o foco da aula: ${highCount} em ${total} sentiram a cabeça a puxar «Muito» ou mais.`;
    else if (tactical) insight = `⚠️ Aula tática, mas só ${highCount} em ${total} sentiram a cabeça a puxar «Muito» ou mais. Os exercícios de decisão podem precisar de mais desafio.`;
    else if (share >= 0.5) insight = `🧠 ${highCount} em ${total} sentiram a cabeça a puxar «Muito» ou mais.`;
  }

  return (
    <section className="card" style={{ padding: 14, marginBottom: 14, display: "grid", gap: 10 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
        <strong style={{ fontSize: 15 }}>Carga cognitiva da turma</strong>
        <div role="tablist" aria-label="Que alunos contar" style={{ display: "flex", gap: 4, background: "var(--bg)", border: "1px solid var(--border)", borderRadius: 10, padding: 3 }}>
          {tabs.map((t) => (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={scope === t.key}
              onClick={() => setScope(t.key)}
              style={{
                border: 0,
                borderRadius: 8,
                padding: "6px 10px",
                font: "inherit",
                fontSize: 13,
                fontWeight: 700,
                cursor: "pointer",
                background: scope === t.key ? "var(--primary)" : "transparent",
                color: scope === t.key ? "#fff" : "var(--text-secondary)",
              }}
            >
              {t.label} · {t.n}
            </button>
          ))}
        </div>
      </div>

      {total === 0 ? (
        <p style={{ margin: 0, fontSize: 13, color: "var(--text-secondary)" }}>
          Ainda ninguém respondeu. Os alunos respondem no fim do treino, logo a seguir à nota de cansaço.
        </p>
      ) : (
        <>
          <p style={{ margin: 0, fontSize: 13, color: "var(--text-secondary)", display: "flex", alignItems: "baseline", gap: 6, flexWrap: "wrap" }}>
            Média
            {avgLevel != null ? (
              <strong style={{ fontSize: 18, color: MIND_COLOR }}>
                {MIND_LOAD_META[avgLevel].emoji} {MIND_LOAD_META[avgLevel].pt}
              </strong>
            ) : null}
            <span>
              · {total} de {scopeTotal} responderam
            </span>
            {focus.length > 0 ? (
              <span>
                · foco planeado:{" "}
                <span style={{ padding: "1px 8px", borderRadius: 999, background: "rgba(167,139,250,.15)", color: MIND_COLOR, fontWeight: 700, fontSize: 12 }}>
                  {lessonFocusLabel(focus, true)}
                </span>
              </span>
            ) : null}
          </p>
          <div style={{ display: "flex", height: 12, borderRadius: 6, overflow: "hidden", background: "var(--bg)" }} aria-hidden>
            {ORDER.map((l) => {
              const n = counts.get(l) ?? 0;
              return n ? <div key={l} style={{ width: `${(n / total) * 100}%`, background: MIND_LOAD_META[l].color }} /> : null;
            })}
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "6px 12px", fontSize: 13 }}>
            {ORDER.filter((l) => counts.get(l)).map((l) => (
              <span key={l} style={{ display: "inline-flex", alignItems: "center", gap: 6, color: "var(--text-secondary)" }}>
                <span style={{ width: 9, height: 9, borderRadius: 5, background: MIND_LOAD_META[l].color, display: "inline-block" }} aria-hidden />
                {MIND_LOAD_META[l].pt} <strong style={{ color: "var(--text-primary)" }}>{counts.get(l)}</strong>
              </span>
            ))}
          </div>
          {insight ? <p style={{ margin: 0, fontSize: 13, lineHeight: 1.5 }}>{insight}</p> : null}
          {light.length > 0 ? (
            <p style={{ margin: 0, fontSize: 13, lineHeight: 1.5, color: "var(--text-secondary)" }}>
              Cabeça «Leve»: <span style={{ color: "var(--text-primary)" }}>{light.map((s) => s.name ?? s.email).join(", ")}</span>
            </p>
          ) : null}
        </>
      )}
    </section>
  );
}
