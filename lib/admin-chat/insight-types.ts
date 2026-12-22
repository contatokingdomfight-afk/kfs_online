/** Tipos das respostas com números do assistente (Nível 2). Ficheiro à parte: "use server" só exporta funções. */

export type ChatInsightKind = "today" | "late" | "revenue" | "aptos" | "exams" | "autopay";

export type ChatAnswerTone = "red" | "amber" | "blue" | "green";

export type ChatAnswerLine = {
  label: string;
  value?: string;
  /** Texto pequeno à direita do valor (ex.: «desde out.»). */
  note?: string;
  tone?: ChatAnswerTone;
  /** Clicar abre a página. */
  href?: string;
  /** Clicar mostra o cartão do aluno no chat. */
  studentId?: string;
};

export type ChatAnswer = {
  title: string;
  big?: { value: string; sub?: string };
  /** 0–1, barra de progresso por baixo do número grande. */
  progress?: number;
  lines: ChatAnswerLine[];
  foot?: string;
  actions: { label: string; href: string }[];
};
