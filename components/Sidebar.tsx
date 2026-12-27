import { IntentLink } from "@/components/IntentLink";
import type { ReactNode } from "react";
import { ThemeLocaleSwitcher } from "@/components/ThemeLocaleSwitcher";
import { LogoutButton } from "@/components/LogoutButton";
import { SidebarPwaInstall } from "@/components/SidebarPwaInstall";
import type { Theme } from "@/lib/theme-locale";
import type { Locale } from "@/lib/theme-locale";

export type SidebarLink = {
  label: string;
  href: string;
  prefetch?: boolean;
  children?: SidebarLink[];
  /** Sem `children`: considerar activo se `activeHref` for igual a algum destes prefixos (exact ou sub-rota). */
  groupActiveHrefs?: string[];
  /** Ícone opcional (já resolvido como elemento — ver nota em lib/admin-nav-areas.tsx) mostrado antes do label. */
  icon?: ReactNode;
  /**
   * Nome da secção a que este link pertence (ex.: "Pessoas", "Académico"). Links consecutivos
   * com a mesma secção partilham um cabeçalho; links sem `section` não mostram cabeçalho algum.
   */
  section?: string;
  /** Com `children`: só mostra os filhos quando o item está activo (navegação do aluno por áreas). */
  collapseChildren?: boolean;
  /** O próprio item só conta como activo no href exacto (ex.: «Hoje» = /admin, que é prefixo de tudo). */
  exactMatch?: boolean;
};

function hrefPath(href: string): string {
  return href.split("?")[0];
}

function matchesPrefix(activeHref: string, base: string): boolean {
  return activeHref === base || activeHref.startsWith(`${base}/`);
}

/** Destinos que contam para um filho: os `groupActiveHrefs` ou o próprio href (sem query). */
function childTargets(child: SidebarLink): string[] {
  return child.groupActiveHrefs?.length ? child.groupActiveHrefs : [hrefPath(child.href)];
}

/** Índice do filho com o prefixo mais longo a corresponder (evita marcar `/performance` em `/performance/historico`). */
function bestChildIndex(children: SidebarLink[], activeHref: string): number {
  let best = -1;
  let bestLen = -1;
  children.forEach((c, i) => {
    for (const target of childTargets(c)) {
      if (target === "/dashboard") continue;
      if (matchesPrefix(activeHref, target) && target.length > bestLen) {
        best = i;
        bestLen = target.length;
      }
    }
  });
  return best;
}

export function Sidebar({
  title,
  lead,
  links,
  activeHref,
  initialTheme,
  initialLocale,
  logoutLabel,
}: {
  title: string;
  /** Bloco opcional por baixo do título (ex.: nome e plano do aluno). */
  lead?: ReactNode;
  links: SidebarLink[];
  activeHref?: string;
  initialTheme: Theme;
  initialLocale: Locale;
  logoutLabel?: string;
}) {
  const linkStyle = (isActive: boolean) => ({
    display: "flex" as const,
    alignItems: "center" as const,
    minHeight: "clamp(44px, 11vw, 48px)",
    padding: "12px 20px",
    fontSize: "clamp(14px, 3.5vw, 16px)",
    color: isActive ? "var(--primary-text)" : "var(--text-primary)",
    textDecoration: "none" as const,
    fontWeight: isActive ? 600 : 500,
    backgroundColor: isActive ? "var(--bg)" : "transparent",
    borderLeft: isActive ? "4px solid var(--primary)" : "4px solid transparent",
    boxSizing: "border-box" as const,
    borderRadius: "0 var(--radius-md) var(--radius-md) 0",
  });

  return (
    <aside
      className="app-sidebar"
      style={{
        height: "100%",
        padding: "20px 0 16px",
        display: "flex",
        flexDirection: "column",
        gap: 0,
        minHeight: 0,
        overflow: "hidden",
      }}
    >
      <div
        style={{
          padding: "0 20px 16px",
          borderBottom: "1px solid var(--border)",
          marginBottom: 12,
        }}
      >
        <span
          style={{
            fontSize: "clamp(11px, 2.8vw, 12px)",
            fontWeight: 700,
            color: "var(--text-secondary)",
            textTransform: "uppercase",
            letterSpacing: "0.08em",
          }}
        >
          {title}
        </span>
        {lead ? <div style={{ marginTop: 12 }}>{lead}</div> : null}
      </div>
      <nav
        className="app-sidebar-nav"
        style={{
          display: "flex",
          flexDirection: "column",
          gap: 2,
          flex: 1,
          minHeight: 0,
          overflow: "auto",
          padding: "0 12px 0 0",
        }}
      >
        {links.map((item, idx) => {
          const hasChildren = item.children && item.children.length > 0;
          const previousSection = idx > 0 ? links[idx - 1].section : undefined;
          const showSectionHeader = !!item.section && item.section !== previousSection;
          // Sem filhos: URL exacta, ou `groupActiveHrefs` se definido. Com filhos: item, prefixo do item, ou qualquer filho.
          const navHighlighted = (() => {
            if (!activeHref) return false;
            if (hasChildren) {
              if (item.collapseChildren) {
                const selfMatch = item.exactMatch ? activeHref === hrefPath(item.href) : matchesPrefix(activeHref, hrefPath(item.href));
                return selfMatch || bestChildIndex(item.children!, activeHref) >= 0;
              }
              return (
                activeHref === item.href ||
                activeHref.startsWith(`${item.href}/`) ||
                item.children!.some((c) => activeHref === c.href || activeHref.startsWith(`${c.href}/`))
              );
            }
            const group = item.groupActiveHrefs;
            if (group?.length) {
              return group.some((h) => activeHref === h || activeHref.startsWith(`${h}/`));
            }
            return activeHref === item.href;
          })();
          return (
            <div key={item.href}>
              {showSectionHeader && (
                <div
                  style={{
                    padding: idx === 0 ? "0 20px 6px" : "16px 20px 6px",
                    fontSize: "clamp(10px, 2.6vw, 11px)",
                    fontWeight: 700,
                    color: "var(--text-secondary)",
                    textTransform: "uppercase",
                    letterSpacing: "0.06em",
                  }}
                >
                  {item.section}
                </div>
              )}
              <IntentLink
                href={item.href}
                prefetch={item.prefetch}
                className="app-sidebar-nav-link"
                style={linkStyle(navHighlighted)}
              >
                {item.icon && (
                  <span aria-hidden="true" style={{ marginRight: 10, flexShrink: 0, display: "inline-flex" }}>
                    {item.icon}
                  </span>
                )}
                {item.label}
              </IntentLink>
              {hasChildren && (!item.collapseChildren || navHighlighted) && (
                <div style={{ paddingLeft: 20 }}>
                  {item.children!.map((child, childIdx) => {
                    const isChildActive = item.collapseChildren
                      ? !!activeHref && bestChildIndex(item.children!, activeHref) === childIdx
                      : !!activeHref && (activeHref === child.href || activeHref.startsWith(`${child.href}/`));
                    return (
                      <IntentLink
                        key={`${child.href}-${childIdx}`}
                        href={child.href}
                        prefetch={child.prefetch}
                        className="app-sidebar-nav-link"
                        style={{
                          ...linkStyle(isChildActive),
                          minHeight: 44,
                          fontSize: "clamp(13px, 3.2vw, 15px)",
                          paddingLeft: 16,
                        }}
                      >
                        {child.label}
                      </IntentLink>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </nav>
      <div
        className="app-sidebar-footer"
        style={{
          marginTop: "auto",
          flexShrink: 0,
          paddingTop: 8,
          borderTop: "1px solid var(--border)",
          display: "flex",
          flexDirection: "column",
          gap: 4,
          backgroundColor: "var(--bg-secondary)",
        }}
      >
        <SidebarPwaInstall locale={initialLocale} quiet />
        {logoutLabel && <LogoutButton label={logoutLabel} variant="sidebar" />}
        <ThemeLocaleSwitcher initialTheme={initialTheme} initialLocale={initialLocale} variant="inline" />
      </div>
    </aside>
  );
}
