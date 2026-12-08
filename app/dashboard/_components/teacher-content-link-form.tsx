"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import axios from "axios";
import { toast } from "sonner";

export function TeacherContentLinkForm({ courseId, initialValue }: {
  courseId: string;
  initialValue: boolean;
}) {
  const router = useRouter();
  const [saving, setSaving] = useState(false);
  const [refreshing, startTransition] = useTransition();

  const toggle = async () => {
    setSaving(true);
    try {
      await axios.patch(`/api/courses/${courseId}`, { linkTeacherContent: !initialValue });
      startTransition(() => router.refresh());
      toast.success("تم تحديث ربط محتوى المدرسين");
    } catch {
      toast.error("تعذر تحديث ربط محتوى المدرسين");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mt-6 rounded-md border bg-card p-4">
      <div className="flex items-center justify-between gap-4">
        <label htmlFor="link-teacher-content" className="font-medium">ربط محتوى المدرسين</label>
        <button
          id="link-teacher-content"
          type="button"
          role="switch"
          aria-checked={initialValue}
          aria-describedby="link-teacher-content-description"
          disabled={saving || refreshing}
          onClick={toggle}
          className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:opacity-50 ${initialValue ? "bg-primary" : "bg-input"}`}
          dir="ltr"
        >
          <span className={`inline-block h-5 w-5 rounded-full bg-background shadow transition-transform ${initialValue ? "translate-x-5" : "translate-x-1"}`} />
        </button>
      </div>
      <p id="link-teacher-content-description" className="mt-2 text-sm text-muted-foreground">
        عند التفعيل، إكمال محتوى أو اجتياز اختبار لدى مدرس يفتح المحتوى المقابل لدى باقي المدرسين.
        عند الإيقاف، يكون تقدم كل مدرس مستقلاً. تظل الاختبارات المشتركة موحدة.
      </p>
    </div>
  );
}
