"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";

type Toast = { id: number; text: string; onUndo?: () => Promise<string | null | void> };
type Ctx = { show: (text: string, onUndo?: Toast["onUndo"]) => void };

const ToastCtx = createContext<Ctx>({ show: () => {} });

/** Mensagem em baixo depois de Recebido/Pagar, com «Desfazer» durante 5 segundos. */
export function useFinanceToast() {
  return useContext(ToastCtx);
}

const DURATION = 5000;

export function FinanceToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<Toast | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const close = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    setToast(null);
  }, []);

  const show = useCallback<Ctx["show"]>(
    (text, onUndo) => {
      if (timer.current) clearTimeout(timer.current);
      setNote(null);
      setToast({ id: Date.now(), text, onUndo });
      timer.current = setTimeout(close, DURATION);
    },
    [close]
  );

  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);

  async function undo() {
    if (!toast?.onUndo) return;
    if (timer.current) clearTimeout(timer.current);
    setBusy(true);
    const err = await toast.onUndo();
    setBusy(false);
    if (err) {
      setNote(err);
      timer.current = setTimeout(close, DURATION);
    } else {
      setToast(null);
    }
  }

  return (
    <ToastCtx.Provider value={{ show }}>
      {children}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          key={toast.id}
          style={{
            position: "fixed",
            left: "50%",
            bottom: "calc(84px + env(safe-area-inset-bottom))",
            transform: "translateX(-50%)",
            zIndex: 120,
            width: "min(460px, calc(100vw - 24px))",
            background: "#f4f4f5",
            color: "#09090b",
            borderRadius: 14,
            padding: "11px 12px 13px 16px",
            boxShadow: "0 12px 30px rgba(0,0,0,0.5)",
            overflow: "hidden",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <span style={{ flex: 1, fontWeight: 600, fontSize: 14 }}>✓ {toast.text}</span>
            {toast.onUndo && (
              <button
                type="button"
                onClick={undo}
                disabled={busy}
                style={{ background: "none", border: 0, color: "var(--primary-text)", fontWeight: 800, fontSize: 14, cursor: "pointer", padding: "8px 6px", minHeight: 40 }}
              >
                {busy ? "A desfazer…" : "Desfazer"}
              </button>
            )}
          </div>
          {note && <div style={{ fontSize: 12.5, color: "#b91c1c", marginTop: 4 }}>{note}</div>}
          <div style={{ position: "absolute", left: 12, right: 12, bottom: 5, height: 2, borderRadius: 2, background: "#d4d4d8", overflow: "hidden" }}>
            <div style={{ height: "100%", background: "var(--primary)", animation: `financeToastShrink ${DURATION}ms linear forwards` }} />
          </div>
          <style>{`@keyframes financeToastShrink{from{width:100%}to{width:0}}`}</style>
        </div>
      )}
    </ToastCtx.Provider>
  );
}
