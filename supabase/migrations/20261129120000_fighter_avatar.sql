-- Fighter: avatar pixel do aluno + traços atribuídos pelo coach (DOCS/mockup-fighter.html, 2026-11-29).
--  * "FighterAvatar": aparência escolhida pelo aluno (pele, cabelo) e peças do armário equipadas.
--    "signatureCode" é a Marca do lutador: emblema pixel 5×5 + par de cores, ÚNICO na rede inteira.
--  * "FighterTrait": técnicas de assinatura e morfologia marcadas pelo coach (o avatar herda-as).
-- Catálogos (peles, cabelos, armário, traços) vivem no código: lib/fighter/catalog.ts.
-- Leituras e escritas só pelo servidor (service role): RLS ligado e sem políticas.

create table if not exists "FighterAvatar" (
  "studentId" text primary key references "Student"("id") on delete cascade on update cascade,
  "signatureCode" integer not null unique check ("signatureCode" >= 0),
  "skinTone" text not null,
  "hairStyle" text not null,
  "hairColor" text not null,
  "equipped" jsonb not null default '{}'::jsonb check (jsonb_typeof("equipped") = 'object'),
  "createdAt" timestamptz not null default now(),
  "updatedAt" timestamptz not null default now()
);

alter table "FighterAvatar" enable row level security;

comment on column "FighterAvatar"."signatureCode" is 'Marca única do lutador: bits 0–14 = emblema 5×5 espelhado, bits 15+ = paleta.';
comment on column "FighterAvatar"."equipped" is 'Peças equipadas por slot, ex. {"luvas":"luvas_pretas"}; validadas no servidor contra o catálogo.';

create table if not exists "FighterTrait" (
  "id" text primary key default (gen_random_uuid())::text,
  "studentId" text not null references "Student"("id") on delete cascade on update cascade,
  "kind" text not null check ("kind" in ('TECNICA', 'MORFOLOGIA')),
  "code" text not null,
  "note" text,
  "createdByUserId" text references "User"("id") on delete set null on update cascade,
  "createdAt" timestamptz not null default now(),
  constraint "FighterTrait_student_code_key" unique ("studentId", "code")
);

create index if not exists "FighterTrait_studentId_idx" on "FighterTrait" ("studentId");

alter table "FighterTrait" enable row level security;
