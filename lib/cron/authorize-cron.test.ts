import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { authorizeCronRequest } from "./authorize-cron";

const pedido = (headers: Record<string, string> = {}) => ({ headers: new Headers(headers) }) as Parameters<typeof authorizeCronRequest>[0];

describe("authorizeCronRequest", () => {
  beforeEach(() => vi.stubEnv("CRON_SECRET", "segredo-de-teste"));
  afterEach(() => vi.unstubAllEnvs());

  it("aceita o segredo certo", () => {
    expect(authorizeCronRequest(pedido({ authorization: "Bearer segredo-de-teste" }))).toBe(true);
  });

  it("recusa sem segredo ou com o segredo errado", () => {
    expect(authorizeCronRequest(pedido())).toBe(false);
    expect(authorizeCronRequest(pedido({ authorization: "Bearer outro" }))).toBe(false);
  });

  it("recusa o cabeçalho x-vercel-cron, que qualquer pessoa pode enviar", () => {
    expect(authorizeCronRequest(pedido({ "x-vercel-cron": "1" }))).toBe(false);
  });

  it("recusa tudo quando CRON_SECRET não está definido", () => {
    vi.stubEnv("CRON_SECRET", "");
    expect(authorizeCronRequest(pedido({ authorization: "Bearer " }))).toBe(false);
    expect(authorizeCronRequest(pedido({ authorization: "Bearer undefined" }))).toBe(false);
  });
});
