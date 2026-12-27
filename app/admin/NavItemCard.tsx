import Link from "next/link";
import type { ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import type { AdminNavItem } from "@/lib/admin-nav-areas";

export const NAV_CARD_GRID: React.CSSProperties = { display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 320px), 1fr))", gap: 10 };

/** Atalho para uma página do admin (páginas das áreas e início das contas limitadas). */
export function NavItemCard({ item, badge }: { item: Pick<AdminNavItem, "href" | "label" | "icon" | "hint">; badge?: ReactNode }) {
  return (
    <Link
      href={item.href}
      className="card"
      style={{ display: "flex", alignItems: "center", gap: 12, padding: "12px 14px", minHeight: 60, textDecoration: "none", color: "var(--text-primary)" }}
    >
      <span aria-hidden style={{ width: 38, height: 38, flexShrink: 0, borderRadius: 11, background: "color-mix(in srgb, var(--primary) 14%, transparent)", color: "var(--primary-text)", display: "flex", alignItems: "center", justifyContent: "center" }}>
        {item.icon}
      </span>
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={{ display: "block", fontSize: 15, fontWeight: 700 }}>{item.label}</span>
        {item.hint ? <span style={{ display: "block", fontSize: 12, color: "var(--text-secondary)", marginTop: 1 }}>{item.hint}</span> : null}
      </span>
      {badge ? (
        <span style={{ fontSize: 11, fontWeight: 800, padding: "3px 8px", borderRadius: 999, background: "color-mix(in srgb, var(--primary) 16%, transparent)", color: "var(--primary-text)", whiteSpace: "nowrap" }}>{badge}</span>
      ) : null}
      <ChevronRight size={18} aria-hidden style={{ color: "var(--text-secondary)", flexShrink: 0 }} />
    </Link>
  );
}
