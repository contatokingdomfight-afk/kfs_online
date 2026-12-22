import { IntentLink as Link } from "@/components/IntentLink";

export type FinanceAlert = { tone: "red" | "warn" | "info"; icon: string; title: string; detail: string; href: string; cta: string };

const BORDER: Record<FinanceAlert["tone"], string> = { red: "var(--danger)", warn: "var(--warning)", info: "#3b82f6" };

/** Avisos do financeiro: só o que precisa de atenção, cada um leva ao sítio certo com um toque. */
export function FinanceAlerts({ alerts }: { alerts: FinanceAlert[] }) {
  if (alerts.length === 0) return null;
  return (
    <div style={{ display: "grid", gap: 8 }} aria-label="Avisos do financeiro">
      {alerts.map((a) => (
        <Link
          key={a.title}
          href={a.href}
          className="card"
          style={{
            display: "flex",
            alignItems: "center",
            gap: 12,
            padding: "10px 12px",
            borderLeft: `3px solid ${BORDER[a.tone]}`,
            textDecoration: "none",
            color: "var(--text-primary)",
            minHeight: 52,
          }}
        >
          <span aria-hidden style={{ fontSize: 17, width: 22, textAlign: "center" }}>
            {a.icon}
          </span>
          <span style={{ flex: 1, minWidth: 0 }}>
            <strong style={{ display: "block", fontSize: 14 }}>{a.title}</strong>
            <span style={{ fontSize: 12.5, color: "var(--text-secondary)" }}>{a.detail}</span>
          </span>
          <span style={{ fontSize: 13, color: "var(--text-secondary)", whiteSpace: "nowrap" }}>{a.cta} ›</span>
        </Link>
      ))}
    </div>
  );
}
