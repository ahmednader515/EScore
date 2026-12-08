"use client";

import { useState } from "react";
import { DragDropContext, Draggable, Droppable, type DropResult } from "@hello-pangea/dnd";
import axios from "axios";
import { Grip, FileText, Video, ClipboardList, TriangleAlert } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { initialQuizPlacement, missingPlacementTeachers, placementAtDrop, placementRows, type PlacementQuiz, type PlacementRow, type PlacementTeacher } from "@/lib/shared-quiz-placement";

export function SharedQuizPlacementEditor({ quiz, quizzes, teachers, onSaved }: {
  quiz: PlacementQuiz;
  quizzes: PlacementQuiz[];
  teachers: PlacementTeacher[];
  onSaved: () => void;
}) {
  const [placement, setPlacement] = useState(() => initialQuizPlacement(quiz, quizzes));
  const [teacherId, setTeacherId] = useState(teachers[0]?.id ?? "");
  const [saving, setSaving] = useState(false);
  const teacher = teachers.find((candidate) => candidate.id === teacherId);
  const units = [...(teacher?.units ?? [])].sort((a, b) => a.position - b.position);
  const missing = placement ? missingPlacementTeachers(teachers, placement) : [];

  const onDragEnd = ({ destination, draggableId }: DropResult) => {
    if (!destination || draggableId !== `quiz:${quiz.id}`) return;
    if (destination.droppableId === "unplaced") { setPlacement(null); return; }
    const unit = units.find((candidate) => `unit:${candidate.id}` === destination.droppableId);
    if (unit) setPlacement(placementAtDrop(unit, placementRows(unit, quizzes, quiz, placement), quiz.id, destination.index));
  };

  const save = async (enabled: boolean) => {
    setSaving(true);
    try {
      await axios.patch(`/api/teacher/quizzes/${quiz.id}/placement`, {
        isGlobalShared: enabled,
        ...(enabled && placement ? { sharedUnitPosition: placement.unitPosition, sharedAfterPosition: placement.afterPosition, beforeQuizId: placement.beforeQuizId } : {}),
      });
      toast.success(enabled ? "تم حفظ موضع الاختبار لجميع المدرسين" : "تم إلغاء دمج الاختبار");
      onSaved();
    } catch (error) {
      toast.error(axios.isAxiosError(error) && typeof error.response?.data === "string" ? error.response.data : "تعذر حفظ موضع الاختبار");
    } finally { setSaving(false); }
  };

  const renderRows = (id: string, rows: PlacementRow[]) => (
    <Droppable droppableId={id} isDropDisabled={saving}>
      {(provided, snapshot) => (
        <div ref={provided.innerRef} {...provided.droppableProps} className={cn("min-h-16 space-y-2 rounded-md border border-dashed p-2 transition-colors", snapshot.isDraggingOver && "border-primary bg-primary/10")}>
          {rows.map((row, index) => {
            const selected = row.quizId === quiz.id;
            const Icon = row.kind === "quiz" || row.type === "ASSIGNMENT" ? ClipboardList : row.type === "PDF" ? FileText : Video;
            return <Draggable key={row.id} draggableId={row.id} index={index} isDragDisabled={!selected || saving}>
              {(drag, state) => <div ref={drag.innerRef} {...drag.draggableProps} className={cn("flex items-center gap-2 rounded-md border bg-background p-3 text-sm", row.kind === "quiz" && "border-primary/30 bg-primary/5", selected && "border-primary ring-1 ring-primary", state.isDragging && "shadow-lg")}>
                {selected ? <div {...drag.dragHandleProps} aria-label={`اسحب لتغيير موضع ${row.title}`} className="shrink-0 cursor-grab rounded p-1 focus-visible:ring-2 focus-visible:ring-ring"><Grip className="h-4 w-4" /></div> : <Icon className="h-4 w-4 shrink-0 text-muted-foreground" />}
                <div className="min-w-0 flex-1">
                  <p className="break-words font-medium">{row.title}</p>
                  <p className="text-xs text-muted-foreground">{selected ? "اسحب الاختبار إلى الموضع المطلوب" : row.kind === "quiz" ? "اختبار مشترك" : row.type === "ASSIGNMENT" ? "اختبار الوحدة" : row.type === "PDF" ? "ملف PDF" : "درس"}</p>
                </div>
                <Badge variant={row.isPublished ? "default" : "secondary"}>{row.isPublished ? "منشور" : "مسودة"}</Badge>
              </div>}
            </Draggable>;
          })}
          {provided.placeholder}
          {rows.length === 0 && <p className="p-2 text-center text-xs text-muted-foreground">اسحب الاختبار إلى هنا</p>}
        </div>
      )}
    </Droppable>
  );

  return <div className="w-full space-y-4 rounded-md border bg-background p-3">
    <p className="text-sm text-muted-foreground">اسحب الاختبار بين الدروس والاختبارات داخل أي وحدة، ثم احفظ الموضع للجميع. تظهر جميع العناصر، بما فيها المسودات. استخدم مقبض السحب أو مفتاح المسافة والأسهم.</p>
    <div className="flex flex-wrap gap-2" role="group" aria-label="معاينة مسار المدرس">
      {teachers.map((candidate) => <Button key={candidate.id} size="sm" variant={teacherId === candidate.id ? "default" : "outline"} disabled={saving} aria-pressed={teacherId === candidate.id} onClick={() => setTeacherId(candidate.id)}>{candidate.name}</Button>)}
    </div>
    <DragDropContext onDragEnd={onDragEnd}>
      <div className="space-y-4">
        <div className="space-y-2">
          <h4 className="text-sm font-medium">اختبارات بدون موضع داخل الوحدات</h4>
          {renderRows("unplaced", quizzes.filter((other) => other.id === quiz.id ? !placement || !units.some((unit) => unit.position === placement.unitPosition) : !other.isGlobalShared || !units.some((unit) => unit.position === other.sharedUnitPosition)).map((other) => ({ id: `quiz:${other.id}`, quizId: other.id, title: other.title, type: "ASSIGNMENT", isPublished: other.isPublished, kind: "quiz", afterPosition: 0 })))}
        </div>
        {units.map((unit) => <section key={unit.id} className="space-y-2 rounded-md border p-3">
          <div className="flex flex-wrap items-center gap-2">
            <h4 className="min-w-0 flex-1 break-words font-medium">{unit.title}</h4>
            <Badge variant="outline">{unit.contentItems.length} عنصر</Badge>
            <Badge variant={unit.isPublished ? "default" : "secondary"}>{unit.isPublished ? "منشور" : "مسودة"}</Badge>
          </div>
          <p className="text-xs text-muted-foreground">بداية الوحدة — ضع الاختبار هنا ليظهر قبل أول درس</p>
          {renderRows(`unit:${unit.id}`, placementRows(unit, quizzes, quiz, placement))}
        </section>)}
        {units.length === 0 && <p className="text-sm text-muted-foreground">لا توجد وحدات لدى هذا المدرس بعد.</p>}
      </div>
    </DragDropContext>
    {missing.length > 0 && <p role="alert" className="flex items-start gap-2 text-sm text-amber-700 dark:text-amber-400"><TriangleAlert className="h-4 w-4 shrink-0" />يجب إضافة الوحدة ونقطة المحتوى المقابلة لدى: {missing.join("، ")}. جميع العناصر معروضة، لكن لا يمكن حفظ هذا الموضع للجميع بعد.</p>}
    <div className="flex flex-wrap gap-2 border-t pt-3">
      <Button size="sm" disabled={saving || !placement || missing.length > 0 || !teachers.length} onClick={() => save(true)}>{saving ? "جاري الحفظ..." : "حفظ الموضع للجميع"}</Button>
      {quiz.isGlobalShared && <Button size="sm" variant="outline" disabled={saving} onClick={() => save(false)}>إلغاء الدمج</Button>}
    </div>
  </div>;
}
