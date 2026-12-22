/**
 * Evolução do treino físico: um cartão por exercício com o primeiro e o último valor, a seta de
 * melhoria e um mini-gráfico. Componente sem estado (serve no servidor e no cliente).
 */
export type PhysicalEvolutionItem = {
  exercise: string; name: string; unit: string; lowerIsBetter: boolean;
  points: { date: string; value: number; score: number }[];
};

const fmt = (n: number) => String(Math.round(n * 10) / 10).replace(".", ",");
const shortDate = (ymd: string) => ymd.split("-").reverse().slice(0, 2).join("/");

function Spark({ values, good }: { values: number[]; good: boolean }) {
  const W = 120, H = 34, P = 3;
  if (values.length < 2) return null;
  const min = Math.min(...values), max = Math.max(...values), span = max - min || 1;
  const pts = values.map((v, i) => [P + (i / (values.length - 1)) * (W - 2 * P), H - P - ((v - min) / span) * (H - 2 * P)]);
  const color = good ? "#22c55e" : "#f87171";
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} aria-hidden="true" style={{ flexShrink: 0 }}>
      <polyline points={pts.map((p) => p.join(",")).join(" ")} fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={pts.at(-1)![0]} cy={pts.at(-1)![1]} r={3} fill={color} />
    </svg>
  );
}

export function PhysicalEvolution({ items, emptyText }: { items: PhysicalEvolutionItem[]; emptyText?: string }) {
  if (items.length === 0) return emptyText ? <p style={{ margin: 0, fontSize: 14, color: "var(--text-secondary)" }}>{emptyText}</p> : null;
  return (
    <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 260px), 1fr))", gap: 10 }}>
      {items.map((h) => {
        const first = h.points[0], last = h.points.at(-1)!;
        const diff = last.value - first.value;
        const better = h.lowerIsBetter ? diff < 0 : diff > 0;
        const same = diff === 0 || h.points.length < 2;
        return (
          <li key={h.exercise} style={{ border: "1px solid var(--border)", borderRadius: 12, padding: "10px 12px", background: "var(--surface)" }}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "baseline" }}>
              <b style={{ fontSize: 14, color: "var(--text-primary)", minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{h.name}</b>
              <span style={{ fontFamily: "ui-monospace, monospace", fontWeight: 700, fontSize: 13, color: last.score >= 7 ? "#22c55e" : last.score >= 5 ? "#eab308" : "#f87171" }}>nota {fmt(last.score)}</span>
            </div>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, marginTop: 6 }}>
              <div style={{ fontSize: 14, color: "var(--text-primary)" }}>
                {same ? (
                  <span><b>{fmt(last.value)}</b> {h.unit}</span>
                ) : (
                  <span>
                    {fmt(first.value)} → <b>{fmt(last.value)}</b> {h.unit}{" "}
                    <span style={{ fontWeight: 700, color: better ? "#22c55e" : "#f87171" }}>{better ? "▲" : "▼"} {fmt(Math.abs(diff))}</span>
                  </span>
                )}
                <div style={{ fontSize: 12, color: "var(--text-secondary)" }}>
                  {h.points.length} {h.points.length === 1 ? "registo" : "registos"} · {h.points.length > 1 ? `${shortDate(first.date)} a ${shortDate(last.date)}` : shortDate(last.date)}
                </div>
              </div>
              <Spark values={h.points.map((p) => p.value)} good={h.lowerIsBetter ? diff <= 0 : diff >= 0} />
            </div>
          </li>
        );
      })}
    </ul>
  );
}
