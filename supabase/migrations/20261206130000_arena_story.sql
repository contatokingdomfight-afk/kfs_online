-- Arena: Modo História «O Caminho do Dragão».
--  * ArenaMatch ganha o modo HISTORIA, com o capítulo (0–8) e o passo (1–4, o último é o mestre).
--  * StoryChallengeDone: desafios feitos na escola (individual, em par ou em grupo), confirmados por um
--    professor ou admin (ou automáticos, por presenças ou registo físico). Um por aluno e desafio.
-- Leituras e escritas só pelo servidor (service role): RLS ligado e sem políticas.

alter table "ArenaMatch" add column if not exists "storyChapter" integer;
alter table "ArenaMatch" add column if not exists "storyStep" integer;
do $$ begin
  alter table "ArenaMatch" add constraint "ArenaMatch_story_check" check (("storyChapter" is null or "storyChapter" between 0 and 8) and ("storyStep" is null or "storyStep" between 1 and 4));
exception when duplicate_object then null; end $$;

alter table "ArenaMatch" drop constraint if exists "ArenaMatch_mode_check";
alter table "ArenaMatch" add constraint "ArenaMatch_mode_check" check ("mode" in ('CPU', 'DESAFIO', 'REINO', 'HISTORIA'));
alter table "ArenaMatch" drop constraint if exists "ArenaMatch_check";
alter table "ArenaMatch" add constraint "ArenaMatch_check" check (
  ("mode" = 'CPU' and "cpuTier" is not null)
  or ("mode" = 'DESAFIO' and "opponentStudentId" is not null)
  or ("mode" = 'REINO' and "realm" is not null and "realmFoe" is not null)
  or ("mode" = 'HISTORIA' and "storyChapter" is not null and "storyStep" is not null)
);
create index if not exists "ArenaMatch_story_idx" on "ArenaMatch" ("studentId", "storyChapter") where "mode" = 'HISTORIA';

create table if not exists "StoryChallengeDone" (
  "id" text primary key default (gen_random_uuid())::text,
  "studentId" text not null references "Student"("id") on delete cascade on update cascade,
  "challengeId" text not null,
  "doneOn" date not null,
  -- Em par: o colega (também fica com o desafio cumprido).
  "partnerStudentId" text references "Student"("id") on delete set null on update cascade,
  "lessonId" text references "Lesson"("id") on delete set null on update cascade,
  "confirmedByUserId" text,
  "createdAt" timestamptz not null default now(),
  unique ("studentId", "challengeId")
);
create index if not exists "StoryChallengeDone_challenge_idx" on "StoryChallengeDone" ("challengeId");
alter table "StoryChallengeDone" enable row level security;

comment on table "StoryChallengeDone" is 'Modo História: desafios feitos na escola, confirmados por professor/admin (um por aluno e desafio).';
