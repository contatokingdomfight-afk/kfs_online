import type { ReactNode } from "react";

type Tone = "pos" | "neg" | "warn" | "info" | "muted";
const TONE_COLOR: Record<Tone, string> = {
  pos: "var(--success)",
  neg: "var(--danger)",
  warn: "var(--warning)",
  info: "#3b82f6",
  muted: "var(--text-secondary)",
};

/** Número em destaque do financeiro: ponto de cor + legenda, valor, linha de apoio (igual em todos os separadores). */
export function FinanceKpi({ label, value, sub, dot = "muted", valueTone }: { label: string; value: string; sub?: ReactNode; dot?: Tone; valueTone?: "pos" | "neg" }) {
  return (
    <div className="card" style={{ padding: "14px 16px", minWidth: 0 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, color: "var(--text-secondary)", marginBottom: 6 }}>
        <span aria-hidden style={{ width: 8, height: 8, borderRadius: "50%", background: TONE_COLOR[dot], flex: "none" }} />
        <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{label}</span>
      </div>
      <div
        style={{
          fontSize: "clamp(20px, 4.6vw, 24px)",
          fontWeight: 700,
          fontVariantNumeric: "tabular-nums",
          letterSpacing: "-0.01em",
          color: valueTone ? TONE_COLOR[valueTone] : "var(--text-primary)",
        }}
      >
        {value}
      </div>
      {sub ? <div style={{ fontSize: 12, color: "var(--text-secondary)", marginTop: 2 }}>{sub}</div> : null}
    </div>
  );
}

/** Linha de 3 números (passa a 1 coluna em ecrãs estreitos). */
export function FinanceKpis({ children }: { children: ReactNode }) {
  return <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 180px), 1fr))", gap: 10 }}>{children}</div>;
}

/** Título de secção: maiúsculas pequenas, com total ou ação à direita. */
export function FinanceSection({ title, right, tone }: { title: string; right?: ReactNode; tone?: "neg" }) {
  return (
    <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8, margin: "6px 0 -4px" }}>
      <h2
        style={{
          margin: 0,
          flex: 1,
          fontSize: 13.5,
          fontWeight: 700,
          letterSpacing: "0.06em",
          textTransform: "uppercase",
          color: tone === "neg" ? "var(--danger)" : "var(--text-secondary)",
        }}
      >
        {title}
      </h2>
      {right ? <div style={{ fontSize: 13, color: "var(--text-secondary)", fontVariantNumeric: "tabular-nums" }}>{right}</div> : null}
    </div>
  );
}
