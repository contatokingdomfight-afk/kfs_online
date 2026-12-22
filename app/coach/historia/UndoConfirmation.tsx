"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { undoStoryChallenge } from "./actions";

/** Anular uma confirmação de desafio (com confirmação). */
export function UndoConfirmation({ id }: { id: string }) {
  const router = useRouter();
  const [busy, start] = useTransition();
  return (
    <button
      type="button"
      className="btn btn-secondary"
      disabled={busy}
      style={{ minHeight: 36, fontSize: 13 }}
      onClick={() => {
        if (!window.confirm("Anular esta confirmação? O aluno volta a ter o desafio por fazer.")) return;
        start(async () => {
          const res = await undoStoryChallenge(id);
          if (res.error) window.alert(res.error);
          router.refresh();
        });
      }}
    >
      {busy ? "…" : "Anular"}
    </button>
  );
}
