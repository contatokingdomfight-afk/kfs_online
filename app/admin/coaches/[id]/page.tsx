import { isPersonalTableMissing } from "@/lib/personal-training";
import { CoachModalitiesEditor, type CoachSchoolModalities } from "./CoachModalitiesEditor";
import { loadModalityOffering, offeredModalities } from "@/lib/school-modalities";
import { BACKOFFICE_SCHOOLS_FILTER } from "@/lib/cached-reference-data";
import { getSchoolScope, coachIdsInScope, filterSchools } from "@/lib/school-scope";
import Link from "next/link";
import { getAdminClientOrNull } from "@/lib/supabase/admin";
import { AdminConfigMissing } from "@/components/AdminConfigMissing";
import { getCurrentDbUser } from "@/lib/auth/get-current-user";
import { redirect } from "next/navigation";
import { EditarCoachForm } from "./EditarCoachForm";
import { CoachActiveToggle } from "../CoachActiveToggle";
import { DeleteCoachButton } from "./DeleteCoachButton";

type Props = { params: Promise<{ id: string }> };

export default async function AdminCoachEditarPage({ params }: Props) {
  const dbUser = await getCurrentDbUser();
  if (!dbUser || dbUser.role !== "ADMIN") redirect("/dashboard");

  const { id: coachId } = await params;
  // Multi-escola: coach sem nenhuma escola do diretor.
  { const ids = await coachIdsInScope(); if (ids && !ids.includes(coachId)) redirect("/admin/coaches"); }
  const result = getAdminClientOrNull();
  if (!result.client) return <AdminConfigMissing errorType={result.error} />;
  const supabase = result.client;

  const schoolScope = await getSchoolScope();
  const { data: coach } = await supabase.from("Coach").select("id, userId, specialties, studentId, hourly_rate, is_active").eq("id", coachId).single();

  if (!coach) {
    return (
      <div>
        <p style={{ color: "var(--text-secondary)", marginBottom: 16 }}>Coach não encontrado.</p>
        <Link href="/admin/coaches" className="btn btn-secondary" style={{ textDecoration: "none" }}>
          ← Voltar à lista
        </Link>
      </div>
    );
  }

  const [{ data: user }, studentRes, coachSchoolsRes, schoolsRes] = await Promise.all([
    supabase.from("User").select("id, name, email").eq("id", coach.userId).single(),
    coach.studentId
      ? supabase.from("Student").select("id, can_create_courses").eq("id", coach.studentId).single()
      : Promise.resolve({ data: null }),
    supabase.from("CoachSchool").select("schoolId").eq("coachId", coachId),
    filterSchools(supabase.from("School").select("id, name"), schoolScope.kind === "school" ? schoolScope.schoolIds : null, "id").or(BACKOFFICE_SCHOOLS_FILTER).order("name", { ascending: true }),
  ]);

  const student = studentRes.data;
  const initialSchoolIds = (coachSchoolsRes.data ?? []).map((r) => r.schoolId);
  const schoolsList = schoolsRes.data ?? [];

  // Modalidades por escola (remuneração): só as escolas do coach que este admin pode gerir.
  const editableSchools = schoolsList.filter((s) => initialSchoolIds.includes(s.id));
  const { data: coachMods } = await supabase.from("CoachModality").select("schoolId, modalityCode").eq("coachId", coachId);
  const { data: personalRates, error: personalErr } = await supabase.from("CoachPersonalRate").select("schoolId, sharePct").eq("coachId", coachId);
  // Sem isto, uma falha de leitura mostrava o campo vazio e «Guardar» apagava a percentagem.
  if (personalErr && !isPersonalTableMissing(personalErr)) throw new Error(personalErr.message);
  const personalPct = new Map((personalRates ?? []).map((r) => [r.schoolId as string, Number(r.sharePct)]));
  const modalitySchools: CoachSchoolModalities[] = await Promise.all(
    editableSchools.map(async (s) => ({
      schoolId: s.id as string,
      schoolName: (s.name as string) ?? s.id,
      offered: offeredModalities(await loadModalityOffering(supabase, s.id as string), s.id as string).map((m) => ({ code: m.code, name: m.name })),
      selected: (coachMods ?? []).filter((m) => m.schoolId === s.id).map((m) => m.modalityCode as string),
      personalSharePct: personalPct.get(s.id as string) ?? null,
    }))
  );

  return (
    <div style={{ maxWidth: "min(420px, 100%)" }}>
      <div style={{ marginBottom: "clamp(20px, 5vw, 24px)" }}>
        <Link
          href="/admin/coaches"
          style={{
            color: "var(--text-secondary)",
            fontSize: "clamp(15px, 3.8vw, 17px)",
            textDecoration: "none",
            fontWeight: 500,
          }}
        >
          ← Voltar
        </Link>
      </div>
      <h1 style={{ margin: "0 0 clamp(16px, 4vw, 20px) 0", fontSize: "clamp(20px, 5vw, 24px)", fontWeight: 600, color: "var(--text-primary)" }}>
        Editar coach
      </h1>
      <p style={{ margin: "0 0 clamp(20px, 5vw, 24px) 0", fontSize: "clamp(14px, 3.5vw, 16px)", color: "var(--text-secondary)" }}>
        {user?.email}
      </p>

      <div
        className="card"
        style={{
          marginBottom: "clamp(20px, 5vw, 24px)",
          padding: "clamp(16px, 4vw, 20px)",
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 12,
        }}
      >
        <div>
          <span style={{ fontSize: "clamp(14px, 3.5vw, 16px)", fontWeight: 600, color: "var(--text-primary)" }}>
            Acesso à plataforma
          </span>
          <p style={{ margin: "4px 0 0 0", fontSize: "clamp(13px, 3.2vw, 15px)", color: "var(--text-secondary)" }}>
            {(coach as { is_active?: boolean }).is_active !== false ? "Ativo — o coach pode aceder à área professor." : "Inativo — o coach não consegue aceder à área /coach."}
          </p>
        </div>
        <CoachActiveToggle coachId={coachId} isActive={(coach as { is_active?: boolean }).is_active !== false} />
      </div>

      <EditarCoachForm
        coachId={coachId}
        initialName={user?.name ?? ""}
        initialSpecialties={coach.specialties ?? ""}
        initialHourlyRate={coach.hourly_rate != null ? Number(coach.hourly_rate) : null}
        studentId={student?.id ?? null}
        initialCanCreateCourses={student?.can_create_courses ?? false}
        schools={schoolsList}
        initialSchoolIds={initialSchoolIds}
      />

      <CoachModalitiesEditor coachId={coachId} schools={modalitySchools} />

      <div style={{ marginTop: "clamp(32px, 8vw, 40px)" }}>
        <DeleteCoachButton coachId={coachId} coachName={user?.name ?? user?.email ?? "este coach"} />
      </div>
    </div>
  );
}
