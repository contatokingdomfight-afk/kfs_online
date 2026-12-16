"use client";

import { IntentLink as Link } from "@/components/IntentLink";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Settings } from "lucide-react";
import styles from "./FinanceiroTabs.module.css";

const TABS: { href: string; label: string; exact?: boolean; paths?: string[] }[] = [
  { href: "/admin/financeiro", label: "Receber", exact: true },
  { href: "/admin/financeiro/pagar", label: "Pagar", paths: ["/admin/financeiro/pagar", "/admin/financeiro/despesas", "/admin/financeiro/coaches"] },
  { href: "/admin/financeiro/extrato", label: "Extrato" },
  { href: "/admin/financeiro/relatorio", label: "Relatórios" },
];

/** Ferramentas usadas com menos frequência (menu da roda dentada). */
const TOOLS: { href: string; label: string; hint: string }[] = [
  { href: "/admin/financeiro/mensalidades", label: "Mensalidades do mês", hint: "O que falta este mês e no anterior" },
  { href: "/admin/financeiro/movimentos", label: "Pagamentos e receitas", hint: "Lista detalhada, receitas manuais, depósitos de espécie" },
  { href: "/admin/financeiro/banco", label: "Revolut", hint: "Ligação ao banco e transferências recebidas" },
  { href: "/admin/financeiro/cupoes", label: "Cupões de desconto", hint: "Criar e ver utilizações" },
  { href: "/admin/financeiro/mais", label: "Mais ferramentas", hint: "Gerar mensalidades, antecipado, primeiro pagamento…" },
];

function isActive(pathname: string, tab: { href: string; exact?: boolean; paths?: string[] }) {
  if (tab.exact) return pathname === tab.href;
  return (tab.paths ?? [tab.href]).some((h) => pathname === h || pathname.startsWith(`${h}/`));
}

/** Separadores do financeiro: Receber · Pagar · Extrato · Relatórios + ⚙ ferramentas. */
export function FinanceiroTabs() {
  const pathname = usePathname();
  const month = useSearchParams().get("month");
  // O mês escolhido acompanha a mudança de separador.
  const withMonth = (href: string) => (month ? `${href}?month=${encodeURIComponent(month)}` : href);
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const toolActive = TOOLS.some((t) => isActive(pathname, t));

  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div className={styles.wrapper}>
      <nav className={styles.tabBar} aria-label="Secções do financeiro">
        {TABS.map((tab) => {
          const active = isActive(pathname, tab);
          return (
            <Link key={tab.href} href={withMonth(tab.href)} className={`${styles.tab} ${active ? styles.tabActive : ""}`} aria-current={active ? "page" : undefined}>
              {tab.label}
            </Link>
          );
        })}
      </nav>
      <div className={styles.gearWrap} ref={menuRef}>
        <button
          type="button"
          className={`${styles.gear} ${toolActive ? styles.gearActive : ""}`}
          aria-label="Ferramentas do financeiro"
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
        >
          <Settings size={18} aria-hidden />
        </button>
        {open && (
          <div className={styles.menu} role="menu">
            {TOOLS.map((t) => (
              <Link key={t.href} href={withMonth(t.href)} role="menuitem" className={`${styles.menuItem} ${isActive(pathname, t) ? styles.menuItemActive : ""}`}>
                <span>{t.label}</span>
                <small>{t.hint}</small>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
