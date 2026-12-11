"use client";

import { Fragment, useState } from "react";
import axios from "axios";
import { Check, CheckCircle2, ClipboardList, FileText, Layers, Loader2, MapPin, Plus, TriangleAlert, Video } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { initialQuizPlacement, missingPlacementTeachers, placementAtDrop as placementAtIndex, placementRows, type PlacementQuiz, type PlacementTeacher } from "@/lib/shared-quiz-placement";

export function SharedQuizPlacementEditor({ quiz, quizzes, teachers, onSaved, onCancel }: {
  quiz: PlacementQuiz;
  quizzes: PlacementQuiz[];
  teachers: PlacementTeacher[];
  onSaved: () => void;
  onCancel: () => void;
}) {
  const [placement, setPlacement] = useState(() => initialQuizPlacement(quiz, quizzes));
  const [unitPosition, setUnitPosition] = useState<number | null>(placement?.unitPosition ?? null);
  const [teacherId, setTeacherId] = useState(teachers.find((teacher) => teacher.units.length)?.id ?? "");
  const [saving, setSaving] = useState(false);
  const teacher = teachers.find((candidate) => candidate.id === teacherId);
  const allUnits = teachers.flatMap((candidate) => candidate.units);
  const unitChoices = [...new Set(allUnits.map((unit) => unit.position))].sort((a, b) => a - b)
    .map((position) => teacher?.units.find((unit) => unit.position === position) ?? allUnits.find((unit) => unit.position === position)!);
  const unit = teacher?.units.find((candidate) => candidate.position === unitPosition);
  const rows = unit ? placementRows(unit, quizzes, quiz, null) : [];
  const missing = placement ? missingPlacementTeachers(teachers, placement) : [];
  const selectedUnit = unitChoices.find((candidate) => candidate.position === placement?.unitPosition);
  const selectedRows = selectedUnit && placement ? placementRows(selectedUnit, quizzes, quiz, placement) : [];
  const selectedIndex = selectedRows.findIndex((row) => row.quizId === quiz.id);
  const previous = selectedRows[selectedIndex - 1];
  const next = selectedIndex >= 0 ? selectedRows[selectedIndex + 1] : undefined;

  const save = async (enabled: boolean) => {
    setSaving(true);
    try {
      await axios.patch(`/api/teacher/quizzes/${quiz.id}/placement`, {
        isGlobalShared: enabled,
        ...(enabled && placement ? { sharedUnitPosition: placement.unitPosition, sharedAfterPosition: placement.afterPosition, beforeQuizId: placement.beforeQuizId } : {}),
      });
      toast.success(enabled ? "تم حفظ مكان الاختبار" : "تم إلغاء ربط الاختبار بالوحدة");
      onSaved();
    } catch (error) {
      toast.error(axios.isAxiosError(error) && typeof error.response?.data === "string" ? error.response.data : "تعذر حفظ مكان الاختبار");
    } finally { setSaving(false); }
  };

  const renderSlot = (index: number) => {
    if (!unit) return null;
    const candidate = placementAtIndex(unit, rows, quiz.id, index);
    const selected = placement?.unitPosition === candidate.unitPosition && placement.afterPosition === candidate.afterPosition && placement.beforeQuizId === candidate.beforeQuizId;
    const unavailable = missingPlacementTeachers(teachers, candidate);
    const label = index === 0 ? "ضع الاختبار في بداية الوحدة" : "ضع الاختبار هنا";
    if (selected) return <div className="my-2 flex items-center gap-3 rounded-xl border-2 border-primary bg-primary/5 p-4" role="status">
      <CheckCircle2 className="h-5 w-5 shrink-0 text-primary" />
      <div className="min-w-0 flex-1"><p className="text-xs font-medium text-primary">المكان المختار للاختبار</p><p className="mt-1 break-words font-semibold">{quiz.title}</p></div>
    </div>;
    return <div className="flex items-center gap-2 py-2">
      <span className="h-px flex-1 bg-border" />
      <Button size="sm" variant="outline" disabled={saving} onClick={() => setPlacement(candidate)}
        className="h-auto min-h-9 max-w-full gap-1 rounded-full border-dashed px-3 py-2 text-xs"
        aria-label={`${label}${rows[index - 1] ? ` بعد ${rows[index - 1].title}` : ""}${rows[index] ? ` وقبل ${rows[index].title}` : ""}`}
        title={unavailable.length ? `الموضع المقابل غير موجود لدى: ${unavailable.join("، ")}` : undefined}>
        <Plus className="h-3.5 w-3.5 shrink-0" />{label}
        {unavailable.length > 0 && <TriangleAlert className="h-3.5 w-3.5 shrink-0 text-amber-600" />}
      </Button>
      <span className="h-px flex-1 bg-border" />
    </div>;
  };

  return <div className="flex min-h-0 flex-1 flex-col" dir="rtl">
    <div className="min-h-0 flex-1 space-y-6 overflow-y-auto px-1 pb-4">
      <section className="space-y-3">
        <div className="flex items-center gap-2"><span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary text-xs text-primary-foreground">1</span><h3 className="font-semibold">اختر الوحدة</h3></div>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {unitChoices.map((candidate) => <button key={candidate.position} type="button" disabled={saving} aria-pressed={unitPosition === candidate.position}
            onClick={() => {
              setUnitPosition(candidate.position);
              if (placement?.unitPosition !== candidate.position) setPlacement(null);
              if (!teacher?.units.some((item) => item.position === candidate.position)) setTeacherId(teachers.find((item) => item.units.some((entry) => entry.position === candidate.position))?.id ?? "");
            }}
            className={cn("flex items-center gap-3 rounded-xl border p-3 text-start transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50", unitPosition === candidate.position && "border-primary bg-primary/5 ring-1 ring-primary")}>
            <Layers className="h-5 w-5 shrink-0 text-muted-foreground" />
            <span className="min-w-0 flex-1"><span className="block break-words text-sm font-medium">{candidate.title}</span><span className="text-xs text-muted-foreground">{candidate.contentItems.length} عنصر</span></span>
            {unitPosition === candidate.position && <Check className="h-4 w-4 shrink-0 text-primary" />}
          </button>)}
        </div>
        {unitChoices.length === 0 && <p className="rounded-lg bg-muted p-4 text-sm text-muted-foreground">أضف وحدة ومحتواها أولاً لتتمكن من تحديد مكان الاختبار.</p>}
      </section>
      {unitPosition !== null && <section className="space-y-3">
        <div className="flex items-center gap-2"><span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary text-xs text-primary-foreground">2</span><h3 className="font-semibold">اضغط على مكان الاختبار</h3></div>
        <p className="text-sm text-muted-foreground">المحتوى مرتب كما يظهر للطالب. اختر علامة + بين أي عنصرين، أو في بداية الوحدة أو نهايتها.</p>
        {teachers.length > 1 && <div className="flex flex-wrap items-center gap-2 rounded-lg bg-muted/40 p-2">
          <span className="text-xs text-muted-foreground">معاينة محتوى:</span>
          {teachers.map((candidate) => <Button key={candidate.id} size="sm" variant={teacherId === candidate.id ? "default" : "ghost"} disabled={saving} aria-pressed={teacherId === candidate.id} onClick={() => setTeacherId(candidate.id)}>{candidate.name}</Button>)}
        </div>}
        {unit ? <div className="rounded-xl border bg-muted/20 p-3 sm:p-4">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2"><h4 className="font-semibold">{unit.title}</h4><Badge variant="outline">{unit.isPublished ? "وحدة منشورة" : "وحدة مسودة"}</Badge></div>
          {renderSlot(0)}
          {rows.map((row, index) => {
            const Icon = row.kind === "quiz" || row.type === "ASSIGNMENT" ? ClipboardList : row.type === "PDF" ? FileText : Video;
            return <Fragment key={row.id}>
              <div className="flex items-center gap-3 rounded-lg border bg-background p-3">
                <Icon className="h-4 w-4 shrink-0 text-muted-foreground" />
                <div className="min-w-0 flex-1"><p className="break-words text-sm font-medium">{row.title}</p><p className="text-xs text-muted-foreground">{row.kind === "quiz" ? "اختبار مشترك" : row.type === "ASSIGNMENT" ? "اختبار الوحدة" : row.type === "PDF" ? "ملف PDF" : "درس"}</p></div>
                {!row.isPublished && <Badge variant="secondary">مسودة</Badge>}
              </div>
              {renderSlot(index + 1)}
            </Fragment>;
          })}
        </div> : <p role="status" className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-800 dark:bg-amber-950/30 dark:text-amber-300">هذه الوحدة غير موجودة لدى {teacher?.name}. اختر مدرسًا آخر للمعاينة.</p>}
      </section>}
    </div>
    <div className="shrink-0 space-y-3 border-t bg-background pt-4">
      {placement ? <div className="rounded-lg bg-primary/5 p-3 text-sm" aria-live="polite">
        <p className="flex items-center gap-2 font-medium"><MapPin className="h-4 w-4 shrink-0" />{selectedUnit?.title ?? `الوحدة ${placement.unitPosition}`}</p>
        <p className="mt-1 break-words text-muted-foreground">{previous ? `بعد «${previous.title}»` : "في بداية الوحدة"}{next ? ` وقبل «${next.title}»` : previous ? "، في نهاية الوحدة" : ""}</p>
        <p className="mt-1 text-xs text-muted-foreground">يطبق هذا المكان على مسارات جميع المدرسين.</p>
      </div> : <p className="text-sm text-muted-foreground">اختر الوحدة ثم اضغط على علامة + لتحديد المكان.</p>}
      {missing.length > 0 && <p role="alert" className="text-sm text-amber-700 dark:text-amber-400">لا يمكن تطبيق هذا المكان بعد: الوحدة أو المحتوى المقابل غير موجود لدى {missing.join("، ")}. اختر مكانًا آخر أو أضف المحتوى الناقص.</p>}
      <div className="flex flex-wrap items-center gap-2">
        <Button disabled={saving || !placement || missing.length > 0 || !teachers.length} onClick={() => save(true)}>{saving && <Loader2 className="h-4 w-4 animate-spin" />}حفظ مكان الاختبار</Button>
        <Button variant="outline" disabled={saving} onClick={onCancel}>إلغاء</Button>
        {quiz.isGlobalShared && <Button variant="ghost" className="text-muted-foreground sm:ms-auto" disabled={saving} onClick={() => save(false)}>إزالة الاختبار من الوحدة</Button>}
      </div>
    </div>
  </div>;
}
