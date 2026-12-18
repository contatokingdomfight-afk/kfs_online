-- Campanhas da página inicial: faixa por baixo do topo, uma de cada vez, configurada em Admin › Configurações.
-- Datas em dia de Lisboa (início e fim inclusive). Se duas coincidirem, aparece a que termina primeiro.
BEGIN;
CREATE TABLE IF NOT EXISTS public."HomeCampaign" (
  "id" TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  "tag" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "text" TEXT NOT NULL,
  "textShort" TEXT,
  "ctaLabel" TEXT NOT NULL,
  "ctaHref" TEXT NOT NULL,
  "tagEn" TEXT,
  "titleEn" TEXT,
  "textEn" TEXT,
  "textShortEn" TEXT,
  "ctaLabelEn" TEXT,
  "startsOn" DATE NOT NULL,
  "endsOn" DATE NOT NULL,
  "active" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT "HomeCampaign_dates_chk" CHECK ("endsOn" >= "startsOn")
);
CREATE INDEX IF NOT EXISTS "HomeCampaign_dates_idx" ON public."HomeCampaign" ("active", "endsOn");
COMMENT ON TABLE public."HomeCampaign" IS 'Faixas de campanha da página inicial (Admin › Configurações › Campanhas da página inicial).';
-- Só pelo servidor (service role).
ALTER TABLE public."HomeCampaign" ENABLE ROW LEVEL SECURITY;

-- As duas campanhas que estavam no código (dez/2026).
INSERT INTO public."HomeCampaign"
  ("id", "tag", "title", "text", "textShort", "ctaLabel", "ctaHref",
   "tagEn", "titleEn", "textEn", "textShortEn", "ctaLabelEn", "startsOn", "endsOn")
VALUES
  ('seed-natal-2026', 'Natal', 'Natal no Jiu-Jitsu: inscrição grátis',
   'Inscreve-te em Jiu-Jitsu até 31 de dezembro e não pagas inscrição. Compra o teu kimono e a 1.ª mensalidade também é grátis. Vagas limitadas.',
   'Inscrição grátis até 31/12. Com kimono, a 1.ª mensalidade também.',
   'Garantir a minha vaga', '/aula-experimental?modalidade=jiu-jitsu',
   'Christmas', 'Christmas Jiu-Jitsu: free sign-up',
   'Sign up for Jiu-Jitsu by 31 December and pay no sign-up fee. Buy your gi and your first month is free too. Limited spots.',
   'Free sign-up until 31/12. With a gi, your first month too.',
   'Save my spot', '2026-12-18', '2026-12-31'),
  ('seed-janeiro-2027', 'Janeiro', 'Os 10 primeiros ganham luvas de saco',
   'Nunca treinaste? Inscreve-te em Muay Thai em janeiro e os 10 primeiros iniciantes levam um par de luvas de saco novo.',
   'Iniciantes em Muay Thai, inscrições em janeiro.',
   'Quero um dos 10 pares', '/aula-experimental?modalidade=muay-thai',
   'January', 'The first 10 get bag gloves',
   'Never trained? Sign up for Muay Thai in January and the first 10 beginners get a brand-new pair of bag gloves.',
   'Muay Thai beginners, sign-ups in January.',
   'I want one of the 10 pairs', '2027-01-01', '2027-01-31')
ON CONFLICT ("id") DO NOTHING;
COMMIT;
