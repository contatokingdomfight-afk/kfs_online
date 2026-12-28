/**
 * Primeiro segmento de todas as rotas de app/. O middleware usa isto para responder 404 (em vez de mandar
 * para o login) quando um visitante sem sessão abre um endereço que não existe.
 * Falha para o lado seguro: uma rota nova que falte aqui dá 404 a quem não tem sessão, nunca fica aberta.
 * lib/app-route-segments.test.ts avisa quando falta alguma.
 */
export const APP_ROUTE_SEGMENTS: ReadonlySet<string> = new Set([
  "academy",
  "adesao",
  "admin",
  "api",
  "arbitragem",
  "aula-experimental",
  "auth",
  "certificado",
  "check-in",
  "coach",
  "como-sou-avaliado",
  "dashboard",
  "demo",
  "diagnostico-sessao",
  "en",
  "escolher-plano",
  "google9cb39fea2914bcd5.html",
  "jiu-jitsu-sintra",
  "julgamento",
  "lista_espera",
  "loja",
  "modalidades",
  "muay-thai-sintra",
  "onboarding",
  "privacidade",
  "professor",
  "sign-in",
  "sign-up",
  "sistema-pontuacao",
  "t",
  "termos",
  "timer",
  "waiver-signing",
]);

export function isKnownAppRoute(pathname: string): boolean {
  const first = pathname.split("/")[1] ?? "";
  return first === "" || APP_ROUTE_SEGMENTS.has(first);
}
