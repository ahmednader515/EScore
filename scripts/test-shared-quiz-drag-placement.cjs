const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
const exportsForPlacement = {};
new Function("exports", ts.transpileModule(fs.readFileSync("lib/shared-quiz-placement.ts", "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText)(exportsForPlacement);
const { placementRows, placementAtDrop, initialQuizPlacement, missingPlacementTeachers } = exportsForPlacement;
const current = { id: "current", title: "Current quiz", position: 2, isPublished: true, isGlobalShared: true, sharedUnitPosition: 1, sharedAfterPosition: 1 };
const quizzes = [
  { ...current, id: "first", position: 1 }, current, { ...current, id: "last", position: 3 },
  { ...current, id: "other-unit", sharedUnitPosition: 2 },
  { ...current, id: "unplaced", isGlobalShared: false },
];
const unit = { id: "unit1", position: 1, title: "Unit one", isPublished: true, contentItems: [
  { id: "lesson1", title: "Lesson one", type: "VIDEO", position: 1, isPublished: true },
  { id: "quiz2", title: "Unit quiz", type: "ASSIGNMENT", position: 2, isPublished: false },
  { id: "pdf3", title: "PDF", type: "PDF", position: 3, isPublished: true },
  { id: "lesson4", title: "Lesson four", type: "VIDEO", position: 4, isPublished: false },
] };
const initial = initialQuizPlacement(current, quizzes);
assert.deepEqual(initial, { unitPosition: 1, afterPosition: 1, beforeQuizId: "last" });
const rows = placementRows(unit, quizzes, current, initial);
assert.deepEqual(rows.map((row) => row.id), ["content:lesson1", "quiz:first", "quiz:current", "quiz:last", "content:quiz2", "content:pdf3", "content:lesson4"]);
assert.equal(rows.filter((row) => row.kind === "content").length, unit.contentItems.length, "Every lesson, unit quiz, PDF, and draft remains visible");
assert.equal(rows.find((row) => row.id === "content:quiz2").isPublished, false);
assert.deepEqual(placementAtDrop(unit, rows, current.id, 0), { unitPosition: 1, afterPosition: 0, beforeQuizId: null });
assert.deepEqual(placementAtDrop(unit, rows, current.id, 1), { unitPosition: 1, afterPosition: 1, beforeQuizId: "first" });
assert.deepEqual(placementAtDrop(unit, rows, current.id, 2), initial);
assert.deepEqual(placementAtDrop(unit, rows, current.id, 3), { unitPosition: 1, afterPosition: 1, beforeQuizId: null });
assert.deepEqual(placementAtDrop(unit, rows, current.id, 6), { unitPosition: 1, afterPosition: 4, beforeQuizId: null });
for (let index = 0; index < rows.length; index++) {
  const moved = placementRows(unit, quizzes, current, placementAtDrop(unit, rows, current.id, index));
  assert.equal(moved.findIndex((row) => row.quizId === current.id), index, "Dropping at any index produces that exact preview order");
}
const emptyUnit = { ...unit, id: "empty", position: 3, contentItems: [] };
assert.deepEqual(placementAtDrop(emptyUnit, [], current.id, 0), { unitPosition: 3, afterPosition: 0, beforeQuizId: null });
const teachers = [{ id: "a", name: "A", units: [unit] }, { id: "b", name: "B", units: [{ ...unit, contentItems: unit.contentItems.slice(0, 2) }] }, { id: "c", name: "C", units: [] }];
assert.deepEqual(missingPlacementTeachers(teachers, { unitPosition: 1, afterPosition: 4 }), ["B", "C"]);
assert.equal(placementRows(unit, quizzes, current, null).filter((row) => row.kind === "content").length, 4, "Unmatched content is shown instead of filtered out");
assert.equal(initialQuizPlacement({ ...current, isGlobalShared: false }, quizzes), null);
console.log("Shared quiz drag placement passed: full content visibility, drafts, unit quizzes, shared quiz ordering, every drop index, empty units, and missing teacher positions.");
