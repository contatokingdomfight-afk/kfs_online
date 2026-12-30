"use client";

import { ADMIN_CHAT_TOGGLE_EVENT } from "./admin-chat-visibility";
import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { X, MessageCircle } from "lucide-react";
import {
  ADMIN_CHAT_QUICK_IDS,
  ADMIN_CHAT_TREE,
  findNodeById,
  type AdminChatNode,
} from "@/lib/admin-chat/tree";
import {
  matchAgainstNodes,
  matchControlCommand,
  matchGlobal,
  extractAvaliarPerformanceName,
  STRONG_MATCH_SCORE,
} from "@/lib/admin-chat/match";
import { cadastroPresencialFlow, type ChatFlow, type ChatPrompt, type FlowContext } from "@/lib/admin-chat/guided-flows";
import {
  getSchoolsForChat,
  getStudentCardsForChat,
  searchStudentsForChat,
  type ChatStudentCard,
} from "@/lib/admin-chat/actions";
import { getChatInsight } from "@/lib/admin-chat/insights";
import type { ChatAnswer, ChatAnswerTone, ChatInsightKind } from "@/lib/admin-chat/insight-types";

type ChatOption = { label: string; value: string; hint?: string };

type ChatMessage = {
  id: string;
  from: "bot" | "user";
  text: string;
  options?: ChatOption[];
  /** Opções em grelha de 2 colunas, com o `hint` por baixo (áreas do menu inicial). */
  grid?: boolean;
  mono?: boolean;
  students?: ChatStudentCard[];
  answer?: ChatAnswer;
};

type Mode =
  | { kind: "menu"; path: AdminChatNode[] }
  | { kind: "guided"; gen: ChatFlow; awaiting: ChatPrompt }
  | { kind: "student-search"; label: string; onResolved: (studentId: string, name: string) => void }
  | { kind: "matricula-choice" };

const ROOT_OPTIONS: ChatOption[] = ADMIN_CHAT_TREE.map((n) => ({ label: n.label, value: n.id, hint: n.hint }));
const QUICK_OPTIONS: ChatOption[] = ADMIN_CHAT_QUICK_IDS.map((id) => findNodeById(id)).flatMap((n) =>
  n ? [{ label: n.label, value: n.id }] : []
);
const HOME_VALUE = "__home__";
const BACK_VALUE = "__back__";
const STUDENT_PREFIX = "__stu__";

const euro = (n: number) => n.toLocaleString("pt-PT", { style: "currency", currency: "EUR" });

/** Ações rápidas do cartão do aluno (links diretos). */
function studentCardActions(c: ChatStudentCard): { label: string; href: string; primary?: boolean }[] {
  const base = `/admin/alunos/${c.studentId}`;
  return [
    { label: "Abrir ficha", href: base, primary: true },
    { label: "Registar pagamento", href: `/admin/financeiro/novo?studentId=${c.studentId}` },
    ...(c.lateCount > 0 ? [{ label: "Link de pagamento", href: `${base}#em-atraso` }] : []),
    { label: "Mensalidade / pausa", href: `${base}#mensalidade` },
    { label: "Avaliar", href: `${base}?avaliar=1` },
    { label: "Exames (aptos)", href: "/coach/graduacao?tab=aptos" },
  ];
}

function newId(): string {
  return Math.random().toString(36).slice(2);
}

function withNavOptions(options: ChatOption[], canGoBack: boolean): ChatOption[] {
  const extra: ChatOption[] = [];
  if (canGoBack) extra.push({ label: "← Voltar", value: BACK_VALUE });
  extra.push({ label: "🏠 Início", value: HOME_VALUE });
  return [...options, ...extra];
}

function breadcrumb(path: AdminChatNode[]): string {
  return path.map((n) => n.label).join(" > ");
}

export function AdminChatWidget() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [mode, setMode] = useState<Mode>({ kind: "menu", path: [] });
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const listRef = useRef<HTMLDivElement | null>(null);
  const schoolsRef = useRef<{ id: string; name: string }[] | null>(null);

  useEffect(() => {
    if (listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight;
  }, [messages, open]);

  // Telemóvel: o painel cobre o ecrã — fecha quando um atalho muda de página.
  const pathname = usePathname();
  useEffect(() => {
    if (window.matchMedia("(max-width: 640px)").matches) setOpen(false);
  }, [pathname]);

  const pushBot = useCallback((text: string, options?: ChatOption[], mono?: boolean) => {
    setMessages((prev) => [...prev, { id: newId(), from: "bot", text, options, mono }]);
  }, []);

  const pushUser = useCallback((text: string) => {
    setMessages((prev) => [...prev, { id: newId(), from: "user", text }]);
  }, []);

  const resetToRoot = useCallback(() => {
    setMode({ kind: "menu", path: [] });
    setMessages((prev) => [
      ...prev,
      { id: newId(), from: "bot", text: "Voltamos ao início. Escreve o nome de um aluno ou escolhe uma área:", options: ROOT_OPTIONS, grid: true },
    ]);
  }, []);

  const openGreeting = useCallback(() => {
    const todayId = newId();
    setMessages([
      { id: todayId, from: "bot", text: "A carregar o resumo de hoje…" },
      {
        id: newId(),
        from: "bot",
        text: "Escreve o nome de um aluno ou uma pergunta. Também podes escolher uma área:",
        options: ROOT_OPTIONS,
        grid: true,
      },
      { id: newId(), from: "bot", text: "Perguntas frequentes:", options: QUICK_OPTIONS },
    ]);
    void getChatInsight("today").then((res) =>
      setMessages((prev) =>
        prev.flatMap((m) => (m.id !== todayId ? [m] : "error" in res ? [] : [{ id: todayId, from: "bot" as const, text: "", answer: res }]))
      )
    );
    setMode({ kind: "menu", path: [] });
  }, []);

  const handleToggle = useCallback(() => {
    setOpen((v) => {
      const next = !v;
      if (next && messages.length === 0) openGreeting();
      return next;
    });
  }, [messages.length, openGreeting]);

  async function getSchools(): Promise<{ id: string; name: string }[]> {
    if (schoolsRef.current) return schoolsRef.current;
    const schools = await getSchoolsForChat();
    schoolsRef.current = schools;
    return schools;
  }

  const enterNode = useCallback(
    async (node: AdminChatNode, path: AdminChatNode[]) => {
      if (node.children && node.children.length > 0) {
        setMode({ kind: "menu", path });
        pushBot(
          `${breadcrumb(path)} — o que precisas?`,
          withNavOptions(
            node.children.map((c) => ({ label: c.label, value: c.id })),
            path.length > 0
          )
        );
        return;
      }

      const action = node.action;
      if (!action) {
        pushBot("Esse item ainda não tem uma ação ligada.");
        return;
      }

      switch (action.kind) {
        case "insight": {
          setMode({ kind: "menu", path: [] });
          await showInsight(action.insight);
          return;
        }
        case "navigate": {
          pushBot(`Abrindo "${node.label}"...`);
          router.push(action.href);
          resetToRoot();
          return;
        }
        case "navigate-with-student": {
          setMode({
            kind: "student-search",
            label: action.studentPrompt,
            onResolved: (studentId, name) => {
              const href = action.hrefTemplate.replace("{studentId}", studentId);
              pushBot(`Abrindo "${node.label}" para ${name}...`);
              router.push(href);
              resetToRoot();
            },
          });
          pushBot(action.studentPrompt);
          return;
        }
        case "matricula": {
          setMode({ kind: "matricula-choice" });
          pushBot("A matrícula é o valor global de configuração, ou o lançamento do pagamento de um aluno específico?", [
            { label: "Configurar valor global", value: "config" },
            { label: "Lançar matrícula de um aluno", value: "pagamento" },
          ]);
          return;
        }
        case "avaliar-performance": {
          setMode({
            kind: "student-search",
            label: "Qual aluno?",
            onResolved: (studentId, name) => {
              pushBot(`Abrindo a avaliação de performance de ${name}...`);
              router.push(`/admin/alunos/${studentId}?avaliar=1`);
              resetToRoot();
            },
          });
          pushBot("Qual aluno queres avaliar?");
          return;
        }
        case "guided": {
          if (action.flow !== "cadastro-presencial") {
            pushBot("Esse fluxo ainda não está disponível.");
            return;
          }
          setBusy(true);
          const schools = await getSchools();
          setBusy(false);
          const ctx: FlowContext = { schools };
          const gen = cadastroPresencialFlow(ctx);
          const first = await gen.next();
          if (first.done) return;
          setMode({ kind: "guided", gen, awaiting: first.value });
          renderPrompt(first.value);
          return;
        }
      }
    },
    [pushBot, router, resetToRoot]
  );

  function renderPrompt(prompt: ChatPrompt) {
    const text = prompt.error ? `⚠️ ${prompt.error}\n${prompt.question}` : prompt.question;
    if (prompt.type === "choice") {
      pushBot(text, prompt.options);
    } else {
      pushBot(text);
    }
  }

  async function resolveStudentSearch(query: string, onResolved: (id: string, name: string) => void) {
    setBusy(true);
    const result = await searchStudentsForChat(query);
    setBusy(false);
    if ("error" in result) {
      pushBot(`Não consegui pesquisar: ${result.error}`);
      return;
    }
    if (result.results.length === 0) {
      pushBot("Não encontrei nenhum aluno com esse nome. Tenta escrever de outra forma.");
      return;
    }
    if (result.results.length === 1) {
      const only = result.results[0]!;
      onResolved(only.studentId, only.name);
      return;
    }
    pushBot(
      "Encontrei mais do que um. Qual deles?",
      result.results.map((r) => ({ label: `${r.name} (${r.email})`, value: r.studentId }))
    );
  }

  async function showInsight(kind: ChatInsightKind) {
    setBusy(true);
    const res = await getChatInsight(kind);
    setBusy(false);
    if ("error" in res) {
      pushBot(res.error);
      return;
    }
    setMessages((prev) => [
      ...prev,
      {
        id: newId(),
        from: "bot",
        text: "",
        answer: res,
        options: res.actions.length > 0 ? res.actions.map((a) => ({ label: a.label, value: `__nav__${a.href}` })) : undefined,
      },
    ]);
  }

  /** Procura alunos e mostra cartões. Devolve false se não encontrou ninguém. */
  async function showStudentCards(input: { query?: string; studentId?: string }): Promise<boolean> {
    setBusy(true);
    const result = await getStudentCardsForChat(input);
    setBusy(false);
    if ("error" in result) {
      pushBot(`Não consegui pesquisar: ${result.error}`);
      return true;
    }
    if (result.cards.length === 0) return false;
    const others: ChatOption[] = result.others.map((o) => ({ label: o.name, value: `${STUDENT_PREFIX}${o.studentId}` }));
    if (result.moreCount > 0 && input.query) {
      others.push({ label: `+${result.moreCount} · ver todos`, value: `__nav__/admin/alunos?q=${encodeURIComponent(input.query)}` });
    }
    setMessages((prev) => [
      ...prev,
      {
        id: newId(),
        from: "bot",
        text: result.cards.length === 1 ? "" : `Encontrei ${result.cards.length + result.others.length + result.moreCount} alunos:`,
        students: result.cards,
        options: others.length > 0 ? others : undefined,
      },
    ]);
    return true;
  }

  const handleAnswer = useCallback(
    async (raw: string, isDirectValue: boolean, directLabel?: string) => {
      const value = raw.trim();
      if (!value) return;

      // Comandos de controlo, válidos em qualquer contexto.
      if (value === HOME_VALUE || matchControlCommand(value) === "home" || matchControlCommand(value) === "cancel") {
        resetToRoot();
        return;
      }
      if (value === BACK_VALUE || matchControlCommand(value) === "back") {
        if (mode.kind === "menu" && mode.path.length > 0) {
          const parentPath = mode.path.slice(0, -1);
          if (parentPath.length === 0) {
            resetToRoot();
          } else {
            const parent = parentPath[parentPath.length - 1]!;
            await enterNode(parent, parentPath);
          }
        } else {
          resetToRoot();
        }
        return;
      }

      if (mode.kind === "guided") {
        setBusy(true);
        const next = await mode.gen.next(value);
        setBusy(false);
        if (next.done) {
          const result = next.value;
          if (result.kind === "error") {
            pushBot(`Não consegui concluir: ${result.message}`);
          } else if (result.kind === "credentials") {
            const passwordLine = result.initialPassword ? `\nSenha inicial: ${result.initialPassword}` : "";
            pushBot(
              `Aluno criado com sucesso!\nLogin: ${result.loginEmail}${passwordLine}${
                result.synthetic ? "\n(email interno gerado para menor de idade)" : ""
              }\n\nAnota a palavra-passe — não volta a aparecer.`,
              [{ label: "Ir para a ficha do aluno", value: `__nav__/admin/alunos/${result.studentId}` }],
              true
            );
          }
          setMode({ kind: "menu", path: [] });
        } else {
          setMode({ kind: "guided", gen: mode.gen, awaiting: next.value });
          renderPrompt(next.value);
        }
        return;
      }

      if (mode.kind === "student-search") {
        if (isDirectValue) {
          // valor veio de um clique num resultado da lista — já é o studentId.
          mode.onResolved(value, directLabel ?? "aluno");
        } else {
          await resolveStudentSearch(value, mode.onResolved);
        }
        return;
      }

      if (mode.kind === "matricula-choice") {
        if (value === "config") {
          pushBot("Abrindo configurações de matrícula...");
          router.push("/admin/configuracoes");
          resetToRoot();
        } else if (value === "pagamento") {
          setMode({
            kind: "student-search",
            label: "Para qual aluno?",
            onResolved: (studentId, name) => {
              pushBot(`Abrindo primeiro pagamento (com matrícula) para ${name}...`);
              router.push(`/admin/financeiro/primeiro-pagamento?studentId=${studentId}`);
              resetToRoot();
            },
          });
          pushBot("Para qual aluno é a matrícula?");
        } else {
          pushBot("Escolhe uma das opções.");
        }
        return;
      }

      // mode.kind === "menu"
      if (isDirectValue && value.startsWith(STUDENT_PREFIX)) {
        await showStudentCards({ studentId: value.slice(STUDENT_PREFIX.length) });
        return;
      }
      if (isDirectValue) {
        const currentChildren = mode.path.length > 0 ? mode.path[mode.path.length - 1]!.children ?? [] : ADMIN_CHAT_TREE;
        const node = findNodeById(value, currentChildren) ?? findNodeById(value, ADMIN_CHAT_TREE);
        if (node) await enterNode(node, [...mode.path, node]);
        return;
      }

      // Atalho: "avaliar performance do <nome>" já traz o nome embutido.
      const directName = extractAvaliarPerformanceName(value);
      if (directName) {
        const onResolved = (studentId: string, name: string) => {
          pushBot(`Abrindo a avaliação de performance de ${name}...`);
          router.push(`/admin/alunos/${studentId}?avaliar=1`);
          resetToRoot();
        };
        setMode({ kind: "student-search", label: "aluno", onResolved });
        await resolveStudentSearch(directName, onResolved);
        return;
      }

      const currentNode = mode.path.length > 0 ? mode.path[mode.path.length - 1]! : null;
      const contextMatches = currentNode?.children ? matchAgainstNodes(value, currentNode.children) : [];
      const best = contextMatches[0] ?? matchGlobal(value)[0];

      // Comando claro: segue. Senão, primeiro vê se é o nome de um aluno.
      if (best && best.score >= STRONG_MATCH_SCORE) {
        await enterNode(best.node, best.path);
        return;
      }
      if (await showStudentCards({ query: value })) return;
      if (best) {
        await enterNode(best.node, best.path);
        return;
      }

      pushBot(
        "Não encontrei esse pedido nem um aluno com esse nome. Tenta \"criar cupão\", \"em atraso\" ou o nome do aluno.",
        currentNode?.children
          ? withNavOptions(currentNode.children.map((c) => ({ label: c.label, value: c.id })), mode.path.length > 0)
          : ROOT_OPTIONS
      );
    },
    [mode, enterNode, pushBot, resetToRoot, router]
  );

  const onSend = useCallback(() => {
    const text = input.trim();
    if (!text || busy) return;
    setInput("");
    pushUser(text);
    void handleAnswer(text, false);
  }, [input, busy, pushUser, handleAnswer]);

  const onOptionClick = useCallback(
    (opt: ChatOption) => {
      if (busy) return;
      if (opt.value.startsWith("__nav__")) {
        router.push(opt.value.replace("__nav__", ""));
        return;
      }
      pushUser(opt.label);
      void handleAnswer(opt.value, true, opt.label);
    },
    [busy, pushUser, handleAnswer, router]
  );

  useEffect(() => {
    window.addEventListener(ADMIN_CHAT_TOGGLE_EVENT, handleToggle);
    return () => window.removeEventListener(ADMIN_CHAT_TOGGLE_EVENT, handleToggle);
  }, [handleToggle]);

  return (
    <div className="admin-chat-fab-wrap" data-open={open ? "true" : undefined}>
      {open && (
        <div
          className="admin-chat-panel"
          style={{
            width: "min(360px, calc(100vw - 40px))",
            height: "min(520px, calc(100vh - 120px))",
            marginBottom: 12,
            display: "flex",
            flexDirection: "column",
            background: "var(--bg-secondary)",
            border: "1px solid var(--border)",
            borderRadius: 16,
            boxShadow: "0 8px 32px rgba(0,0,0,0.4)",
            overflow: "hidden",
          }}
        >
          <div
            style={{
              padding: "12px 16px",
              borderBottom: "1px solid var(--border)",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              background: "var(--bg)",
            }}
          >
            <span style={{ fontWeight: 700, fontSize: 14 }}>Assistente do Admin</span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Fechar"
              style={{ background: "none", border: "none", color: "var(--text-secondary)", fontSize: 18, cursor: "pointer" }}
            >
              <X size={18} aria-hidden />
            </button>
          </div>


          <div ref={listRef} style={{ flex: 1, overflowY: "auto", padding: 12, display: "flex", flexDirection: "column", gap: 10 }}>
            {messages.map((m) => (
              <div key={m.id} style={{ display: "flex", flexDirection: "column", alignItems: m.from === "user" ? "flex-end" : "flex-start" }}>
                {m.text ? (
                <div
                  style={{
                    maxWidth: "88%",
                    padding: "8px 12px",
                    borderRadius: 12,
                    fontSize: 14,
                    lineHeight: 1.5,
                    whiteSpace: "pre-wrap",
                    fontFamily: m.mono ? "monospace" : undefined,
                    background: m.from === "user" ? "var(--primary)" : "var(--bg)",
                    color: m.from === "user" ? "#fff" : "var(--text-primary)",
                    border: m.from === "bot" ? "1px solid var(--border)" : "none",
                  }}
                >
                  {m.text}
                </div>
                ) : null}
                {m.answer ? (
                  <AnswerCard
                    answer={m.answer}
                    onNavigate={(href) => router.push(href)}
                    onStudent={(id) => {
                      if (busy) return;
                      void showStudentCards({ studentId: id });
                    }}
                  />
                ) : null}
                {m.students?.map((c) => (
                  <StudentCard key={c.studentId} card={c} onNavigate={(href) => router.push(href)} />
                ))}
                {m.grid && m.options ? (
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6, marginTop: 6, width: "100%" }}>
                    {m.options.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => onOptionClick(opt)}
                        style={{
                          textAlign: "left",
                          padding: "8px 10px",
                          borderRadius: 10,
                          border: "1px solid var(--border)",
                          background: "var(--bg)",
                          color: "var(--text-primary)",
                          cursor: "pointer",
                          font: "inherit",
                        }}
                      >
                        <span style={{ display: "block", fontWeight: 700, fontSize: 13 }}>{opt.label}</span>
                        {opt.hint ? <span style={{ display: "block", fontSize: 11.5, color: "var(--text-secondary)" }}>{opt.hint}</span> : null}
                      </button>
                    ))}
                  </div>
                ) : m.options && m.options.length > 0 && (
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 6, maxWidth: "88%" }}>
                    {m.options.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => onOptionClick(opt)}
                        className="btn btn-secondary"
                        style={{ fontSize: 13, padding: "6px 10px" }}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))}
            {busy && (
              <div style={{ fontSize: 13, color: "var(--text-secondary)" }}>A processar...</div>
            )}
          </div>

          <div style={{ padding: 10, borderTop: "1px solid var(--border)", display: "flex", gap: 8 }}>
            <input
              type="text"
              className="input"
              placeholder="Nome do aluno ou pedido…"
              value={input}
              disabled={busy}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") onSend();
              }}
              style={{ flex: 1 }}
            />
            <button type="button" onClick={onSend} disabled={busy} className="btn btn-primary" style={{ padding: "8px 14px" }}>
              Enviar
            </button>
          </div>
        </div>
      )}

      <button
        type="button"
        className="admin-chat-fab"
        onClick={handleToggle}
        aria-label={open ? "Fechar assistente" : "Abrir assistente do admin"}
        style={{
          width: 56,
          height: 56,
          borderRadius: "50%",
          border: "none",
          background: "var(--primary)",
          color: "#fff",
          fontSize: 24,
          cursor: "pointer",
          boxShadow: "0 4px 16px rgba(0,0,0,0.35)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          marginLeft: "auto",
        }}
      >
        {open ? <X size={24} aria-hidden /> : <MessageCircle size={24} aria-hidden />}
      </button>
    </div>
  );
}

function StudentCard({ card, onNavigate }: { card: ChatStudentCard; onNavigate: (href: string) => void }) {
  const initials = card.name
    .split(" ")
    .filter(Boolean)
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
  const badge =
    card.lateCount > 0
      ? { text: `${card.lateCount} em atraso · ${euro(card.lateTotal)}`, color: "#fca5a5", bg: "rgba(239,68,68,0.16)" }
      : card.status && card.status !== "ATIVO"
        ? { text: card.status.toLowerCase(), color: "var(--text-secondary)", bg: "var(--bg-secondary)" }
        : { text: "em dia", color: "#86efac", bg: "rgba(22,163,74,0.16)" };
  const sub = [card.modality, card.school].filter(Boolean).join(" · ");
  const plan = [card.planName, card.dueDay ? `dia ${card.dueDay}` : null].filter(Boolean).join(" · ");

  return (
    <div
      style={{
        alignSelf: "stretch",
        marginTop: 6,
        padding: 10,
        borderRadius: 12,
        border: "1px solid var(--border)",
        background: "var(--bg)",
        display: "flex",
        flexDirection: "column",
        gap: 8,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <span
          aria-hidden
          style={{
            width: 34,
            height: 34,
            borderRadius: "50%",
            background: "var(--bg-secondary)",
            display: "grid",
            placeItems: "center",
            fontWeight: 700,
            fontSize: 13,
            flexShrink: 0,
          }}
        >
          {initials || "?"}
        </span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontWeight: 700, fontSize: 14, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{card.name}</div>
          {sub ? <div style={{ fontSize: 12, color: "var(--text-secondary)" }}>{sub}</div> : null}
        </div>
        <span style={{ fontSize: 11, fontWeight: 600, padding: "2px 7px", borderRadius: 999, color: badge.color, background: badge.bg, whiteSpace: "nowrap" }}>
          {badge.text}
        </span>
      </div>
      {plan ? <div style={{ fontSize: 12, color: "var(--text-secondary)" }}>{plan}</div> : null}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
        {studentCardActions(card).map((a) => (
          <button
            key={a.label}
            type="button"
            onClick={() => onNavigate(a.href)}
            className={a.primary ? "btn btn-primary" : "btn btn-secondary"}
            style={{ fontSize: 12.5, padding: "6px 8px" }}
          >
            {a.label}
          </button>
        ))}
      </div>
    </div>
  );
}

const TONE_COLOR: Record<ChatAnswerTone, string> = { red: "#fca5a5", amber: "#fcd34d", blue: "#93c5fd", green: "#86efac" };
const TONE_DOT: Record<ChatAnswerTone, string> = { red: "#ef4444", amber: "#f59e0b", blue: "#3b82f6", green: "#16a34a" };

function AnswerCard({
  answer,
  onNavigate,
  onStudent,
}: {
  answer: ChatAnswer;
  onNavigate: (href: string) => void;
  onStudent: (studentId: string) => void;
}) {
  return (
    <div
      style={{
        alignSelf: "stretch",
        padding: "10px 11px",
        borderRadius: 12,
        border: "1px solid var(--border)",
        background: "var(--bg)",
        display: "flex",
        flexDirection: "column",
        gap: 8,
      }}
    >
      <div style={{ fontSize: 12, fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.04em", color: "var(--text-secondary)" }}>
        {answer.title}
      </div>
      {answer.big ? (
        <div style={{ fontSize: 21, fontWeight: 800, lineHeight: 1.15 }}>
          {answer.big.value}
          {answer.big.sub ? <span style={{ fontSize: 13, fontWeight: 500, color: "var(--text-secondary)" }}> · {answer.big.sub}</span> : null}
        </div>
      ) : null}
      {answer.progress != null ? (
        <div style={{ height: 8, borderRadius: 99, background: "var(--bg-secondary)", overflow: "hidden" }}>
          <span style={{ display: "block", height: "100%", width: `${Math.round(answer.progress * 100)}%`, background: "#16a34a" }} />
        </div>
      ) : null}
      {answer.lines.length > 0 ? (
        <div style={{ display: "flex", flexDirection: "column" }}>
          {answer.lines.map((l, i) => {
            const clickable = Boolean(l.href || l.studentId);
            const content = (
              <>
                {l.tone && !l.label.startsWith("·") ? (
                  <span aria-hidden style={{ width: 8, height: 8, borderRadius: "50%", flexShrink: 0, background: TONE_DOT[l.tone] }} />
                ) : null}
                <span style={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{l.label}</span>
                {l.value ? <strong style={{ color: l.tone ? TONE_COLOR[l.tone] : "var(--text-primary)", whiteSpace: "nowrap" }}>{l.value}</strong> : null}
                {l.note ? <span style={{ fontSize: 11.5, color: "var(--text-secondary)", whiteSpace: "nowrap" }}>{l.note}</span> : null}
                {clickable ? <span aria-hidden style={{ color: "var(--text-secondary)" }}>›</span> : null}
              </>
            );
            const style: React.CSSProperties = {
              display: "flex",
              alignItems: "center",
              gap: 8,
              padding: "6px 0",
              border: "none",
              borderTop: i > 0 ? "1px dashed var(--border)" : "none",
              fontSize: 13,
              width: "100%",
              textAlign: "left",
              background: "none",
              color: "var(--text-primary)",
              font: "inherit",
            };
            return clickable ? (
              <button
                key={i}
                type="button"
                style={{ ...style, cursor: "pointer" }}
                onClick={() => (l.studentId ? onStudent(l.studentId) : l.href ? onNavigate(l.href) : undefined)}
              >
                {content}
              </button>
            ) : (
              <div key={i} style={style}>
                {content}
              </div>
            );
          })}
        </div>
      ) : null}
      {answer.foot ? <div style={{ fontSize: 11.5, color: "var(--text-secondary)" }}>{answer.foot}</div> : null}
    </div>
  );
}
