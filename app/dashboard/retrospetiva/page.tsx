import { notFound, redirect } from "next/navigation";
import { RetroStory } from "@/components/retrospective/RetroStory";
import { getCurrentStudentId } from "@/lib/auth/get-current-student";
import { getCurrentDbUser } from "@/lib/auth/get-current-user";
import { RETRO_YEAR, canSeeOwnRetro } from "@/lib/retrospective/config";
import { loadStudentRetrospective } from "@/lib/retrospective/load.server";
import { getAdminClientOrNull } from "@/lib/supabase/admin";
import { getLocaleFromCookies } from "@/lib/theme-locale-server";

export const dynamic = "force-dynamic";
export const metadata = { title: `Retrospetiva ${RETRO_YEAR}` };

/** A retrospetiva do próprio aluno. Por agora só para quem também é administrador (`canSeeOwnRetro`). */
export default async function DashboardRetrospetivaPage() {
  if (!canSeeOwnRetro((await getCurrentDbUser())?.role)) notFound();
  const studentId = await getCurrentStudentId();
  if (!studentId) redirect("/sign-in");
  const db = getAdminClientOrNull().client;
  if (!db) notFound();
  const [data, locale] = await Promise.all([loadStudentRetrospective(db, studentId), getLocaleFromCookies()]);
  if (!data) redirect("/dashboard");
  return <RetroStory data={data} locale={locale as "pt" | "en"} backHref="/dashboard" />;
}
