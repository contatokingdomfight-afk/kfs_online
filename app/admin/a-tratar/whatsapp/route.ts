import { NextRequest, NextResponse } from "next/server";
import { loadAdminTodo } from "@/lib/admin-todo";
import { todoItemId } from "@/lib/admin-todo-email";
import { ADMIN_TODO_ORDER, type AdminTodoKind } from "@/lib/admin-todo-rules";
import { getCurrentDbUser } from "@/lib/auth/get-current-user";
import { hasAdminPermission } from "@/lib/permissions/assert";
import { getSchoolScope } from "@/lib/school-scope";
import { getAdminClientOrNull } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

/** Alertas cujo item não é um aluno: o id é da encomenda ou da inscrição na experimental. */
const NOT_BY_STUDENT = new Set<AdminTodoKind>(["encomendas", "confirmar", "experimentais"]);

/**
 * Passagem dos e-mails «A tratar» para o WhatsApp: o e-mail só leva o id do item; o telefone e a
 * mensagem são lidos aqui, já com login, permissão e escola verificados. Não envia nada.
 * É uma rota (e não uma página) para responder logo com o redirecionamento, sem carregar o admin;
 * por isso não passa pelo layout e tem de verificar tudo aqui.
 */
export async function GET(request: NextRequest) {
  const go = (to: string) => {
    const res = NextResponse.redirect(new URL(to, request.url));
    res.headers.set("Cache-Control", "no-store");
    return res;
  };

  const user = await getCurrentDbUser();
  if (!user) return go("/sign-in");
  if (user.role !== "ADMIN") return go("/dashboard");
  if (!(await hasAdminPermission("admin:financeiro:read"))) return go("/admin");

  const tipo = request.nextUrl.searchParams.get("tipo");
  const id = request.nextUrl.searchParams.get("id");
  const kind = ADMIN_TODO_ORDER.find((k) => k === tipo);
  const { client } = getAdminClientOrNull();
  if (!kind || !id || !client) return go("/admin/a-tratar");

  // Admin Geral: todas as escolas (menos a Demo), mesmo com uma escolhida no seletor. Diretor: só as suas.
  const scope = await getSchoolScope();
  const schoolIds: (string | null)[] = scope.kind === "network" ? [null] : scope.kind === "school" ? scope.schoolIds : [];
  const options = NOT_BY_STUDENT.has(kind) ? {} : { onlyStudentId: id };
  for (const schoolId of schoolIds) {
    const groups = await loadAdminTodo(client, schoolId, options);
    const item = groups.find((g) => g.kind === kind)?.items.find((it) => todoItemId(it) === id);
    if (item?.whatsappUrl) return go(item.whatsappUrl);
    if (item) break;
  }
  // Já tratado, ou sem telefone: mostra a lista desse assunto.
  return go(`/admin/a-tratar?tipo=${kind}`);
}
