import { notFound, redirect } from "next/navigation";
import { RetroStory } from "@/components/retrospective/RetroStory";
import { getCurrentStudentId } from "@/lib/auth/get-current-student";
import { RETRO_FOR_STUDENTS, RETRO_YEAR } from "@/lib/retrospective/config";
import { loadStudentRetrospective } from "@/lib/retrospective/load.server";
import { getAdminClientOrNull } from "@/lib/supabase/admin";
import { getLocaleFromCookies } from "@/lib/theme-locale-server";

export const dynamic = "force-dynamic";
export const metadata = { title: `Retrospetiva ${RETRO_YEAR}` };

/** A retrospetiva do próprio aluno. Fechada enquanto RETRO_FOR_STUDENTS estiver desligado. */
export default async function DashboardRetrospetivaPage() {
  if (!RETRO_FOR_STUDENTS) notFound();
  const studentId = await getCurrentStudentId();
  if (!studentId) redirect("/sign-in");
  const db = getAdminClientOrNull().client;
  if (!db) notFound();
  const [data, locale] = await Promise.all([loadStudentRetrospective(db, studentId), getLocaleFromCookies()]);
  if (!data) redirect("/dashboard");
  return <RetroStory data={data} locale={locale as "pt" | "en"} backHref="/dashboard" />;
}
