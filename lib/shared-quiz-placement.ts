export type PlacementQuiz = {
  id: string;
  title: string;
  position: number;
  isPublished: boolean;
  isFree?: boolean;
  isGlobalShared?: boolean;
  sharedUnitPosition?: number | null;
  sharedAfterPosition?: number | null;
};

export type PlacementUnit = {
  id: string;
  position: number;
  title: string;
  isPublished: boolean;
  contentItems: { id: string; position: number; title: string; type: string; isPublished: boolean }[];
};

export type PlacementTeacher = { id: string; name: string; units: PlacementUnit[] };
export type QuizPlacement = { unitPosition: number; afterPosition: number; beforeQuizId: string | null };
export type PlacementRow = { id: string; title: string; type: string; isPublished: boolean; afterPosition: number; kind: "content" | "quiz"; quizId?: string };

const orderedQuizzes = (quizzes: PlacementQuiz[]) => [...quizzes].sort((a, b) => a.position - b.position || a.id.localeCompare(b.id));

export function initialQuizPlacement(quiz: PlacementQuiz, quizzes: PlacementQuiz[]): QuizPlacement | null {
  if (!quiz.isGlobalShared || quiz.sharedUnitPosition == null || quiz.sharedAfterPosition == null) return null;
  const peers = orderedQuizzes(quizzes).filter((other) => other.isGlobalShared && other.sharedUnitPosition === quiz.sharedUnitPosition && other.sharedAfterPosition === quiz.sharedAfterPosition);
  return { unitPosition: quiz.sharedUnitPosition, afterPosition: quiz.sharedAfterPosition, beforeQuizId: peers[peers.findIndex((other) => other.id === quiz.id) + 1]?.id ?? null };
}

/** Preview the student timeline, retaining drafts and positions missing from other teachers. */
export function placementRows(unit: PlacementUnit, quizzes: PlacementQuiz[], selectedQuiz: PlacementQuiz, placement: QuizPlacement | null): PlacementRow[] {
  const rows: PlacementRow[] = [
    ...unit.contentItems.map((item): PlacementRow => ({ ...item, id: `content:${item.id}`, kind: "content", afterPosition: item.position })),
    ...orderedQuizzes(quizzes).filter((quiz) => quiz.id !== selectedQuiz.id && quiz.isGlobalShared && quiz.sharedUnitPosition === unit.position)
      .map((quiz): PlacementRow => ({ id: `quiz:${quiz.id}`, quizId: quiz.id, title: quiz.title, type: "ASSIGNMENT", isPublished: quiz.isPublished, afterPosition: quiz.sharedAfterPosition ?? 0, kind: "quiz" })),
  ];
  rows.sort((a, b) => a.afterPosition - b.afterPosition || Number(a.kind === "quiz") - Number(b.kind === "quiz"));
  if (placement?.unitPosition === unit.position) {
    const beforeIndex = rows.findIndex((row) => row.quizId === placement.beforeQuizId && row.afterPosition === placement.afterPosition);
    const nextPositionIndex = rows.findIndex((row) => row.afterPosition > placement.afterPosition);
    const insertAt = beforeIndex >= 0 ? beforeIndex : nextPositionIndex >= 0 ? nextPositionIndex : rows.length;
    rows.splice(insertAt, 0, { id: `quiz:${selectedQuiz.id}`, quizId: selectedQuiz.id, title: selectedQuiz.title, type: "ASSIGNMENT", isPublished: selectedQuiz.isPublished, afterPosition: placement.afterPosition, kind: "quiz" });
  }
  return rows;
}

export function placementAtDrop(unit: PlacementUnit, rows: PlacementRow[], selectedQuizId: string, index: number): QuizPlacement {
  const remaining = rows.filter((row) => row.quizId !== selectedQuizId);
  const precedingContent = remaining.slice(0, index).reverse().find((row) => row.kind === "content");
  const afterPosition = precedingContent?.afterPosition ?? 0;
  const next = remaining[index];
  return { unitPosition: unit.position, afterPosition, beforeQuizId: next?.kind === "quiz" && next.afterPosition === afterPosition ? next.quizId! : null };
}

export function missingPlacementTeachers(teachers: PlacementTeacher[], placement: QuizPlacement): string[] {
  return teachers.filter((teacher) => {
    const units = teacher.units.filter((unit) => unit.position === placement.unitPosition);
    return units.length !== 1 || (placement.afterPosition > 0 && !units[0].contentItems.some((item) => item.position === placement.afterPosition));
  }).map((teacher) => teacher.name);
}
