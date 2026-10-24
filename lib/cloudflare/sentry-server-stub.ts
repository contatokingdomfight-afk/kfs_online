/**
 * Substitui `@sentry/nextjs` no bundle do servidor quando `DEPLOY_TARGET=cloudflare`
 * (alias em next.config.mjs). O SDK de servidor do Sentry pesa demasiado para o limite
 * de 10 MiB do Worker; no browser continua o SDK real.
 */
const noop = () => undefined;

export const init = noop;
export const captureMessage = noop;
export const captureException = noop;
export const captureRequestError = noop;
export const setUser = noop;
export const setTag = noop;
export const setContext = noop;
export const addBreadcrumb = noop;
export const withScope = (cb: (scope: unknown) => void) =>
  cb({ setTag: noop, setExtra: noop, setContext: noop, setLevel: noop, setUser: noop });
