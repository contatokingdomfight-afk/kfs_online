-- Aulas personal: percentagem de cada professor, professor de cada aluno e parte gravada em cada pacote.
-- Decisões de 2026-12-28 (DOCS/mockup-comissao-personal.html):
--  * a percentagem é por professor e por escola, sobre o valor PAGO sem IVA (÷ 1,23);
--  * o pacote conta só para o professor escolhido e guarda a percentagem do dia em que foi registado;
--  * cada pacote é um Payment EXTRA_SESSION (pode haver vários por mês, ao contrário de TUITION).
--
-- Só cria tabelas novas: não altera nem lê dados existentes.
-- RLS sem políticas: só o servidor lê e escreve (alunos e professores não veem percentagens pela API).

BEGIN;

CREATE TABLE IF NOT EXISTS public."CoachPersonalRate" (
  "coachId" TEXT NOT NULL REFERENCES public."Coach"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "schoolId" TEXT NOT NULL REFERENCES public."School"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "sharePct" NUMERIC(5, 2) NOT NULL CHECK ("sharePct" > 0 AND "sharePct" <= 100),
  "updatedByUserId" TEXT REFERENCES public."User"("id") ON DELETE SET NULL,
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY ("coachId", "schoolId")
);
COMMENT ON TABLE public."CoachPersonalRate" IS 'Percentagem do professor nas aulas personal, por escola. Sem linha = não dá aulas personal.';

CREATE TABLE IF NOT EXISTS public."StudentPersonalCoach" (
  "studentId" TEXT PRIMARY KEY REFERENCES public."Student"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "coachId" TEXT NOT NULL REFERENCES public."Coach"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "StudentPersonalCoach_coachId_idx" ON public."StudentPersonalCoach" ("coachId");
COMMENT ON TABLE public."StudentPersonalCoach" IS 'Professor das aulas personal do aluno (sugerido ao registar um pacote).';

CREATE TABLE IF NOT EXISTS public."PaymentPersonalShare" (
  "paymentId" TEXT PRIMARY KEY REFERENCES public."Payment"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "coachId" TEXT NOT NULL REFERENCES public."Coach"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "sharePct" NUMERIC(5, 2) NOT NULL CHECK ("sharePct" > 0 AND "sharePct" <= 100),
  "createdByUserId" TEXT REFERENCES public."User"("id") ON DELETE SET NULL,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "PaymentPersonalShare_coachId_idx" ON public."PaymentPersonalShare" ("coachId");
COMMENT ON TABLE public."PaymentPersonalShare" IS 'Pagamento de aulas personal: professor que recebe e percentagem fixada no registo.';

ALTER TABLE public."CoachPersonalRate" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."StudentPersonalCoach" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."PaymentPersonalShare" ENABLE ROW LEVEL SECURITY;

COMMIT;
