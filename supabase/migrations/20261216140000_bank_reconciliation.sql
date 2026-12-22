-- «Acertar com o banco»: cada acerto fica guardado (saldo do banco vs. plataforma), para avisar quando já passou muito tempo.
BEGIN;
CREATE TABLE IF NOT EXISTS public."BankReconciliation" (
  "id" TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  "schoolId" TEXT REFERENCES public."School"("id") ON DELETE CASCADE,
  "bankBalance" NUMERIC(12, 2) NOT NULL,
  "platformBalance" NUMERIC(12, 2) NOT NULL,
  "difference" NUMERIC(12, 2) NOT NULL,
  "createdByUserId" TEXT REFERENCES public."User"("id") ON DELETE SET NULL,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "BankReconciliation_school_idx" ON public."BankReconciliation" ("schoolId", "createdAt" DESC);
COMMENT ON TABLE public."BankReconciliation" IS 'Acertos da conta com o banco (Extrato → Acertar com o banco).';
-- Só pelo servidor (service role).
ALTER TABLE public."BankReconciliation" ENABLE ROW LEVEL SECURITY;
COMMIT;
