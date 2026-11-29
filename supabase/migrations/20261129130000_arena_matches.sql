-- Arena do Fighter: combates contra a CPU (escada de sparrings) e Desafios contra o Fighter de colegas.
-- Os combates correm no telemóvel do aluno; o servidor só grava o resultado, com limites:
--  * a Arena dá «Pontos de Arena» (ranking próprio), NUNCA XP oficial, graus ou atributos;
--  * pontos só nos primeiros combates do dia (o resto fica registado com 0 pontos);
--  * o nível da CPU tem de estar desbloqueado e o adversário do Desafio tem de ser da mesma escola.
-- Leituras e escritas só pelo servidor (service role): RLS ligado e sem políticas.

create table if not exists "ArenaMatch" (
  "id" text primary key default (gen_random_uuid())::text,
  "studentId" text not null references "Student"("id") on delete cascade on update cascade,
  "schoolId" text references "School"("id") on delete set null on update cascade,
  "mode" text not null check ("mode" in ('CPU', 'DESAFIO')),
  "cpuTier" integer check ("cpuTier" is null or "cpuTier" between 1 and 20),
  "opponentStudentId" text references "Student"("id") on delete set null on update cascade,
  "won" boolean not null,
  "roundsWon" integer not null check ("roundsWon" between 0 and 3),
  "roundsLost" integer not null check ("roundsLost" between 0 and 3),
  "durationSec" integer not null check ("durationSec" >= 0),
  "stats" jsonb not null default '{}'::jsonb check (jsonb_typeof("stats") = 'object'),
  "points" integer not null default 0 check ("points" >= 0),
  "createdAt" timestamptz not null default now(),
  check (("mode" = 'CPU' and "cpuTier" is not null) or ("mode" = 'DESAFIO' and "opponentStudentId" is not null))
);

create index if not exists "ArenaMatch_student_idx" on "ArenaMatch" ("studentId", "createdAt" desc);
create index if not exists "ArenaMatch_opponent_idx" on "ArenaMatch" ("opponentStudentId", "createdAt" desc) where "opponentStudentId" is not null;
create index if not exists "ArenaMatch_school_idx" on "ArenaMatch" ("schoolId", "createdAt" desc);

alter table "ArenaMatch" enable row level security;

comment on table "ArenaMatch" is 'Combates da Arena do Fighter (CPU e Desafios). Dá só Pontos de Arena; não mexe no XP oficial.';
