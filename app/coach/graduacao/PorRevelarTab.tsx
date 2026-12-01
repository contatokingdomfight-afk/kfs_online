import Link from "next/link";
import type { SupabaseClient } from "@supabase/supabase-js";
import { CalendarClock, ChevronRight } from "lucide-react";
import { getSchoolScope, scopedSchoolIds } from "@/lib/school-scope";
import { filterSchools } from "@/lib/school-scope-rules";
import { inChunks } from "@/lib/graduation/queries";
import { BeltSwatch } from "@/components/graduation/BeltSwatch";
import { GradeName } from "@/components/graduation/GradeName";
import { formatExamDate } from "@/components/graduation/ExamStatusChip";

type Candidate = { id: string; eventId: string; studentId: string; gradeId: string; placementAwardedGradeId: string | null; mode: string | null };
type Event = { id: string; title: string; modalityCode: string; scheduledAt: string; resultsRevealAt: string | null };

/** Aprovados cujo resultado ainda não foi revelado (liberado) na plataforma, agrupados por exame. */
export async function PorRevelarTab({ supabase, modalities }: { supabase: SupabaseClient; modalities: { code: string; name: string }[] }) {
  const { data: eventsData } = await filterSchools(
    supabase.from("GraduationExamEvent").select("id, title, modalityCode, scheduledAt, resultsRevealAt"),
    scopedSchoolIds(await getSchoolScope())
  );
  const events = (eventsData ?? []) as Event[];
  const eventById = new Map(events.map((e) => [e.id, e]));

  const candidates = await inChunks(
    [...eventById.keys()],
    async (chunk) =>
      ((
        await supabase
          .from("GraduationExamCandidate")
          .select("id, eventId, studentId, gradeId, placementAwardedGradeId, mode")
          .eq("status", "PASSED")
          .is("revealedAt", null)
          .in("eventId", chunk)
      ).data ?? []) as Candidate[]
  );

  const studentIds = [...new Set(candidates.map((c) => c.studentId))];
  const gradeIds = [...new Set(candidates.map((c) => c.placementAwardedGradeId ?? c.gradeId))];
  const [students, grades] = await Promise.all([
    inChunks(studentIds, async (chunk) => ((await supabase.from("Student").select("id, userId").in("id", chunk)).data ?? []) as { id: string; userId: string | null }[]),
    inChunks(gradeIds, async (chunk) => ((await supabase.from("GraduationGrade").select("id, name, colors").in("id", chunk)).data ?? []) as { id: string; name: string; colors: string[] | null }[]),
  ]);
  const userIds = [...new Set(students.map((s) => s.userId).filter((v): v is string => !!v))];
  const users = await inChunks(userIds, async (chunk) => ((await supabase.from("User").select("id, name").in("id", chunk)).data ?? []) as { id: string; name: string | null }[]);

  const userName = new Map(users.map((u) => [u.id, (u.name ?? "").trim()]));
  const studentName = new Map(students.map((s) => [s.id, (s.userId && userName.get(s.userId)) || "Aluno"]));
  const gradeById = new Map(grades.map((g) => [g.id, g]));
  const modalityName = new Map(modalities.map((m) => [m.code, m.name]));

  const groups = new Map<string, Candidate[]>();
  for (const c of candidates) {
    if (!eventById.has(c.eventId)) continue;
    groups.set(c.eventId, [...(groups.get(c.eventId) ?? []), c]);
  }
  // Primeiro os que serão revelados mais cedo; sem data no fim.
  const ordered = [...groups.keys()]
    .map((id) => eventById.get(id)!)
    .sort((a, b) => (a.resultsRevealAt ?? "9999").localeCompare(b.resultsRevealAt ?? "9999") || a.scheduledAt.localeCompare(b.scheduledAt));

  const listStyle: React.CSSProperties = { listStyle: "none", padding: 0, margin: 0, display: "flex", flexDirection: "column", gap: "var(--space-2)" };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-3)" }}>
      <p style={{ margin: 0, fontSize: "var(--text-sm)", color: "var(--text-secondary)", lineHeight: 1.5 }}>
        {candidates.length === 0
          ? "Não há aprovados à espera de revelação. Os resultados aparecem aqui depois de aprovares um aluno e até serem revelados."
          : `${candidates.length} ${candidates.length === 1 ? "aluno aprovado ainda não sabe" : "alunos aprovados ainda não sabem"} o resultado. O grau é atribuído e o aluno notificado na data de revelação (ou quando carregas em «Revelar agora» no exame).`}
      </p>

      {ordered.map((e) => {
        const rows = (groups.get(e.id) ?? [])
          .map((c) => ({ c, name: studentName.get(c.studentId) ?? "Aluno", grade: gradeById.get(c.placementAwardedGradeId ?? c.gradeId) }))
          .sort((a, b) => a.name.localeCompare(b.name, "pt"));
        return (
          <section key={e.id} style={{ display: "flex", flexDirection: "column", gap: "var(--space-2)" }}>
            <Link
              href={`/coach/graduacao/${e.id}?separador=aprovados`}
              style={{ display: "flex", alignItems: "center", gap: 8, marginTop: "var(--space-2)", textDecoration: "none", color: "var(--text-primary)" }}
            >
              <div style={{ flex: 1, minWidth: 0 }}>
                <strong style={{ display: "block", fontSize: "var(--text-base)" }}>{e.title}</strong>
                <span style={{ display: "inline-flex", alignItems: "center", gap: 4, marginTop: 2, fontSize: "var(--text-xs)", color: "var(--text-secondary)" }}>
                  <CalendarClock size={13} aria-hidden />
                  {e.resultsRevealAt ? `Revelação: ${formatExamDate(e.resultsRevealAt)}` : "Sem data de revelação"} · {modalityName.get(e.modalityCode) ?? e.modalityCode}
                </span>
              </div>
              <ChevronRight size={18} aria-hidden style={{ color: "var(--text-secondary)", flexShrink: 0 }} />
            </Link>
            <ul style={listStyle}>
              {rows.map(({ c, name, grade }) => (
                <li key={c.id} className="card" style={{ display: "flex", alignItems: "center", gap: "var(--space-3)" }}>
                  <BeltSwatch colors={(grade?.colors ?? []).filter(Boolean)} width={36} height={12} modality={e.modalityCode} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <strong style={{ display: "block", fontSize: "var(--text-base)", overflowWrap: "anywhere" }}>{name}</strong>
                    <span style={{ display: "block", marginTop: 2, fontSize: "var(--text-sm)", color: "var(--text-secondary)" }}>
                      {c.mode === "PLACEMENT" ? "Nivelamento · " : ""}
                      <GradeName name={grade?.name ?? "Grau"} />
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
