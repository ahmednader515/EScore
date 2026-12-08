const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
const { NextResponse } = require("next/server");

function load(path, imports = {}) {
  const exports = {};
  const source = ts.transpileModule(fs.readFileSync(path, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText;
  new Function("require", "exports", "console", source)((name) => {
    if (name in imports) return imports[name];
    throw new Error(`Unexpected import: ${name}`);
  }, exports, { error() {} });
  return exports;
}

const course = { id: "course", price: 100, grade: "الأول الثانوي" };
const quiz = { id: "quiz", maxAttempts: 2, isFree: false, course };
const staff = { userId: "teacher", user: { role: "TEACHER" } };
const params = { params: Promise.resolve({ quizId: "quiz", studentId: "student" }) };
const routePath = "app/api/teacher/quizzes/[quizId]/student-attempts";

function setup({ session = staff, used = 2, custom = null, access = true, exists = true, conflict = false } = {}) {
  const state = { used, custom, writes: 0, quizReads: 0 };
  const db = {
    quiz: { findUnique: async () => { state.quizReads++; return exists ? quiz : null; } },
    user: { findUnique: async () => ({ id: "student" }) },
    quizResult: {
      count: async () => state.used,
      groupBy: async () => [{ studentId: "student", _count: { id: state.used } }],
    },
    studentQuizAttemptLimit: {
      findUnique: async () => state.custom === null ? null : { maxAttempts: state.custom },
      findMany: async () => state.custom === null ? [] : [{ studentId: "student", maxAttempts: state.custom }],
      upsert: async ({ create, update }) => {
        state.writes++;
        state.custom = state.custom === null ? create.maxAttempts : update.maxAttempts;
        return { maxAttempts: state.custom };
      },
    },
    $transaction: async (callback, options) => {
      assert.equal(options.isolationLevel, "Serializable");
      if (conflict) throw { code: "P2034" };
      return callback(db);
    },
  };
  const imports = {
    "@/lib/db": { db },
    "@/lib/auth": { auth: async () => session },
    "next/server": { NextResponse },
    "@/lib/quiz-attempts": { getStudentAttemptsUsed: async () => state.used },
    "@/lib/quiz-student-access": { getStudentsWithQuizAccess: async () => access ? [{ id: "student", fullName: "Student", phoneNumber: "010" }] : [] },
  };
  const patch = load(`${routePath}/[studentId]/route.ts`, imports).PATCH;
  return {
    state,
    grant: (body = { action: "grant-extra-attempt" }) => patch(new Request("http://localhost/attempts", {
      method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
    }), params),
    list: () => load(`${routePath}/route.ts`, imports).GET(new Request("http://localhost/attempts"), params),
  };
}

(async () => {
  for (const [session, status] of [[{ userId: null }, 401], [{ userId: "student", user: { role: "USER" } }, 403]]) {
    const env = setup({ session });
    assert.equal((await env.grant()).status, status);
    assert.equal((await env.list()).status, status);
    assert.equal(env.state.quizReads, 0);
    assert.equal(env.state.writes, 0);
  }
  for (const role of ["TEACHER", "ADMIN"]) {
    const env = setup({ session: { userId: "staff", user: { role } } });
    const response = await env.grant();
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { studentId: "student", attemptsUsed: 2, customMaxAttempts: 3, effectiveMaxAttempts: 3 });
    assert.equal(env.state.used, 2, "Existing results are preserved");
    assert.equal((await env.grant()).status, 409, "Repeat clicks cannot grant while an attempt remains");
    assert.equal(env.state.writes, 1);
    env.state.used = 3;
    assert.equal((await env.grant()).status, 200);
    assert.equal(env.state.custom, 4, "Another grant is possible after the previous attempt is used");
  }
  const overLimit = setup({ used: 5, custom: 3 });
  assert.equal((await overLimit.grant()).status, 200);
  assert.equal(overLimit.state.custom, 6, "Grants exactly one remaining attempt even if used exceeds the old limit");
  assert.equal((await setup({ used: 1 }).grant()).status, 409);
  assert.equal((await setup({ access: false }).grant()).status, 403);
  assert.equal((await setup({ exists: false }).grant()).status, 404);
  assert.equal((await setup({ conflict: true }).grant()).status, 409);
  for (const maxAttempts of [0, -1, 1.5, "3", 2147483648]) {
    assert.equal((await setup().grant({ maxAttempts })).status, 400);
  }
  const roster = setup({ custom: 4 });
  const list = await (await roster.list()).json();
  assert.equal(list.students[0].effectiveMaxAttempts, 4);
  assert.equal(list.students[0].attemptsUsed, 2);
  assert.deepEqual((await (await setup({ access: false }).list()).json()).students, []);

  const users = [
    { id: "buyer", purchases: [{ id: "purchase" }], subscriptions: [] },
    { id: "subscriber", purchases: [], subscriptions: [{ status: "ACTIVE", endsAt: new Date("2099-01-01"), grade: "الصف الاول الثانوي" }] },
    { id: "wrong-grade", purchases: [], subscriptions: [{ status: "ACTIVE", endsAt: new Date("2099-01-01"), grade: "الثاني الثانوي" }] },
    { id: "expired", purchases: [], subscriptions: [{ status: "ACTIVE", endsAt: new Date("2020-01-01"), grade: course.grade }] },
    { id: "no-access", purchases: [], subscriptions: [] },
  ].map((student) => ({ fullName: student.id, phoneNumber: "010", studyType: "online", ...student }));
  const access = load("lib/quiz-student-access.ts", {
    "@/lib/db": { db: { user: { findMany: async () => users } } },
    "@/lib/course-availability": load("lib/course-availability.ts"),
    "@/lib/subscriptions": load("lib/subscriptions.ts"),
  }).getStudentsWithQuizAccess;
  assert.deepEqual((await access(quiz)).map((user) => user.id), ["buyer", "subscriber"]);
  assert.equal((await access({ ...quiz, isFree: true })).length, users.length);
  assert.equal((await access({ ...quiz, course: { ...course, price: 0 } })).length, users.length);
  assert.deepEqual((await access({ ...quiz, course: { ...course, onlineAvailableAt: new Date("2099-01-01") } })), []);
  assert.equal((await access({ ...quiz, isFree: true, course: { ...course, onlineAvailableAt: new Date("2099-01-01") } })).length, users.length);
  console.log("Quiz student access and attempt checks passed: staff authorization, purchases, subscriptions, free access, release dates, exhausted-only grants, duplicate protection, preserved results, overrides, and conflicts.");
})().catch((error) => { console.error(error); process.exitCode = 1; });
