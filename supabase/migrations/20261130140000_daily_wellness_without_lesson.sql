-- Bem-estar diário (sono, stress, fadiga): a Home pergunta uma vez por dia, haja aula ou não.
-- Sem aula nesse dia, o registo fica com "lessonId" NULL (no máximo um por aluno e por dia).
-- Com aula, continua ligado à aula para o coach o ver antes do treino.
ALTER TABLE public."PreLessonWellness" ALTER COLUMN "lessonId" DROP NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS "PreLessonWellness_student_day_no_lesson_unique"
  ON public."PreLessonWellness" ("studentId", "occurrenceDate")
  WHERE "lessonId" IS NULL;
