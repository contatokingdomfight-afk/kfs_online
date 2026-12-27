"use client";

import { Children, useState, type CSSProperties, type ReactNode } from "react";

/**
 * Lista longa: mostra os primeiros `step` itens e «Mostrar mais» (de `step` em `step`).
 * Dar `key` com os filtros da página para recomeçar do início quando mudam.
 */
export function ShowMoreList({ children, step = 20, itemLabel, style }: { children: ReactNode; step?: number; itemLabel: string; style?: CSSProperties }) {
  const items = Children.toArray(children);
  const [shown, setShown] = useState(step);
  const rest = items.length - shown;
  return (
    <>
      <ul style={style}>{items.slice(0, shown)}</ul>
      {rest > 0 ? (
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 8, marginTop: 14 }}>
          <span style={{ fontSize: 13, color: "var(--text-secondary)" }}>
            {shown} de {items.length} {itemLabel}
          </span>
          <button type="button" className="btn btn-secondary" style={{ minHeight: 44 }} onClick={() => setShown((n) => n + step)}>
            Mostrar mais {Math.min(step, rest)}
          </button>
        </div>
      ) : null}
    </>
  );
}
