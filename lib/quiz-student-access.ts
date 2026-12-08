import type { PrismaClient } from "@prisma/client";
import { db } from "@/lib/db";
import { isCourseReleasedForStudyType, type AvailabilityFields } from "@/lib/course-availability";
import { hasActiveSubscriptionForCourse } from "@/lib/subscriptions";

export type QuizAccessContext = {
  isFree: boolean;
  course: AvailabilityFields & { id: string; price: number | null; grade: string | null };
};

/** Entitlement roster; lesson prerequisites and publication are enforced when taking the quiz. */
export async function getStudentsWithQuizAccess(quiz: QuizAccessContext, studentId?: string) {
  const now = new Date();
  const freeAccess = quiz.isFree || quiz.course.price === null || quiz.course.price === 0;
  const students = await (db as PrismaClient).user.findMany({
    where: {
      role: "USER",
      ...(studentId ? { id: studentId } : {}),
      ...(!freeAccess ? { OR: [
        { purchases: { some: { courseId: quiz.course.id, status: "ACTIVE" } } },
        { subscriptions: { some: { status: "ACTIVE", endsAt: { gt: now } } } },
      ] } : {}),
    },
    select: {
      id: true, fullName: true, phoneNumber: true, studyType: true,
      purchases: { where: { courseId: quiz.course.id, status: "ACTIVE" }, select: { id: true } },
      subscriptions: { where: { status: "ACTIVE", endsAt: { gt: now } }, select: { status: true, endsAt: true, grade: true } },
    },
    orderBy: { fullName: "asc" },
  });
  return students.filter((student) => {
    // Free quizzes bypass course purchases and course release, matching the quiz info endpoint.
    if (quiz.isFree) return true;
    const entitled = freeAccess || student.purchases.length > 0 || hasActiveSubscriptionForCourse(student.subscriptions, quiz.course, now);
    return entitled && isCourseReleasedForStudyType(quiz.course, student.studyType, now);
  }).map(({ id, fullName, phoneNumber }) => ({ id, fullName, phoneNumber }));
}
