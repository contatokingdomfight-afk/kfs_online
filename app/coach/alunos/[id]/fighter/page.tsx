import { redirect } from "next/navigation";
import { getCurrentDbUser } from "@/lib/auth/get-current-user";
import { schoolAccessErrorForStudent } from "@/lib/school-scope";
import { loadFighterAvatar, loadFighterGrade, loadFighterTraits } from "@/lib/fighter/fighter.server";
import { CoachFighterTraits } from "./CoachFighterTraits";

type Props = { params: Promise<{ id: string }> };

export default async function CoachAlunoFighterPage({ params }: Props) {
  const dbUser = await getCurrentDbUser();
  if (!dbUser || (dbUser.role !== "COACH" && dbUser.role !== "ADMIN")) redirect("/dashboard");

  const { id: studentId } = await params;
  const schoolErr = await schoolAccessErrorForStudent(studentId);
  if (schoolErr) return <p className="text-sm text-[var(--text-secondary)]">{schoolErr}</p>;

  // Sem `create`: o avatar nasce quando o aluno abre o Fighter; até lá mostra o aspeto inicial.
  const [avatar, traits, grade] = await Promise.all([
    loadFighterAvatar(studentId),
    loadFighterTraits(studentId),
    loadFighterGrade(studentId),
  ]);

  return (
    <div style={{ maxWidth: "min(720px, 100%)" }}>
      <CoachFighterTraits
        studentId={studentId}
        avatar={avatar}
        initialCodes={traits.map((t) => t.code)}
        bandColors={grade.colors}
      />
    </div>
  );
}
