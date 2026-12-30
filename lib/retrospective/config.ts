/** Retrospetiva anual («O teu 2026»). */
export const RETRO_YEAR = 2026;

/**
 * Interruptor dos alunos (aberto a todos em 2026-12-30). Com `false`, só os administradores a veem: a da escola em /admin/retrospetiva
 * e a sua, na área de aluno. Para os outros alunos a página dá 404 e o aviso na home não aparece.
 */
export const RETRO_FOR_STUDENTS: boolean = true;

/** Quem pode abrir a sua retrospetiva na área de aluno. */
export function canSeeOwnRetro(role: string | null | undefined, forStudents = RETRO_FOR_STUDENTS): boolean {
  return forStudents || role === "ADMIN";
}

/** Dias em que o aviso aparece na home do aluno. Os administradores veem-no já, sem esperar pelo início. */
export const RETRO_BANNER_FROM = "2026-12-30";
export const RETRO_BANNER_UNTIL = "2027-01-15";

/** Abaixo disto o aluno recebe a versão curta, sem números fracos. */
export const RETRO_MIN_CLASSES = 5;

export function showsRetroBanner(role: string | null | undefined, todayYmd: string, forStudents = RETRO_FOR_STUDENTS): boolean {
  return canSeeOwnRetro(role, forStudents) && todayYmd <= RETRO_BANNER_UNTIL && (role === "ADMIN" || todayYmd >= RETRO_BANNER_FROM);
}
