import { AdminConfigMissing } from "@/components/AdminConfigMissing";
import { assertAdminPermission, hasAdminPermission } from "@/lib/permissions/assert";
import { RETRO_YEAR } from "@/lib/retrospective/config";
import { loadSchoolRetrospective } from "@/lib/retrospective/load.server";
import { getSchoolScope, hasNoSchool } from "@/lib/school-scope";
import { getAdminClientOrNull } from "@/lib/supabase/admin";
import { SchoolRetro } from "./SchoolRetro";

export const dynamic = "force-dynamic";
export const metadata = { title: `Retrospetiva ${RETRO_YEAR}` };

/** O ano da escola em números e, por baixo, a retrospetiva de cada aluno (que os alunos ainda não veem). */
export default async function AdminRetrospetivaPage() {
  await assertAdminPermission("admin:alunos:read");
  const result = getAdminClientOrNull();
  if (!result.client) return <AdminConfigMissing errorType={result.error} />;
  const scope = await getSchoolScope();
  if (hasNoSchool(scope)) return <p style={{ color: "var(--text-secondary)" }}>Não tens nenhuma escola atribuída.</p>;

  const [d, seesMoney] = await Promise.all([loadSchoolRetrospective(result.client, scope), hasAdminPermission("admin:financeiro:read")]);
  const school = scope.schools.find((s) => s.id === scope.selectedSchoolId)?.name ?? "Kingdom Fight School";
  return <SchoolRetro d={d} school={school} seesMoney={seesMoney} />;
}
