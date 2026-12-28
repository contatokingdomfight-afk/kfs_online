"use client";

import Link from "next/link";
import { useActionState } from "react";
import type { PersonalCoachOption } from "@/lib/personal-training";
import { setStudentPersonalCoach, type PersonalCoachResult } from "./personal-actions";

/** Ficha do aluno (plano Personal): professor que lhe dá as aulas. */
export function StudentPersonalCoachSection({
  studentId,
  coachId,
  options,
}: {
  studentId: string;
  coachId: string | null;
  options: PersonalCoachOption[];
}) {
  const [state, action, pending] = useActionState<PersonalCoachResult, FormData>(setStudentPersonalCoach, null);
  const known = !coachId || options.some((o) => o.id === coachId);
  return (
    <div className="card" style={{ padding: "clamp(16px, 4vw, 20px)", marginTop: "clamp(24px, 6vw, 32px)", display: "flex", flexDirection: "column", gap: 12 }}>
      <div>
        <h2 style={{ margin: 0, fontSize: 16, fontWeight: 600 }}>Aulas personal</h2>
        <p style={{ margin: "4px 0 0", fontSize: 13, color: "var(--text-secondary)" }}>
          Plano sem cobrança mensal: o aluno paga por pacotes. A percentagem do professor conta sobre o valor pago, sem IVA.
        </p>
      </div>
      {options.length === 0 ? (
        <p style={{ margin: 0, fontSize: 14 }}>
          Nenhum professor desta escola tem percentagem de aulas personal.{" "}
          <Link href="/admin/coaches" style={{ color: "var(--primary-text)", fontWeight: 600 }}>
            Definir na ficha do professor
          </Link>
        </p>
      ) : (
        <form action={action} style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "flex-end" }}>
          <input type="hidden" name="studentId" value={studentId} />
          <label style={{ display: "flex", flexDirection: "column", gap: 6, flex: "1 1 220px" }}>
            <span style={{ fontSize: 13, color: "var(--text-secondary)" }}>Professor das aulas personal</span>
            <select key={coachId ?? ""} name="coachId" className="input" defaultValue={known ? (coachId ?? "") : ""}>
              <option value="">Sem professor</option>
              {options.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name} · {String(o.sharePct).replace(".", ",")}%
                </option>
              ))}
            </select>
          </label>
          <button type="submit" className="btn btn-primary" disabled={pending}>
            {pending ? "A guardar…" : "Guardar"}
          </button>
        </form>
      )}
      {!known && <p style={{ margin: 0, fontSize: 13, color: "var(--danger)" }}>O professor anterior já não dá aulas personal nesta escola. Escolhe outro.</p>}
      {state?.ok && <p role="status" style={{ margin: 0, fontSize: 13, color: "var(--success)" }}>Guardado.</p>}
      {state?.error && <p role="alert" style={{ margin: 0, fontSize: 13, color: "var(--danger)" }}>{state.error}</p>}
      <Link href={`/admin/financeiro/novo?studentId=${encodeURIComponent(studentId)}`} className="btn btn-secondary" style={{ textDecoration: "none", alignSelf: "flex-start" }}>
        Registar pacote
      </Link>
    </div>
  );
}
