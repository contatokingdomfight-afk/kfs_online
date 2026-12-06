import { redirect } from "next/navigation";
import { getCurrentDbUser } from "@/lib/auth/get-current-user";
import { getSchoolScope, scopedSchoolIds } from "@/lib/school-scope";
import { getAdminClientOrNull } from "@/lib/supabase/admin";
import { arenaName } from "@/lib/fighter/arena/arena.server";
import { STORY_TITLE } from "@/lib/fighter/arena/story";
import { loadPendingChallenges, loadRecentConfirmations } from "@/lib/fighter/arena/story.server";
import { StoryChallengeConfirm } from "@/components/story/StoryChallengeConfirm";
import { UndoConfirmation } from "./UndoConfirmation";

export const dynamic = "force-dynamic";
export const metadata = { title: "Desafios da história" };

/** Professores e admin: confirmar os desafios do Modo História feitos na escola. */
export default async function CoachHistoriaPage() {
  const dbUser = await getCurrentDbUser();
  if (!dbUser || dbUser.role !== "ADMIN") redirect("/coach");
  const schoolIds = scopedSchoolIds(await getSchoolScope());
  const db = getAdminClientOrNull().client;
  if (!db) return <p>Configuração do servidor em falta.</p>;

  // Colegas possíveis para os desafios em par: alunos ativos das escolas do professor.
  let q = db.from("Student").select("id, User!Student_userId_fkey(name)").eq("status", "ATIVO").limit(2000);
  if (schoolIds) q = q.in("schoolId", schoolIds);
  const [{ data: act }, pending, recent] = await Promise.all([q, loadPendingChallenges({ schoolIds }), loadRecentConfirmations(schoolIds)]);
  const partners = ((act ?? []) as unknown as { id: string; User: { name: string | null } | null }[])
    .map((s) => ({ studentId: s.id, name: arenaName(s.User?.name ?? "", null) }))
    .filter((s) => s.name)
    .sort((a, b) => a.name.localeCompare(b.name));
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Europe/Lisbon" });

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16, maxWidth: 980 }}>
      <header>
        <h1 style={{ margin: 0, fontSize: "clamp(20px, 5vw, 26px)", fontWeight: 800 }}>📖 Desafios da história</h1>
        <p style={{ margin: "4px 0 0", fontSize: 14, color: "var(--text-secondary)" }}>
          No Modo História «{STORY_TITLE}», os alunos só avançam para a porta seguinte depois de um desafio feito na escola. Confirma aqui quando os vires fazer (ou na página da aula).
        </p>
      </header>
      <StoryChallengeConfirm pending={pending} partners={partners} today={today} />
      {recent.length > 0 && (
        <section style={{ border: "1px solid var(--border)", borderRadius: 12, background: "var(--surface)", padding: 14 }}>
          <h2 style={{ margin: "0 0 8px", fontSize: 15, fontWeight: 800 }}>Últimas confirmações</h2>
          <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
            {recent.map((r) => (
              <li key={r.id} style={{ display: "flex", alignItems: "center", gap: 10, padding: "7px 0", borderTop: "1px solid var(--border)", flexWrap: "wrap", fontSize: 13 }}>
                <span style={{ flex: 1, minWidth: 200 }}>
                  <b>{r.studentName}</b>{r.partnerName ? ` (com ${r.partnerName})` : ""} · {r.challengeTitle}
                  <span style={{ color: "var(--text-secondary)" }}> · {r.doneOn.split("-").reverse().join("/")} · por {r.by}</span>
                </span>
                <UndoConfirmation id={r.id} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
