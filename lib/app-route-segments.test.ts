import { readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { APP_ROUTE_SEGMENTS, isKnownAppRoute } from "./app-route-segments";

/** Pastas de app/ que não são rotas. */
const NOT_ROUTES = new Set(["actions"]);

describe("app-route-segments", () => {
  it("inclui todas as pastas de app/", () => {
    const dirs = readdirSync(join(process.cwd(), "app"), { withFileTypes: true })
      .filter((d) => d.isDirectory() && !/^[_(@]/.test(d.name) && !NOT_ROUTES.has(d.name))
      .map((d) => d.name);
    expect(dirs.filter((d) => !APP_ROUTE_SEGMENTS.has(d))).toEqual([]);
  });

  it("distingue rotas reais de endereços inexistentes", () => {
    expect(isKnownAppRoute("/")).toBe(true);
    expect(isKnownAppRoute("/dashboard/perfil")).toBe(true);
    expect(isKnownAppRoute("/check-in/abc")).toBe(true);
    expect(isKnownAppRoute("/pagina-que-nao-existe")).toBe(false);
  });
});
