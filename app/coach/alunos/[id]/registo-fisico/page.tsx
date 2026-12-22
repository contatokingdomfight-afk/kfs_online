import { redirect } from "next/navigation";
import { getCurrentDbUser } from "@/lib/auth/get-current-user";
import { getAdminClientOrNull } from "@/lib/supabase/admin";
import { AdminConfigMissing } from "@/components/AdminConfigMissing";
import { PhysicalEvolution } from "@/components/physical-training/PhysicalEvolution";
import { PHYSICAL_LOG_DAYS } from "@/lib/physical-training/exercises";
import { loadPhysicalHistory, loadPhysicalLogSummary, loadPhysicalStudentInfo, loadSchoolExercises } from "@/lib/physical-training/logs.server";
import { PhysicalLogManager } from "./PhysicalLogManager";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ id: string }> };

/** Ficha do aluno › Registo físico: evolução por exercício, lançar/corrigir e apagar registos. */
export default async function CoachAlunoRegistoFisicoPage({ params }: Props) {
  const dbUser = await getCurrentDbUser();
  if (!dbUser || (dbUser.role !== "COACH" && dbUser.role !== "ADMIN")) redirect("/dashboard");
  const { id: studentId } = await params;
  const result = getAdminClientOrNull();
  if (!result.client) return <AdminConfigMissing errorType={result.error} />;
  const db = result.client;

  const { data: st } = await db.from("Student").select("schoolId").eq("id", studentId).maybeSingle();
  const schoolId = (st as { schoolId?: string | null } | null)?.schoolId ?? null;
  const [history, summary, info, custom] = await Promise.all([
    loadPhysicalHistory(studentId, db),
    loadPhysicalLogSummary(studentId, db),
    loadPhysicalStudentInfo([studentId], db),
    loadSchoolExercises(schoolId, db),
  ]);
  const logs = history
    .flatMap((h) => h.points.map((p) => ({ id: p.id, exercise: h.exercise, name: h.name, unit: h.unit, date: p.date, value: p.value, score: p.score })))
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : a.name.localeCompare(b.name)));
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Europe/Lisbon" });

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <section>
        <h2 style={{ margin: "0 0 4px", fontSize: 18, fontWeight: 800 }}>Evolução</h2>
        <p style={{ margin: "0 0 10px", fontSize: 13, color: "var(--text-secondary)" }}>
          {summary.average != null
            ? `Média dos últimos ${PHYSICAL_LOG_DAYS} dias: ${String(summary.average).replace(".", ",")} (conta 25% no Físico).`
            : `Sem registos nos últimos ${PHYSICAL_LOG_DAYS} dias: o Físico usa só a avaliação.`}
        </p>
        <PhysicalEvolution items={history} emptyText="Ainda não há registos físicos deste aluno." />
      </section>
      <PhysicalLogManager studentId={studentId} age={info[studentId]?.age ?? null} sex={info[studentId]?.sex ?? null} custom={custom} logs={logs} today={today} />
    </div>
  );
}
