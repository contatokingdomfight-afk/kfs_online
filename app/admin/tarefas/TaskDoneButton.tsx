"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { updateTaskAction } from "./actions";

/** Conclui a tarefa a partir do início ou do «A tratar hoje». */
export function TaskDoneButton({ id, title }: { id: string; title: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [failed, setFailed] = useState(false);
  return (
    <button
      type="button"
      className="btn btn-secondary"
      disabled={pending}
      aria-label={`Marcar «${title}» como feita`}
      onClick={() =>
        startTransition(async () => {
          setFailed(false);
          try {
            const result = await updateTaskAction(id, { status: "DONE" });
            if (result.error) setFailed(true);
            else router.refresh();
          } catch {
            setFailed(true);
          }
        })
      }
    >
      {pending ? "A guardar…" : failed ? "Falhou, repetir" : "Feito"}
    </button>
  );
}
