import type { AdminNavArea } from "@/lib/admin-nav-areas";
import { NAV_CARD_GRID, NavItemCard } from "./NavItemCard";

/** Acima disto, o início mostra só as áreas (cada uma abre a sua página de atalhos). */
const MAX_ITEMS = 12;

/** Início das contas com permissões limitadas: atalhos só para o que podem abrir (`areas` já vem filtrado). */
export function LimitedHomeShortcuts({ areas }: { areas: AdminNavArea[] }) {
  const withItems = areas.filter((a) => a.items.length > 0);
  if (withItems.length === 0) {
    return (
      <p className="card" style={{ margin: 0, padding: 16, maxWidth: 560, fontSize: 15, lineHeight: 1.6, color: "var(--text-secondary)" }}>
        A tua conta ainda não tem nenhuma área atribuída. Pede ao Admin Geral para te dar acesso.
      </p>
    );
  }
  const total = withItems.reduce((n, a) => n + a.items.length, 0);
  const groups =
    total <= MAX_ITEMS
      ? withItems.map((a) => ({ id: a.id, title: a.label, items: a.items }))
      : [
          ...withItems.filter((a) => a.id === "hoje").map((a) => ({ id: a.id, title: a.label, items: a.items })),
          {
            id: "areas",
            title: "Áreas",
            items: withItems.filter((a) => a.id !== "hoje").map((a) => ({ href: a.href, label: a.label, icon: a.icon, hint: a.items.slice(0, 3).map((i) => i.label).join(", ") })),
          },
        ];
  return (
    <>
      {groups.map((g) => (
        <section key={g.id} aria-label={g.title}>
          <h2 style={{ margin: "0 0 10px", fontSize: 16, fontWeight: 700 }}>{g.title}</h2>
          <nav aria-label={g.title} style={NAV_CARD_GRID}>
            {g.items.map((it) => (
              <NavItemCard key={it.href} item={it} />
            ))}
          </nav>
        </section>
      ))}
    </>
  );
}
