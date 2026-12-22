import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getAdminClientOrNull } from "@/lib/supabase/admin";
import { getCurrentStudentId } from "@/lib/auth/get-current-student";
import { requirePlan } from "@/lib/require-plan";
import { levelFromXp } from "@/lib/levels";
import { loadStudentXpTotal } from "@/lib/student-xp-total";
import {
  loadFighterAvatar,
  loadFighterGrade,
  loadFighterTraits,
  loadRecentGraduation,
  loadUnlockContext,
} from "@/lib/fighter/fighter.server";
import { loadFighterAttributes } from "@/lib/fighter/fighter-attributes.server";
import { isLegend } from "@/lib/fighter/arena/config";
import { FighterStudio } from "./FighterStudio";
import { countChampionships } from "@/lib/fighter/arena/tournament.server";

export const metadata = { title: "O meu Fighter" };

function shortName(full: string | null | undefined): string {
  const parts = (full ?? "").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "Fighter";
  if (parts.length === 1) return parts[0];
  return `${parts[0]} ${parts[parts.length - 1][0]}.`;
}

export default async function FighterPage() {
  await requirePlan();
  const studentId = await getCurrentStudentId();
  if (!studentId) redirect("/sign-in");

  const supabase = await createClient();
  const db = getAdminClientOrNull().client ?? supabase;

  const [avatar, traits, grade, ctx, xp, student, attributes, ceremony, trophies] = await Promise.all([
    loadFighterAvatar(studentId, { create: true }),
    loadFighterTraits(studentId),
    loadFighterGrade(studentId),
    loadUnlockContext(supabase, studentId),
    loadStudentXpTotal(supabase, studentId),
    db.from("Student").select("createdAt, User!Student_userId_fkey(name), School(name)").eq("id", studentId).maybeSingle(),
    loadFighterAttributes(supabase, studentId),
    loadRecentGraduation(studentId),
    countChampionships(studentId).catch(() => 0),
  ]);

  const row = student.data as { createdAt?: string; User?: { name?: string | null } | null; School?: { name?: string | null } | null } | null;
  const level = levelFromXp(xp);
  const legend = isLegend(studentId);
  // As Lendas da escola têm sempre os atributos no máximo (é público: ver «Como funciona»).
  const shownAttributes = legend
    ? {
        scores: [["tecnico", "Técnico"], ["tatico", "Tático"], ["fisico", "Físico"], ["mental", "Mental"], ["teorico", "Teórico"]].map(([id, label]) => ({ id, label, value: 10 })),
        lastEvaluationAt: null,
        physicalOnly: false,
      }
    : attributes;

  return (
    <div className="max-w-[min(1040px,100%)] mx-auto pb-8">
      <div className="mb-4">
        <Link
          href="/dashboard/evolucao"
          className="text-[var(--text-secondary)] text-sm font-medium no-underline hover:text-[var(--text-primary)]"
        >
          ← Evolução
        </Link>
      </div>
      <FighterStudio
        name={shortName(row?.User?.name)}
        schoolName={row?.School?.name ?? null}
        avatar={avatar}
        traits={traits.map((t) => t.code)}
        grade={grade}
        ctx={ctx}
        level={level}
        attributes={shownAttributes}
        legend={legend}
        ceremony={ceremony}
        trophies={trophies}
      />
    </div>
  );
}
