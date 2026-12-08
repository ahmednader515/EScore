"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import axios from "axios";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { CheckCircle2, Pencil, PlusCircle, Trash2, TriangleAlert } from "lucide-react";
import { cn } from "@/lib/utils";
import { SharedQuizPlacementEditor } from "./shared-quiz-placement-editor";
import type { PlacementTeacher } from "@/lib/shared-quiz-placement";

type SharedQuiz = {
  id: string;
  title: string;
  position: number;
  isPublished: boolean;
  isFree?: boolean;
  isGlobalShared?: boolean;
  sharedUnitPosition?: number | null;
  sharedAfterPosition?: number | null;
};

interface SharedQuizzesFormProps {
  courseId: string;
  initialQuizzes: SharedQuiz[];
  teachers: PlacementTeacher[];
}

export const SharedQuizzesForm = ({
  courseId,
  initialQuizzes,
  teachers,
}: SharedQuizzesFormProps) => {
  const [quizzes, setQuizzes] = useState(initialQuizzes);
  const [isUpdating, setIsUpdating] = useState(false);
  const [editingQuizId, setEditingQuizId] = useState<string | null>(null);
  const router = useRouter();
  const pathname = usePathname();
  const isAdmin = pathname?.includes("/dashboard/admin");
  const basePath = isAdmin ? "/dashboard/admin" : "/dashboard/teacher";

  useEffect(() => {
    setQuizzes(initialQuizzes);
  }, [initialQuizzes]);

  const onCreate = () => {
    router.push(`${basePath}/quizzes/create?courseId=${courseId}`);
  };

  const onEdit = (quizId: string) => {
    router.push(`${basePath}/quizzes/${quizId}/edit`);
  };

  const onDelete = async (quizId: string) => {
    try {
      setIsUpdating(true);
      await axios.delete(`/api/teacher/quizzes/${quizId}`);
      toast.success("تم حذف الاختبار");
      router.refresh();
    } catch {
      toast.error("حدث خطأ");
    } finally {
      setIsUpdating(false);
    }
  };

  const onTogglePublish = async (quizId: string, isPublished: boolean) => {
    try {
      setIsUpdating(true);
      await axios.patch(`/api/teacher/quizzes/${quizId}/publish`, {
        isPublished: !isPublished,
      });
      toast.success(!isPublished ? "تم نشر الاختبار" : "تم إلغاء النشر");
      router.refresh();
    } catch {
      toast.error("حدث خطأ");
    } finally {
      setIsUpdating(false);
    }
  };

  return (
    <div className="relative mt-6 border bg-card rounded-md p-4">
      {isUpdating && (
        <div className="absolute inset-0 bg-background/50 rounded-md flex items-center justify-center z-10">
          <div className="animate-spin h-6 w-6 border-4 border-primary rounded-full border-t-transparent" />
        </div>
      )}

      <div className="font-medium flex flex-wrap items-center justify-between gap-2 mb-2">
        <div>
          <span>الاختبارات المشتركة</span>
          <p className="text-xs text-muted-foreground font-normal mt-1">
            اسحب الاختبار إلى موضعه بين الدروس والاختبارات داخل الوحدة. يظهر بنفس الأسئلة والنتائج في مسار كل مدرس.
          </p>
        </div>
        <Button variant="ghost" size="sm" onClick={onCreate}>
          <PlusCircle className="h-4 w-4 mr-2" />
          إضافة اختبار مشترك
        </Button>
      </div>

      <div className="space-y-3 mt-4">
        {quizzes.map((quiz) => (
          <div
            key={quiz.id}
            className={cn(
              "flex flex-col gap-2 p-3 rounded-md bg-muted/30 text-sm sm:flex-row sm:flex-wrap sm:items-center",
              quiz.isPublished && "border border-primary/30"
            )}
          >
            <span className="font-medium min-w-0 break-words sm:flex-1">
              <span className="flex flex-wrap items-center gap-2">
                {quiz.title}
                {quiz.isGlobalShared && quiz.sharedUnitPosition != null && quiz.sharedAfterPosition != null ? (
                  <span className="inline-flex items-center gap-1 text-xs text-emerald-700 dark:text-emerald-400">
                    <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                    تم تحديد الموضع
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-xs text-amber-700 dark:text-amber-400">
                    <TriangleAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
                    لم يتم تحديد الموضع
                  </span>
                )}
              </span>
              {quiz.isGlobalShared && (
                <span className="block mt-1 text-xs text-primary">
                  {quiz.sharedAfterPosition === 0
                    ? "بداية الوحدة"
                    : <>بعد المحتوى: <bdi>{teachers[0]?.units
                        .find((unit) => unit.position === quiz.sharedUnitPosition)
                        ?.contentItems.find((item) => item.position === quiz.sharedAfterPosition)
                        ?.title ?? "محتوى غير متاح"}</bdi></>}
                </span>
              )}
            </span>
            <Button size="sm" variant="outline" aria-expanded={editingQuizId === quiz.id} onClick={() => setEditingQuizId(editingQuizId === quiz.id ? null : quiz.id)}>
              {editingQuizId === quiz.id ? "إغلاق قائمة المحتوى" : "ترتيب موضع الاختبار"}
            </Button>
            <div className="flex flex-wrap items-center gap-2">
              {quiz.isFree && (
                <Badge variant="outline" className="shrink-0">
                  مجاني
                </Badge>
              )}
              <Badge
                className={cn(
                  "shrink-0",
                  quiz.isPublished && "bg-primary text-primary-foreground"
                )}
              >
                {quiz.isPublished ? "منشور" : "مسودة"}
              </Badge>
              <Button
                variant="ghost"
                size="sm"
                className="h-8 px-2"
                onClick={() => onTogglePublish(quiz.id, quiz.isPublished)}
              >
                {quiz.isPublished ? "إلغاء النشر" : "نشر"}
              </Button>
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8"
                onClick={() => onEdit(quiz.id)}
                aria-label="تعديل الاختبار"
              >
                <Pencil className="h-4 w-4" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8 text-destructive hover:text-destructive"
                onClick={() => onDelete(quiz.id)}
                aria-label="حذف الاختبار"
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
            {editingQuizId === quiz.id && <div className="w-full basis-full pt-2">
              <SharedQuizPlacementEditor quiz={quiz} quizzes={quizzes} teachers={teachers} onSaved={() => { setEditingQuizId(null); router.refresh(); }} />
            </div>}
          </div>
        ))}

        {quizzes.length === 0 && (
          <p className="text-sm text-muted-foreground text-center py-4">
            لا توجد اختبارات مشتركة بعد.
          </p>
        )}
      </div>
    </div>
  );
};
