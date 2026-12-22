/** Euros sempre no mesmo formato em todo o financeiro (norma pt-PT): «55,00 €», «12 345,00 €». */
export function formatEur(n: number): string {
  return `${(Number.isFinite(n) ? n : 0).toLocaleString("pt-PT", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;
}

/** Com sinal: «+412,40 €» / «−146,30 €». */
export function formatEurSigned(n: number): string {
  return `${n >= 0 ? "+" : "−"}${formatEur(Math.abs(n))}`;
}
