/** Retrospetiva anual («O teu 2026»). */
export const RETRO_YEAR = 2026;

/**
 * Interruptor dos alunos. Com `false`, só os administradores a veem (em /admin/retrospetiva):
 * a página do aluno dá 404 e o aviso na home não aparece.
 */
export const RETRO_FOR_STUDENTS: boolean = false;

/** Dias em que o aviso aparece na home do aluno (com o interruptor ligado). */
export const RETRO_BANNER_FROM = "2026-12-31";
export const RETRO_BANNER_UNTIL = "2027-01-15";

/** Abaixo disto o aluno recebe a versão curta, sem números fracos. */
export const RETRO_MIN_CLASSES = 5;

export function isRetroBannerDay(todayYmd: string): boolean {
  return RETRO_FOR_STUDENTS && todayYmd >= RETRO_BANNER_FROM && todayYmd <= RETRO_BANNER_UNTIL;
}
