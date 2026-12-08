import { db } from "@/lib/db";
import { auth } from "@/lib/auth";
import { NextResponse } from "next/server";
import { getStudentAttemptsUsed } from "@/lib/quiz-attempts";
import type { PrismaClient } from "@prisma/client";
import { getStudentsWithQuizAccess } from "@/lib/quiz-student-access";

const database = db as PrismaClient;

const isStaff = (role?: string | null) => role === "ADMIN" || role === "TEACHER";

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ quizId: string; studentId: string }> }
) {
  try {
    const { userId, user } = await auth();
    const { quizId, studentId } = await params;

    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    if (!isStaff(user?.role)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const body = await req.json();
    const { maxAttempts, action } = body ?? {};
    const grantExtraAttempt = action === "grant-extra-attempt";

    if ((action !== undefined && !grantExtraAttempt) || (!grantExtraAttempt && (!Number.isSafeInteger(maxAttempts) || maxAttempts < 1 || maxAttempts > 2147483647))) {
      return NextResponse.json(
        { error: "يجب أن يكون عدد المحاولات 1 على الأقل" },
        { status: 400 }
      );
    }

    const quiz = await database.quiz.findUnique({
      where: { id: quizId },
      select: {
        id: true, isFree: true,
        course: { select: { id: true, price: true, grade: true, centerAvailableAt: true, onlineAvailableAt: true } },
      },
    });

    if (!quiz) {
      return NextResponse.json({ error: "Quiz not found" }, { status: 404 });
    }

    const student = await database.user.findUnique({
      where: { id: studentId, role: "USER" },
      select: { id: true },
    });

    if (!student) {
      return NextResponse.json({ error: "Student not found" }, { status: 404 });
    }

    if (grantExtraAttempt) {
      if (!(await getStudentsWithQuizAccess(quiz, studentId)).length) {
        return NextResponse.json({ error: "الطالب ليس لديه صلاحية الوصول إلى هذا الاختبار" }, { status: 403 });
      }
      // Read and write together so simultaneous grants cannot silently add multiple attempts.
      return await database.$transaction(async (tx) => {
        const [currentQuiz, override, attemptsUsed] = await Promise.all([
          tx.quiz.findUnique({ where: { id: quizId }, select: { maxAttempts: true } }),
          tx.studentQuizAttemptLimit.findUnique({ where: { studentId_quizId: { studentId, quizId } } }),
          tx.quizResult.count({ where: { studentId, quizId } }),
        ]);
        if (!currentQuiz) return NextResponse.json({ error: "Quiz not found" }, { status: 404 });
        const effectiveMaxAttempts = override?.maxAttempts ?? currentQuiz.maxAttempts;
        if (attemptsUsed < effectiveMaxAttempts) {
          return NextResponse.json({ error: "لا يزال لدى الطالب محاولات متاحة" }, { status: 409 });
        }
        if (attemptsUsed >= 2147483647) {
          return NextResponse.json({ error: "تم الوصول إلى الحد الأقصى للمحاولات" }, { status: 400 });
        }
        const nextMaxAttempts = attemptsUsed + 1;
        const record = await tx.studentQuizAttemptLimit.upsert({
          where: { studentId_quizId: { studentId, quizId } },
          create: { studentId, quizId, maxAttempts: nextMaxAttempts },
          update: { maxAttempts: nextMaxAttempts },
        });
        return NextResponse.json({ studentId, customMaxAttempts: record.maxAttempts, effectiveMaxAttempts: record.maxAttempts, attemptsUsed });
      }, { isolationLevel: "Serializable" });
    }

    const attemptsUsed = await getStudentAttemptsUsed(studentId, quizId);

    if (maxAttempts < attemptsUsed) {
      return NextResponse.json(
        {
          error: `لا يمكن ضبط المحاولات أقل من المستخدمة (${attemptsUsed})`,
        },
        { status: 400 }
      );
    }

    const record = await database.studentQuizAttemptLimit.upsert({
      where: {
        studentId_quizId: { studentId, quizId },
      },
      create: { studentId, quizId, maxAttempts },
      update: { maxAttempts },
    });

    return NextResponse.json({
      studentId,
      customMaxAttempts: record.maxAttempts,
      effectiveMaxAttempts: record.maxAttempts,
      attemptsUsed,
    });
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2034") {
      return NextResponse.json({ error: "تم تحديث المحاولات بالتزامن. يرجى تحديث القائمة والمحاولة مرة أخرى" }, { status: 409 });
    }
    console.error("[STUDENT_ATTEMPTS_PATCH]", error);
    return NextResponse.json({ error: "Internal Error" }, { status: 500 });
  }
}

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ quizId: string; studentId: string }> }
) {
  try {
    const { userId, user } = await auth();
    const { quizId, studentId } = await params;

    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    if (!isStaff(user?.role)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    await database.studentQuizAttemptLimit.deleteMany({
      where: { studentId, quizId },
    });

    const quiz = await database.quiz.findUnique({
      where: { id: quizId },
      select: { maxAttempts: true },
    });

    const attemptsUsed = await getStudentAttemptsUsed(studentId, quizId);

    return NextResponse.json({
      studentId,
      customMaxAttempts: null,
      effectiveMaxAttempts: quiz?.maxAttempts ?? 1,
      attemptsUsed,
    });
  } catch (error) {
    console.error("[STUDENT_ATTEMPTS_DELETE]", error);
    return NextResponse.json({ error: "Internal Error" }, { status: 500 });
  }
}
