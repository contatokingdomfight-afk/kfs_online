"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { confirmStoryChallenge } from "@/app/coach/historia/actions";

type Kind = "individual" | "par" | "grupo";
export type PendingForUi = {
  challenge: { id: string; kind: Kind; title: string; desc: string; auto?: unknown };
  chapter: number;
  students: { studentId: string; name: string; since: string }[];
};

const KIND: Record<Kind, { label: string; icon: string; color: string }> = {
  individual: { label: "Individual", icon: "💪", color: "#38bdf8" },
  par: { label: "Em par", icon: "🤝", color: "#f97316" },
  grupo: { label: "Em grupo", icon: "👥", color: "#a78bfa" },
};
const shortDate = (ymd: string) => ymd.split("-").reverse().slice(0, 2).join("/");

/**
 * Confirmar desafios do Modo História: escolhe-se o desafio, marcam-se os alunos (em par, com o colega)
 * e confirma-se. Serve na página «Desafios da história» e na página da aula (só os presentes).
 */
export function StoryChallengeConfirm({ pending, partners, lessonId = null, today, compact = false }: {
  pending: PendingForUi[];
  /** Possíveis colegas para os desafios em par. */
  partners: { studentId: string; name: string }[];
  lessonId?: string | null;
  today: string;
  compact?: boolean;
}) {
  const router = useRouter();
  const [sel, setSel] = useState(pending[0]?.challenge.id ?? "");
  const cur = pending.find((p) => p.challenge.id === sel) ?? pending[0];
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const [pair, setPair] = useState<Record<string, string>>({});
  const [day, setDay] = useState(today);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, start] = useTransition();

  const pick = (id: string) => { setSel(id); setChecked({}); setPair({}); setMsg(null); };
  const chosen = useMemo(() => (cur ? cur.students.filter((s) => checked[s.studentId] ?? cur.challenge.kind === "grupo") : []), [cur, checked]);

  if (!cur) return compact ? null : <p style={{ margin: 0, color: "var(--text-secondary)", fontSize: 14 }}>Ninguém está à espera de um desafio neste momento.</p>;
  const k = KIND[cur.challenge.kind];

  const confirm = () => {
    setMsg(null);
    start(async () => {
      const res = await confirmStoryChallenge({
        challengeId: cur.challenge.id, doneOn: day, lessonId,
        entries: chosen.map((s) => ({ studentId: s.studentId, partnerStudentId: cur.challenge.kind === "par" ? pair[s.studentId] || null : null })),
      });
      if (res.error) { setMsg({ ok: false, text: res.error }); return; }
      setMsg({ ok: true, text: `${res.saved} ${res.saved === 1 ? "aluno avançou" : "alunos avançaram"} na história. Já foram avisados.` });
      setChecked({}); setPair({});
      router.refresh();
    });
  };

  const box = { border: "1px solid var(--border)", borderRadius: 12, background: "var(--surface)", padding: 12 } as const;
  return (
    <div style={{ display: "grid", gridTemplateColumns: compact ? "1fr" : "repeat(auto-fit, minmax(min(100%, 260px), 1fr))", gap: 12, alignItems: "start" }}>
      <div role="tablist" aria-label="Desafios à espera" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        {pending.map((p) => {
          const kk = KIND[p.challenge.kind];
          const on = p.challenge.id === cur.challenge.id;
          return (
            <button key={p.challenge.id} type="button" role="tab" aria-selected={on} onClick={() => pick(p.challenge.id)}
              style={{ ...box, textAlign: "left", cursor: "pointer", borderColor: on ? kk.color : "var(--border)", color: "var(--text-primary)", minHeight: 44 }}>
              <span style={{ font: "700 10px ui-monospace, monospace", color: kk.color, border: `1px solid ${kk.color}66`, borderRadius: 5, padding: "1px 6px" }}>{kk.icon} {kk.label.toUpperCase()}</span>
              <b style={{ display: "block", fontSize: 14, marginTop: 4 }}>{p.challenge.title}</b>
              <span style={{ fontSize: 12, color: "var(--text-secondary)" }}>{p.students.length} {p.students.length === 1 ? "aluno à espera" : "alunos à espera"}</span>
            </button>
          );
        })}
      </div>

      <div style={box}>
        <b style={{ fontSize: 15 }}>{k.icon} {cur.challenge.title}</b>
        <p style={{ margin: "4px 0 10px", fontSize: 13, color: "var(--text-secondary)" }}>{cur.challenge.desc}</p>
        {cur.challenge.kind === "grupo" && <p style={{ margin: "0 0 8px", fontSize: 12, color: "var(--text-secondary)" }}>Em grupo: estão todos marcados. Desmarca quem não participou.</p>}
        <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column" }}>
          {cur.students.map((s) => {
            const on = checked[s.studentId] ?? cur.challenge.kind === "grupo";
            return (
              <li key={s.studentId} style={{ display: "flex", alignItems: "center", gap: 10, padding: "7px 0", borderTop: "1px solid var(--border)", flexWrap: "wrap" }}>
                <label style={{ display: "flex", alignItems: "center", gap: 10, flex: 1, minWidth: 150, cursor: "pointer", minHeight: 36 }}>
                  <input type="checkbox" checked={on} onChange={(e) => setChecked((c) => ({ ...c, [s.studentId]: e.target.checked }))} style={{ width: 20, height: 20 }} />
                  <span style={{ fontSize: 14 }}>{s.name}</span>
                  <span style={{ fontSize: 11, color: "var(--text-secondary)" }}>desde {shortDate(s.since)}</span>
                </label>
                {cur.challenge.kind === "par" && on && (
                  <select className="input" aria-label={`Colega de ${s.name}`} value={pair[s.studentId] ?? ""} onChange={(e) => setPair((p) => ({ ...p, [s.studentId]: e.target.value }))} style={{ minHeight: 40, fontSize: 14, maxWidth: 220 }}>
                    <option value="">Fez com…</option>
                    {partners.filter((x) => x.studentId !== s.studentId).map((x) => <option key={x.studentId} value={x.studentId}>{x.name}</option>)}
                  </select>
                )}
              </li>
            );
          })}
        </ul>
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 10, marginTop: 12 }}>
          {!lessonId && (
            <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13, color: "var(--text-secondary)" }}>
              Feito em
              <input className="input" type="date" value={day} max={today} onChange={(e) => setDay(e.target.value)} style={{ minHeight: 40, fontSize: 14 }} />
            </label>
          )}
          <button type="button" className="btn btn-primary" onClick={confirm} disabled={busy || chosen.length === 0} style={{ minHeight: 44, fontWeight: 800 }}>
            {busy ? "A guardar…" : `Confirmar ${chosen.length} ${chosen.length === 1 ? "aluno" : "alunos"}`}
          </button>
        </div>
        {cur.challenge.kind === "par" && <p style={{ margin: "8px 0 0", fontSize: 12, color: "var(--text-secondary)" }}>O colega também fica com o desafio cumprido.</p>}
        {msg && <p role="status" style={{ margin: "8px 0 0", fontSize: 13, color: msg.ok ? "#22c55e" : "#f87171" }}>{msg.text}</p>}
      </div>
    </div>
  );
}
