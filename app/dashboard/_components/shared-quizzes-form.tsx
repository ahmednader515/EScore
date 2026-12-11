"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import axios from "axios";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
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
  const editingQuiz = quizzes.find((quiz) => quiz.id === editingQuizId);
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
            لكل اختبار، اختر الوحدة ثم اضغط على المكان الذي تريد ظهوره فيه بين الدروس. يطبق المكان على جميع المدرسين.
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
                  {teachers.flatMap((teacher) => teacher.units).find((unit) => unit.position === quiz.sharedUnitPosition)?.title ?? `الوحدة ${quiz.sharedUnitPosition}`} · {" "}
                  {quiz.sharedAfterPosition === 0
                    ? "بداية الوحدة"
                    : <>بعد المحتوى: <bdi>{teachers[0]?.units
                        .find((unit) => unit.position === quiz.sharedUnitPosition)
                        ?.contentItems.find((item) => item.position === quiz.sharedAfterPosition)
                        ?.title ?? "محتوى غير متاح"}</bdi></>}
                </span>
              )}
            </span>
            <Button size="sm" variant="outline" onClick={() => setEditingQuizId(quiz.id)}>
              {quiz.isGlobalShared ? "تغيير المكان" : "تحديد مكان الاختبار"}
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
          </div>
        ))}

        {quizzes.length === 0 && (
          <p className="text-sm text-muted-foreground text-center py-4">
            لا توجد اختبارات مشتركة بعد.
          </p>
        )}
      </div>
      <Dialog open={!!editingQuiz} onOpenChange={(open) => { if (!open) setEditingQuizId(null); }}>
        <DialogContent className="flex h-[85dvh] flex-col overflow-hidden sm:max-w-3xl" dir="rtl">
          <DialogHeader className="shrink-0 pe-6 text-start sm:text-start">
            <DialogTitle>مكان الاختبار</DialogTitle>
            <DialogDescription className="break-words">{editingQuiz?.title}</DialogDescription>
          </DialogHeader>
          {editingQuiz && <SharedQuizPlacementEditor key={editingQuiz.id} quiz={editingQuiz} quizzes={quizzes} teachers={teachers}
            onCancel={() => setEditingQuizId(null)} onSaved={() => { setEditingQuizId(null); router.refresh(); }} />}
        </DialogContent>
      </Dialog>
    </div>
  );
};
