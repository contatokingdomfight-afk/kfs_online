import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * O trigger do "Student" grava cada mudança de estado com source 'SISTEMA'.
 * Quando a mudança vem do admin, marca a linha mais recente (do último minuto) com quem mudou.
 */
export async function markStatusChangeByAdmin(
  supabase: SupabaseClient,
  studentId: string,
  adminUserId: string
): Promise<void> {
  const since = new Date(Date.now() - 60_000).toISOString();
  const { data } = await supabase
    .from("StudentStatusHistory")
    .select("id")
    .eq("studentId", studentId)
    .eq("source", "SISTEMA")
    .is("changedByUserId", null)
    .gte("changedAt", since)
    .order("changedAt", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!data) return;
  await supabase
    .from("StudentStatusHistory")
    .update({ source: "ADMIN", changedByUserId: adminUserId })
    .eq("id", (data as { id: string }).id);
}
