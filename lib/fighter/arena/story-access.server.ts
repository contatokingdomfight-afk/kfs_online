import "server-only";

import { getCurrentDbUser } from "@/lib/auth/get-current-user";
import { hasAdminPermission } from "@/lib/permissions/assert";

/** Modo História: aberto a todos os alunos desde 2026-12-28. Para o fechar outra vez, devolver false. */
export async function canSeeStory(): Promise<boolean> {
  return true;
}

/**
 * Quem confirma os desafios feitos na escola: professores e admins que podem alterar alunos.
 * Os treinadores assistentes não. A escola de cada aluno valida-se à parte, em cada ação.
 */
export async function canConfirmStory(): Promise<boolean> {
  const u = await getCurrentDbUser().catch(() => null);
  if (u?.role !== "ADMIN" && u?.role !== "COACH") return false;
  return hasAdminPermission("admin:alunos:write");
}
