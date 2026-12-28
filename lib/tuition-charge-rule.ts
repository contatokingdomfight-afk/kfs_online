/**
 * Quem recebe mensalidade automática. Ficam de fora o «Acesso total» dado pelo admin (acesso sem
 * cobrança) e os planos de 0 € (ex.: Personal, pago por pacotes registados à mão). As famílias
 * seguem sempre a mensalidade do grupo.
 */
export function chargesMonthlyTuition(input: {
  inFamily: boolean;
  adminGrantedFullAccess: boolean | null | undefined;
  planPriceMonthly: number | string | null | undefined;
}): boolean {
  if (input.inFamily) return true;
  if (input.adminGrantedFullAccess) return false;
  return Number(input.planPriceMonthly ?? 0) > 0;
}
