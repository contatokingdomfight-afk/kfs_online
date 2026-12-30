import type { FighterLook } from "@/lib/fighter/pixel-fighter";
import type { RetroArena, RetroPerformance, RetroPhysical, RetroSlot, RetroTraining } from "./compute";

/** Colega de treino: a foto de perfil ou, sem ela, o boneco do jogo. */
export type RetroRival = { name: string; shared: number; photo: string | null; look: FighterLook };

export type RetroStudent = {
  year: number;
  firstName: string;
  training: RetroTraining & { modalityName: string };
  /** Até dois colegas com quem mais treinou. */
  rivals: RetroRival[];
  /** KIDS: o cartão fala de parceiros de treino, não de rivais. */
  kids: boolean;
  performance: RetroPerformance | null;
  physical: RetroPhysical | null;
  /** Só quando o aluno já criou o avatar. */
  look: FighterLook | null;
  grade: { name: string; colors: string[]; modalityName: string; date: string } | null;
  badges: number;
  /** Melhor lugar no ranking, só até ao 10.º. */
  bestRank: number | null;
  arena: (Omit<RetroArena, "rivalId"> & { rivalName: string | null }) | null;
  /** Menores não têm o botão de partilhar. */
  canShare: boolean;
};

export type RetroSchool = {
  year: number;
  attendances: number;
  students: number;
  hours: number;
  lessons: number;
  months: { month: number; count: number }[];
  modalities: { name: string; count: number }[];
  slots: RetroSlot[];
  grades: number;
  evaluations: number;
  badges: number;
  effort: { average: number; count: number } | null;
  withoutEvaluation: number;
  status: { active: number; overdue: number; inactive: number };
  people: { id: string; name: string; classes: number }[];
};
