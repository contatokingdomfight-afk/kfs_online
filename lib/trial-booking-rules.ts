/**
 * Dias em que não se marca aula experimental: sábados e feriados (nacionais + municipal de Sintra).
 * Usado na lista de horários de /aula-experimental e revalidado na ação de marcação.
 */

/** Domingo de Páscoa (algoritmo de Meeus/Jones/Butcher), em UTC. */
function easterSundayUtc(year: number): Date {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(Date.UTC(year, month - 1, day));
}

function ymdUtc(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/** Feriados fixos: nacionais + Sintra (29/06, São Pedro). */
const FIXED_HOLIDAYS_MMDD = new Set([
  "01-01", // Ano Novo
  "04-25", // Dia da Liberdade
  "05-01", // Dia do Trabalhador
  "06-10", // Dia de Portugal
  "06-29", // Feriado municipal de Sintra
  "08-15", // Assunção de Nossa Senhora
  "10-05", // Implantação da República
  "11-01", // Todos os Santos
  "12-01", // Restauração da Independência
  "12-08", // Imaculada Conceição
  "12-25", // Natal
]);

export function isPortugueseHoliday(ymd: string): boolean {
  if (FIXED_HOLIDAYS_MMDD.has(ymd.slice(5))) return true;
  const easter = easterSundayUtc(Number(ymd.slice(0, 4)));
  const offset = (days: number) => ymdUtc(new Date(easter.getTime() + days * 86_400_000));
  // Sexta-feira Santa, Páscoa, Corpo de Deus
  return ymd === offset(-2) || ymd === offset(0) || ymd === offset(60);
}

function isSaturday(ymd: string): boolean {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay() === 6;
}

/** true se nesse dia não se aceita marcação de aula experimental. */
export function isTrialBookingBlockedDate(ymd: string): boolean {
  return isSaturday(ymd) || isPortugueseHoliday(ymd);
}
