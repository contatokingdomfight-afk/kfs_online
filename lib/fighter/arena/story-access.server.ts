import "server-only";

import { getCurrentDbUser } from "@/lib/auth/get-current-user";

/**
 * Modo História: por agora só os admins o veem (decisão de 2026-12-06), para o testarem antes de abrir
 * aos alunos. Para abrir a todos, basta devolver sempre true.
 */
export async function canSeeStory(): Promise<boolean> {
  const u = await getCurrentDbUser().catch(() => null);
  return u?.role === "ADMIN";
}
