import { readdirSync, statSync } from "node:fs";
import { join } from "node:path";

/**
 * Lista as páginas reais da app (pastas com page.tsx) dentro de uma área, ex.: "dashboard".
 * Assim, uma página nova passa a ser testada pelo bot sem mexer nos testes.
 * Ignora páginas com parâmetros ([id]) e as de impressão.
 */
export function listRoutes(area: string, exclude: RegExp[] = []): string[] {
  const root = join(process.cwd(), "app");
  const out: string[] = [];
  const walk = (dir: string, segments: string[]) => {
    const entries = readdirSync(dir);
    if (entries.includes("page.tsx")) {
      out.push("/" + segments.filter((s) => !/^\(.*\)$/.test(s)).join("/"));
    }
    for (const name of entries) {
      const full = join(dir, name);
      if (!statSync(full).isDirectory()) continue;
      if (name.startsWith("[") || name.startsWith("_") || name.startsWith("@")) continue;
      walk(full, [...segments, name]);
    }
  };
  walk(join(root, area), [area]);
  return out.filter((p) => !/\/imprimir(\/|$)/.test(p) && !exclude.some((re) => re.test(p))).sort();
}
