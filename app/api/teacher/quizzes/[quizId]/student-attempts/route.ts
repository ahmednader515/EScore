import { db } from "@/lib/db";
import { auth } from "@/lib/auth";
import { NextResponse } from "next/server";
import type { PrismaClient } from "@prisma/client";
import { getStudentsWithQuizAccess } from "@/lib/quiz-student-access";

const database = db as PrismaClient;

const isStaff = (role?: string | null) => role === "ADMIN" || role === "TEACHER";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ quizId: string }> }
) {
  try {
    const { userId, user } = await auth();
    const { quizId } = await params;

    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    if (!isStaff(user?.role)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const quiz = await database.quiz.findUnique({
      where: { id: quizId },
      select: {
        id: true, maxAttempts: true, isFree: true,
        course: { select: { id: true, price: true, grade: true, centerAvailableAt: true, onlineAvailableAt: true } },
      },
    });

    if (!quiz) {
      return NextResponse.json({ error: "Quiz not found" }, { status: 404 });
    }

    const students = await getStudentsWithQuizAccess(quiz);
    const studentIds = students.map((student) => student.id);
    const [overrides, attemptCounts] = await Promise.all([
      database.studentQuizAttemptLimit.findMany({
        where: { quizId, studentId: { in: studentIds } },
        select: { studentId: true, maxAttempts: true },
      }),
      database.quizResult.groupBy({
        by: ["studentId"],
        where: { quizId, studentId: { in: studentIds } },
        _count: { id: true },
      }),
    ]);

    const overrideMap = new Map(
      overrides.map((o) => [o.studentId, o.maxAttempts])
    );

    const attemptsUsedMap = new Map(
      attemptCounts.map((a) => [a.studentId, a._count.id])
    );

    const response = students.map((student) => {
      const customMaxAttempts = overrideMap.get(student.id) ?? null;
      const attemptsUsed = attemptsUsedMap.get(student.id) ?? 0;
      const effectiveMaxAttempts =
        customMaxAttempts !== null ? customMaxAttempts : quiz.maxAttempts;

      return {
        studentId: student.id,
        fullName: student.fullName,
        phoneNumber: student.phoneNumber,
        attemptsUsed,
        quizDefaultMaxAttempts: quiz.maxAttempts,
        customMaxAttempts,
        effectiveMaxAttempts,
      };
    });

    return NextResponse.json({
      quizDefaultMaxAttempts: quiz.maxAttempts,
      students: response,
    });
  } catch (error) {
    console.error("[STUDENT_ATTEMPTS_GET]", error);
    return NextResponse.json({ error: "Internal Error" }, { status: 500 });
  }
}
