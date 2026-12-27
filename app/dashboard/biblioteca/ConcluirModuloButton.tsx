"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2 } from "lucide-react";
import { completeModule } from "./actions";

type Props = { moduleId: string; courseId: string };

export function ConcluirModuloButton({ moduleId, courseId }: Props) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);

  const handleClick = async () => {
    setLoading(true);
    const result = await completeModule(moduleId, courseId);
    setLoading(false);
    if (result.error) alert(result.error);
    else {
      setDone(true);
      router.refresh();
    }
  };

  if (done) {
    return (
      <span style={{ fontSize: 14, color: "var(--primary-text)", fontWeight: 500, display: "inline-flex", alignItems: "center", gap: 4 }}>
        <CheckCircle2 size={14} aria-hidden />
        Concluído
      </span>
    );
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={loading}
      className="btn btn-primary"
      style={{ fontSize: 14, padding: "6px 12px" }}
    >
      {loading ? "…" : "Marcar como concluído"}
    </button>
  );
}
