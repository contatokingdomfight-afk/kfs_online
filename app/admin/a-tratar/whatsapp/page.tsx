import { redirect } from "next/navigation";
import { AdminConfigMissing } from "@/components/AdminConfigMissing";
import { loadAdminTodo } from "@/lib/admin-todo";
import { TODO_EMAIL_DAYS, todoItemId } from "@/lib/admin-todo-email";
import { ADMIN_TODO_ORDER, type AdminTodoKind } from "@/lib/admin-todo-rules";
import { hasAdminPermission } from "@/lib/permissions/assert";
import { getSchoolScope } from "@/lib/school-scope";
import { getAdminClientOrNull } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

/**
 * Passagem do e-mail semanal para o WhatsApp: o e-mail só leva o id do item; o telefone e a
 * mensagem são lidos aqui, já com login, permissão e escola verificados. Não envia nada.
 */
export default async function TodoWhatsAppPage({ searchParams }: { searchParams: Promise<{ tipo?: string; id?: string }> }) {
  const { tipo, id } = await searchParams;
  if (!(await hasAdminPermission("admin:financeiro:read"))) redirect("/admin");
  const kind = ADMIN_TODO_ORDER.find((k): k is AdminTodoKind => k === tipo);
  if (!kind || !id) redirect("/admin/a-tratar");

  const result = getAdminClientOrNull();
  if (!result.client) return <AdminConfigMissing errorType={result.error} />;

  // Admin Geral: todas as escolas (menos a Demo), mesmo com uma escolhida no seletor. Diretor: só as suas.
  const scope = await getSchoolScope();
  const schoolIds: (string | null)[] = scope.kind === "network" ? [null] : scope.kind === "school" ? scope.schoolIds : [];
  let target: string | null = null;
  for (const schoolId of schoolIds) {
    const groups = await loadAdminTodo(result.client, schoolId, { upcomingDays: TODO_EMAIL_DAYS });
    const item = groups.find((g) => g.kind === kind)?.items.find((it) => todoItemId(it) === id);
    if (item) {
      target = item.whatsappUrl;
      break;
    }
  }
  // Já tratado, ou sem telefone: mostra a lista desse assunto.
  redirect(target ?? `/admin/a-tratar?tipo=${kind}`);
}
