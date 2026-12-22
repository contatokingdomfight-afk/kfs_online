-- Registo físico: o professor (ou o admin) lança o que cada aluno fez num exercício (ex.: agachamentos
-- em 2 minutos). O servidor converte o valor numa nota de 1 a 10 com tabelas de referência por idade e
-- sexo; a média das notas dos últimos 30 dias pesa 25% no Físico da avaliação de performance (e no
-- Fighter, que usa o mesmo valor). Um registo por aluno, exercício e dia (gravar de novo substitui).
-- A escola pode criar exercícios seus (ex.: chutes no saco em 1 min): nome, unidade e os valores de um
-- adulto que valem nota 5 e nota 10; os outros escalões e o sexo ajustam por fatores fixos.
-- Leituras e escritas só pelo servidor (service role): RLS ligado e sem políticas.

create table if not exists "PhysicalExercise" (
  "id" text primary key default (gen_random_uuid())::text,
  "schoolId" text references "School"("id") on delete cascade on update cascade,
  "name" text not null check (length(trim("name")) between 2 and 60),
  "unit" text not null check ("unit" in ('repetições', 'segundos', 'saltos', 'metros')),
  -- Para unidades de tempo/distância em que menos é melhor (ex.: sprint em segundos).
  "lowerIsBetter" boolean not null default false,
  "ref5" numeric(7,1) not null check ("ref5" > 0),
  "ref10" numeric(7,1) not null check ("ref10" > 0 and "ref10" <> "ref5"),
  "active" boolean not null default true,
  "createdByUserId" text,
  "createdAt" timestamptz not null default now()
);
create index if not exists "PhysicalExercise_school_idx" on "PhysicalExercise" ("schoolId");
alter table "PhysicalExercise" enable row level security;

create table if not exists "PhysicalTrainingLog" (
  "id" text primary key default (gen_random_uuid())::text,
  "studentId" text not null references "Student"("id") on delete cascade on update cascade,
  "schoolId" text references "School"("id") on delete set null on update cascade,
  "exercise" text not null,
  "value" numeric(7,1) not null check ("value" > 0),
  "score" numeric(3,1) not null check ("score" between 1 and 10),
  "performedOn" date not null,
  "lessonId" text references "Lesson"("id") on delete set null on update cascade,
  "createdByUserId" text,
  "createdAt" timestamptz not null default now(),
  unique ("studentId", "exercise", "performedOn")
);
create index if not exists "PhysicalTrainingLog_student_idx" on "PhysicalTrainingLog" ("studentId", "performedOn" desc);

alter table "PhysicalTrainingLog" enable row level security;

comment on table "PhysicalTrainingLog" is 'Registos físicos lançados pelo professor/admin (nota 1–10 por idade e sexo); 25% do Físico, últimos 30 dias.';
