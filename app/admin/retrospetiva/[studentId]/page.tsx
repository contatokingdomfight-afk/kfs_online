import { notFound } from "next/navigation";
import { AdminConfigMissing } from "@/components/AdminConfigMissing";
import { RetroStory } from "@/components/retrospective/RetroStory";
import { assertAdminPermission } from "@/lib/permissions/assert";
import { RETRO_YEAR } from "@/lib/retrospective/config";
import { loadStudentRetrospective } from "@/lib/retrospective/load.server";
import { schoolAccessErrorForStudent } from "@/lib/school-scope";
import { getAdminClientOrNull } from "@/lib/supabase/admin";
import { getLocaleFromCookies } from "@/lib/theme-locale-server";

export const dynamic = "force-dynamic";
export const metadata = { title: `Retrospetiva ${RETRO_YEAR}` };

/** Pré-visualização dos cartões de um aluno, tal como ele os vai ver. */
export default async function AdminRetrospetivaAlunoPage({ params }: { params: Promise<{ studentId: string }> }) {
  await assertAdminPermission("admin:alunos:read");
  const { studentId } = await params;
  // Um diretor só abre alunos da sua escola.
  if (await schoolAccessErrorForStudent(studentId)) notFound();
  const result = getAdminClientOrNull();
  if (!result.client) return <AdminConfigMissing errorType={result.error} />;
  const [data, locale] = await Promise.all([loadStudentRetrospective(result.client, studentId), getLocaleFromCookies()]);
  if (!data) notFound();
  return <RetroStory data={data} locale={locale as "pt" | "en"} backHref="/admin/retrospetiva" preview />;
}
