# Master Application Audit — Abhigyan Academy Syllabus Tracker

**Audit Date (IST):** 2026-12-15 16:57:54 IST (+0530)  
**Repository:** `/home/ayush/.gemini/antigravity/scratch/syllabus-tracker`  
**Target Environment:** Isolated Staging (`http://localhost:3005` Next.js 16.4.6 + `http://127.0.0.1:8090` PocketBase v0.28.2 SQLite)  
**Production Status:** **COMPLETELY UNTOUCHED** (no production access, queries, migrations, or deployments performed)  
**Stage:** Stage 1 — Read-Only Deep Reconnaissance & Baseline Audit

---

## 1. Baseline Snapshot

### 1.1 Git State & Preserved Uncommitted Changes
- **Branch:** `main` (tracking `origin/main`)
- **Modified Tracked Files (6 — preserved intact):**
  - `src/app/actions/admin-actions.ts` (friendly write error wrappers, timetable required-field guards)
  - `src/app/actions/auth-actions.ts` (`teacherEndorseTopicAction` session-number sequencing for topic-free same-day classes)
  - `src/app/api/submit/route.ts` (student submission response string updates)
  - `src/components/admin/faculty-manager.tsx` (inline modal error preservation)
  - `src/components/admin/students-manager.tsx` (inline modal error preservation)
  - `src/components/admin/weekly-calendar.tsx` (client-side schedule validation guard + inline error)
- **Untracked Files (preserved intact):**
  - `src/lib/pb-errors.ts`
  - `src/tests/unit/pb-write-errors.test.ts`
  - `qa-staging/` (isolated PocketBase binary, `pb_data/`, `pb_migrations/`)
  - `backups/`
  - Recent QA/audit markdown reports (`HUMAN_QA_AUDIT_2026_12_15.md`, `STAGING_E2E_FAILURE_AND_FIX_REPORT.md`, `FINAL_STAGING_SIGNOFF_REPORT.md`, `TIMETABLE_LOGIC_AUDIT_REPORT.md`, `SALARY_STAFF_CURRENT_SYSTEM_AUDIT.md`, etc.)

### 1.2 Running Processes & Staging Topology
| PID | Process | CWD | Listening Address | Notes |
|---:|---|---|---|---|\n| `18719` | `./pocketbase serve --http=127.0.0.1:8090` | `.../syllabus-tracker/qa-staging` | `127.0.0.1:8090` | Isolated staging SQLite DB (`qa-staging/pb_data`) |
| `18777` | `next-server (v16.4.6)` via `next dev -p 3005` | `.../syllabus-tracker` | `*:3005` | Dev server currently serving `:3005`; `playwright.config.ts` targets `.next/standalone/server.js` on `PORT=3005` |
| `122037` | `next-server (v16.4.6)` | `.../abhigyan-academy-website` | `*:3000` | Unrelated website process; do not disturb |

### 1.3 Environment Configuration Keys (`.env.local` — Secrets Redacted)
Configured keys present in `.env.local`:
- `POCKETBASE_URL="http://127.0.0.1:8090"` (verified staging-only)
- `PB_ADMIN_EMAIL`, `PB_ADMIN_PASSWORD`, `ADMIN_MASTER_PASSWORD`, `SESSION_SECRET`
- `NEXT_PUBLIC_APP_TIMEZONE`, `REQUIRE_PIN`, `REQUIRE_CLASS_CODE`, `MAX_IP_LOGIN_ATTEMPTS`
- Legacy/optional integration keys present in env: `DATABASE_URL`, `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `NEXT_PUBLIC_INSFORGE_URL`, `NEXT_PUBLIC_INSFORGE_ANON_KEY`, `INSFORGE_API_KEY`
- `.env.local.prod.bak` was **never** read, sourced, or inspected.

### 1.4 Build, Lint, Test & HTTP Latency Baselines
- **`npm run test:unit`:** **PASS — 205 / 205** tests across **58** suites (`4.43s`).
- **`npx tsc --noEmit`:** **PASS — 0** TypeScript errors.
- **`npm run lint` (`eslint`):** **FAIL (exit 1)** — 344 errors, 872 warnings overall **solely because** `eslint.config.mjs` does not ignore `qa-staging/**`, `scripts/**`, `backups/**`, `database/**` (`qa-staging/pb_data/types.d.ts` triggers `no-var` / `no-unsafe-declaration-merging`).
- **`npx eslint src/`:** **PASS — 0 errors**, 568 warnings (`@typescript-eslint/no-explicit-any`, `@typescript-eslint/no-unused-vars`).
- **E2E (`src/tests/e2e/*.spec.ts`):** Inspected without executing (because `submit.spec.ts` deletes `ABG-2026-007` entries in `beforeEach` and references legacy `CDS`/`Dipyaman Sir` fixtures).
- **Initial HTTP Response Latency Baselines (`http://localhost:3005`, `next dev`):**
  - `/` → `HTTP 200`, `TTFB 246.8 ms`, `Total 252.4 ms`
  - `/api/health` → `HTTP 200` (`{"status":"ok","db":true,"timestamp":"15/12/2026, 16:58:08","uptime":10028}`), `TTFB 611.2 ms`, `Total 611.5 ms`
  - `/student/login` → `HTTP 200`, `TTFB 119.2 ms`, `Total 120.7 ms`
  - `/teacher/login` → `HTTP 200`, `TTFB 113.7 ms`, `Total 115.0 ms`
  - `/admin/login` → `HTTP 200`, `TTFB 71.4 ms`, `Total 72.4 ms`

---

## 2. 10-Point Feature-to-Data-Flow Map

| # | Feature Area | Route / UI Entry | Server Module / Action / API | PocketBase Collection(s) | Core Invariant / Isolation Rule |
|---:|---|---|---|---|---|
| 1 | **Portal Auth & Session Isolation** | `/student/login`, `/teacher/login`, `/admin/login`, `/login` | `auth-actions.ts`, `session.ts`, `pin-hash.ts`, `rate-limit.ts` | `students`, `teachers`, `audit_log` | 3 isolated HMAC cookies (`abg_student_session`, `abg_teacher_session`, `abg_admin_session`); scrypt PIN hashes; per-account + role-isolated IP rate limiting |
| 2 | **Admin Timetable (Source of Truth)** | `/admin` → `WeeklyCalendar` | `admin-actions.ts` (`createTimetableEntryAction`, `updateTimetableStatusAction`, `deleteTimetableEntryAction`), `admin-data.ts` | `timetables`, `courses`, `subjects`, `teachers`, `topics`, `audit_log` | 1 record = 1 scheduled class slot or holiday marker; IST `specific_date` + `day_of_week`; non-holiday requires subject + teacher + date |
| 3 | **Student Schedule & Dashboard** | `/student` (`StudentWeeklySchedule`) | `src/app/student/page.tsx`, `auth-guard.ts` | `students`, `enrollments`, `timetables`, `teaching_records`, `entries`, `subjects`, `topics` | Multi-enrollment `(course_id, batch)` filtering; blank `batch` common to course; excludes `is_holiday` & `cancelled`; Admin oversight read-only |
| 4 | **Student Daily Logs** | `/submit` (`StudentSubmitForm`) | `POST /api/submit`, `submit-data.ts`, `submission-validation.ts`, `student-guard.ts` | `entries`, `courses`, `course_settings`, `enrollments`, `teacher_subjects`, `topics`, `class_codes` | Mon–Sat 06:30–21:00 IST; student session anti-spoofing; unique `(student, topic, class_date)`; daily cap; never creates `teaching_records` or payroll |
| 5 | **Teacher Daily Workspace** | `/teacher` (`TeacherPortalClient`) | `src/app/teacher/page.tsx`, `teacher-data.ts` | `teachers`, `teacher_subjects`, `timetables`, `teaching_records`, `topics`, `entries`, `enrollments`, `course_settings` | Scoped to `session.teacherId`; displays My Schedule, Syllabus Topics, My Teaching Records, read-only Recent Student Submissions |
| 6 | **Mark Taught & Voiding** | `/teacher` → Schedule / Topics; `/admin` → Faculty / Teacher Activity | `teacherEndorseTopicAction` (`auth-actions.ts`), `voidTeachingRecordAction` (`admin-actions.ts`) | `timetables`, `teacher_subjects`, `teaching_records`, `audit_log` | Server-side teacher ownership + non-cancelled/non-holiday/non-future check; exact `timetable_id` linkage; voided preserved historically & excluded from metrics/payroll |
| 7 | **Syllabus Coverage & Admin Review** | `/dashboard`, `/admin` → Curriculum / Review Queue | `dashboard-data.ts`, `admin-executive-data.ts`, `coverage-calculator.ts`, `clearFlaggedEntry`, `confirmViolation` | `topics`, `teaching_records`, `entries`, `course_settings`, `enrollments` | `determineTopicStatus` + `computeEffectiveThreshold`; distinct topics vs repeated session activity; Admin-only flagged-entry clearance/violation |
| 8 | **Student Attendance Calculation** | `/admin` → Student Daily Logs, `/dashboard` | `student-daily-logs.tsx`, `admin-executive-data.ts` | `timetables`, `enrollments`, `students`, `entries` | Sundays & holiday/no-class dates off; active enrolled students with scheduled class; `created_at <= date`; >=1 daily log = 1 Present day; excludes future dates |
| 9 | **Staff, Teacher Payroll & Snapshots** | `/admin` → Salary & Staff (`SalaryManager`) | `payroll-engine.ts`, `admin-data.ts`, `admin-actions.ts` (`createStaffAction`, `updateStaffAction`, `savePayrollSnapshotAction`, etc.) | `staff`, `employee_attendance`, `salary_adjustments`, `payroll_snapshots`, `teaching_records` | Teachers: `per_class` / `per_day` (Auto from non-voided completed `teaching_records` or Manual); Permanent staff: `fixed_monthly` 80/20 5-month retention, 1 paid leave, unpaid deduction |
| 10 | **Reporting, Exports & Audit Trail** | `/admin` → Reports / Audit Trail, `/api/export`, `/api/health` | `reports-manager.tsx`, `audit-log-viewer.tsx`, `src/app/api/export/route.ts`, `src/app/api/health/route.ts` | `entries`, `teaching_records`, `students`, `teachers`, `courses`, `audit_log` | Admin-guarded CSV/JSON/Print reports & audit log diffs; `/api/health` checks PocketBase reachability |

---

## 3. Critical User-Action Traces

### 3.1 Student Daily Log Submission (`POST /api/submit`)
`Browser (/submit)` → `StudentSubmitForm` validates teacher/subject/topic/classCode client-side and reads `abhigyan_device_id` cookie → `POST /api/submit` → IP rate limit (120/min/IP) → `checkAcademyHours()` (Mon–Sat 06:30–21:00 IST) → `getStudentSession() || getAdminSession()` → `submitEntrySchema.safeParse()` → honeypot check → `getTodayIST()` → student active + enrollment check → optional PIN check → 24h multi-student device limit (>=2 other students → 429) → `course` active + `course_settings` + `class_codes` check → `teacher_subjects` + `topics.subject` check → duplicate `(student, topic, class_date)` check (409) → `daily_entry_cap` check (429) → `analyzeMisuseFlags()` → `pb.collection('entries').create(...)` (with TOCTOU unique-index 409 catch) → JSON response → UI success ticket.
- **Finding:** Response message and badge still use `'queued for review'` (`route.ts:337`) and `'Verified & Recorded'` (`student-submit-form.tsx:230`).

### 3.2 Teacher Mark Taught (`teacherEndorseTopicAction`)
`Browser (/teacher)` → `StudentWeeklySchedule.onMarkTaught(slot)` → `teacherEndorseTopicAction(topicId, subjectId, courseId, remarks, timetableId)` → `getFacultySession()` → `teacher_subjects` ownership check → if `timetableId`: fetches `timetables` slot, checks `slot.teacher === teacherId`, `!slot.is_holiday && slot.status !== 'cancelled'`, `sessionDate <= today` → dedup query `teaching_records` → if none, `pb.collection('teaching_records').create(...)` → `logAudit(...)` → `revalidatePath('/teacher', '/student', '/admin', '/dashboard')` → `{ success: true }` → `router.refresh()`.
- **Findings:**
  1. Does **not** overwrite client-supplied `courseId`/`subjectId`/`topicId`/`batch` from the authoritative `timetables` record or verify `slot.subject === subjectId && slot.course === courseId`.
  2. Under concurrent clicks on a topic-free slot (`!topicId`), `sessionNumber = max + 1` plus absence of a DB partial unique index on `timetable_id` allows **duplicate active `teaching_records` for the same `timetable_id`**.
  3. `teacher-data.ts:366-385` still computes `isCompleted` by `completedTodaySubjects.has(t.subject)` (subject-wide fallback), and `teacher/page.tsx:50` & `student/page.tsx:386` filter `completedTimetableIds` to `session_date === today` only (breaking past days in the current week).

### 3.3 Admin Dashboard & Executive Overview (`/admin`, `/dashboard`)
- `/admin` → `requireAccess('admin')` → `getAdminInitialData()` → `AdminPanelClient`.
  - **Finding:** `getAdminInitialData()` paginates `teaching_records` at `(1, 50)` instead of `getFullList()`, silently truncating payroll/activity/reports past 50 records, and omits `timetable_id` & `batch` from `teachingRecordsData`.
- `/dashboard` → `requireAccess('dashboard')` → `getFacultySession()` checked **before** `getAdminSession()` (`auth-guard.ts:130`).
  - **Finding:** If a browser holds both `abg_teacher_session` and `abg_admin_session`, an Admin visiting `/dashboard` is misidentified as `faculty` and redirected to `/teacher` (`dashboard/page.tsx:29-31`).

---

## 4. PocketBase Staging Schema & Integrity Audit (Read-Only)

Inspected all 23 collections on `http://127.0.0.1:8090` (18 application collections + 5 PocketBase internal/auth collections):

| Collection | Records | API Rules (`list/view/create/update/delete`) | Key Indexes & Schema Notes |
|---|---:|---|---|
| `courses` | 1 | All `null` (superuser-only) | `UNIQUE(code)` |
| `course_settings` | 0 | All `null` | `UNIQUE(course)` |
| `teachers` | 2 | All `null` | `UNIQUE(name)`; `pin` optional, `pin_hash` optional |
| `students` | 2 | All `null` | `UNIQUE(roll_no)`, `INDEX(active)`; `pin` optional, `pin_hash` optional |
| `enrollments` | 2 | All `null` | `UNIQUE(student, course)`, `INDEX(course)`, `INDEX(student)`; `batch` optional text |
| `subjects` | 4 | All `null` | `INDEX(course)` |
| `teacher_subjects` | 4 | All `null` | `UNIQUE(teacher, subject)` |
| `topics` | 4 | All `null` | `UNIQUE(subject, seq_no)`, `INDEX(subject)`, `INDEX(target_date)` |
| `timetables` | 8 | All `null` | **No indexes** (`[]`); `teacher/subject/topic` optional (required for holidays); `status` in `scheduled|cancelled|rescheduled` |
| `entries` | 2 | All `null` | `UNIQUE(student, topic, class_date)`; `topic` required |
| `teaching_records` | 2 | All `null` | `UNIQUE(session_id)`, `UNIQUE(teacher, topic, session_date, session_number) WHERE is_voided = 0`; `topic` `required: false`; `timetable_id` text optional; **Missing partial unique index on `timetable_id WHERE is_voided = 0 AND timetable_id != ''`** |
| `class_codes` | 0 | All `null` | `INDEX(course, class_date)` |
| `audit_log` | 184 | All `null` | `INDEX(created)`, `INDEX(action)` |
| `staff` | 1 | All `null` | **No indexes**; has `unpaid_deduction_rate`, `retention_start_month`, `payroll_mode` fields |
| `employee_attendance` | 0 | All `null` | **No indexes** (missing `(staff, attendance_date)` index) |
| `salary_adjustments` | 0 | All `null` | **No indexes** (missing `(staff, month)` index) |
| `payroll_snapshots` | 0 | All `null` | **No indexes** (missing `UNIQUE(staff, month)`) |
| `users` | 0 | `id = @request.auth.id` | PocketBase built-in auth (unused by app) |

### 4.1 Live Data Integrity & QA Reference Verification
- **Orphans & Duplicates Check:** 0 orphan enrollments, 0 orphan subjects, 0 orphan `teacher_subjects`, 0 orphan topics, 0 orphan non-holiday timetables, 0 orphan entries, 0 orphan `teaching_records`, 0 duplicate active `teaching_records` per `timetable_id`.
- **PIN Hygiene Check:** `0` students with non-empty plaintext `pin`; `0` teachers with non-empty plaintext `pin`; 100% have `pin_hash`.
- **Verified QA References (`127.0.0.1:8090`):**
  - Student `QA_STG_STU` (`5r021m33j72n7sb`, `NDA-STG-001`, enrollment `338821775v92vx5`, `batch: "NDA-STG-2026"`, `course: 6e3svmsjlv77919`).
  - Second student `stu1` (`t6i8576l0aik658`, `NDA-01`, enrollment `cfvqbd4kdn1r71y`, `batch: "General"`).
  - Teacher `QA_STG_TEA` (`ndc84e8g230q784`, subjects Biology & History, linked `staff` `0rg0148tc6f7qo7` `per_class` ₹500 `automatic`).
  - Second teacher `tea01` (`18v65r6h3rh7z0l`, subjects Physics & Chemistry).
  - Historical `2026-12-15` timetables (`NDA-STG-2026`, all `<= 15:00` IST — already passed as of `16:58 IST`):
    - `i2d3lovs6fjbkqx` (09:00–10:00 Biology) → completed via `teaching_records` `89e2smc3zc2p011`
    - `luxoodj3v6i3e3m` (10:00–11:00 Biology) → scheduled (unmarked)
    - `gcm79uei80u6mq8` (11:30–12:30 History) → completed via `teaching_records` `fipp113ebj1upwc`
    - `vbg14z9tpy63490` (14:00–15:00 History) → scheduled (unmarked)
  - Existing `2026-12-16` timetables (`batch: ""`): `219dra892i86993`, `0zm4hg19r8e3ziw` (note: `00:30`–`14:00`), `fokk7oi85689911`, `145fl1gqgtz1487`.
  - Existing Student Daily Logs (`entries`, `2026-12-15`): `wc4e3yo4q026r16` (Biology), `st9os8bp4lm65w4` (History).

---

## 5. Business-Rule Gap Analysis (R1–R3)

| ID | Severity | Location | Defect / Gap Description |
|---|---|---|---|
| **BUG-AUD-01** | **Critical** | `src/lib/teacher-data.ts:366-385`, `src/lib/dashboard-data.ts:818-823`, `src/app/teacher/page.tsx:50`, `src/app/student/page.tsx:386` | `teacher-data.ts` computes `isCompleted` by `t.subject` (`completedTodaySubjects`) and `dashboard-data.ts` (`teacherSchedule`) matches by `(session_date, subject, topic)` instead of exact `timetable_id`. Meanwhile `teacher/page.tsx` and `student/page.tsx` restrict `completedTimetableIds` to `session_date === today`, causing earlier days of the current week to lose `Completed` status; `student/page.tsx` also does not suppress slots on dates with an `is_holiday = true` marker. |
| **BUG-AUD-02** | **Critical** | `src/app/actions/auth-actions.ts:305-402`, PocketBase `teaching_records` indexes | `teacherEndorseTopicAction` does not enforce authoritative `course`/`subject`/`topic`/`batch` from the `timetables` slot, has a TOCTOU race under concurrent Mark Taught clicks (both on the same `timetable_id` and on `idx_tr_active_session` across two different topic-free slots on the same day), and PocketBase lacks `UNIQUE(timetable_id) WHERE is_voided = 0 AND COALESCE(timetable_id, '') != ''`. |
| **BUG-AUD-03** | **High** | `src/lib/auth-guard.ts:128-133`, `src/app/dashboard/page.tsx:29-31` | `requireAccess('dashboard')` checks `getFacultySession()` before `getAdminSession()`. Concurrent faculty + admin cookies in one browser block Admin from `/dashboard` and redirect to `/teacher` (and `dashboard/page.tsx:32-157` is unreachable dead code). |
| **BUG-AUD-04** | **High** | `src/lib/admin-data.ts:213, 233-254` | `getAdminInitialData()` truncates `teaching_records` via `.getList(1, 50)` instead of `getFullList()`, omits `timetable_id` and `batch`, and defaults empty topic names to `'Unknown Topic'` instead of `'General Session (No Topic)'`. |
| **BUG-AUD-05** | **High** | `src/app/student/page.tsx:313-328` | `todaysTeachingRecords` ("Classes Conducted Today") filters only by `course`, leaking classes taught for other batches (e.g., `NDA-STG-2026` leaked to `General` batch students). |
| **BUG-AUD-06** | **High** | `src/app/actions/auth-actions.ts:801-848`, `src/app/student/page.tsx:191,710`, `student-submit-form.tsx:230`, `api/submit/route.ts:337`, `api/export/route.ts:58,70-77` | `verifyStudentSubmissionAction` still exists in `auth-actions.ts`; legacy "Verified & Recorded", "queued for review", "submitted for faculty endorsement", and CSV `Teacher Endorsement Status` ("Pending Endorsement"/"Endorsed"/"Rejected") wording remains for ordinary Student Daily Logs; Student portal also lacks separate Student-Reported vs Teacher-Confirmed vs Overall Syllabus summary. |
| **BUG-AUD-07** | **High** | `src/components/teacher/teacher-portal-client.tsx:56-65,117-141,708-813`, `src/components/student/student-pin-modal.tsx`, `student-blocking-pin-change.tsx`, `rate-limit.ts`, `admin-actions.ts:973,1008`, `auth/*`, `admin/*` | Teacher Portal still renders a self-service Change PIN modal wired to `updateTeacherPinAction` (which throws); UI forms and admin reset modals still advertise/validate `4–8 Digit PIN` (`/^\d{4,8}$/`), `6-digit temporary PIN`, `maxLength={8}`, and trivial-PIN bans, contradicting the exact 4-digit PIN policy (`0000`/`1111`/`1234` allowed, Admin-only set/reset). Additionally, `updateTeacherAction` and `updateStudentAction` pass raw records with `pin_hash` into `audit_log`, exposing hashes in `AuditLogViewer`. |
| **BUG-AUD-08** | **High** | `src/app/actions/admin-actions.ts`, `src/components/admin/*`, `src/lib/admin-data.ts` | Several admin mutations still throw unhandled `Error` (masked by Next.js in production builds) instead of returning `{ success: false, error }` via `friendlyWriteError`; `StudentsManager` cannot assign/edit `enrollments.batch` (hardcodes `'General'`); `WeeklyCalendar` lacks optional `topicId` selector; `AdminOverview` `onNavigate` omits `'calendar' | 'salary'`; `SalaryManager` computes `staff` `payableDays` as `daysInMonth - absentDays` (ignoring 1 paid leave/month) and lacks `unpaid_deduction_rate`/`retention_start_month`/`payroll_mode` inputs and snapshot status transitions. |
| **BUG-AUD-09** | **Medium** | `src/components/admin/reports-manager.tsx:154,165,172`, `src/lib/admin-executive-data.ts:281`, `src/components/admin/student-daily-logs.tsx:113,150,249` | `ReportsManager` clamps teacher/batch queries to `<= today` instead of `<= endDate`; `admin-executive-data.ts` `totalLogsSubmitted` ignores `selectedCourseId`; `student-daily-logs.tsx` has `colSpan={7}` on an 8-column table, checks course-level instead of batch-level attendance eligibility, and counts `VIOLATION`/rejected logs as Present. |
| **BUG-AUD-10** | **Medium** | `src/components/teacher/teacher-portal-client.tsx` | Teacher Portal lacks clear Teaching Progress summary (where upcoming != missed and past uncompleted != auto-absence) and Monthly Summary keeping student engagement separate from teaching performance. |
| **BUG-AUD-11** | **Critical** | `src/lib/pb.ts:12,24-31` | `src/lib/pb.ts` falls back to the hardcoded production URL (`https://stracker.abhigyanintelligence.cloud/_/`) when `POCKETBASE_URL` is unset, lacks a runtime fail-closed staging check, and caches `pbInstance`/`authStore` without resetting on auth/network errors after a PocketBase restart. |

---

## 6. OWASP ASVS v5.0.0 Security & PIN-Policy Review

*Note: This is a structured engineering review against relevant OWASP ASVS v5.0.0 controls, not a formal compliance certification.*

| OWASP ASVS Area | Current Control Status | Gaps & Required Hardening |
|---|---|---|
| **V2/V6 Authentication & PIN Policy** | Scrypt (`N=16384, r=8, p=1`) with 16-byte random salt (`pin-hash.ts`); constant-time `safeCompare` (`rate-limit.ts`); plaintext purged on migration; 0 plaintext PINs in staging DB. | Enforce exact 4-digit numeric `/^\d{4}$/` in all UI forms (`maxLength={4}`) & server actions; allow `0000`/`1111`/`1234` and duplicate PINs across users; remove self-service Change PIN modal in Teacher Portal and dead `StudentPinModal` / `StudentBlockingPinChange` components; update `generateTemporaryPin()` so random generation never hits `pin-auth.test.ts` trivial check while manual admin entry accepts `1234`/`0000`/`1111`. |
| **V3 Session Management** | `httpOnly`, `sameSite=lax`, `secure` in prod (`COOKIE_INSECURE !== 'true'`), HMAC-SHA256 signed payload, 30-day TTL, per-role cookie names, in-memory revocation on logout. | Fix `requireAccess('dashboard')` cookie precedence (`getAdminSession()` before `getFacultySession()`) so concurrent Teacher/Admin sessions never leak or hijack `/dashboard`. Document single-instance limitation of in-memory revocation/rate-limit maps. |
| **V4 Access Control & API Rules** | All 17 app collections in PocketBase have `null` (superuser-only) API rules; Next.js routes enforce `requireAccess(...)`. | Fix `teacherEndorseTopicAction` to verify `slot.course === courseId && slot.subject === subjectId` (or derive authoritatively from `timetables`). |
| **V5 Validation & Injection** | Zod validation on `/api/submit`; `friendlyWriteError` on select admin actions. | Replace string-interpolated PocketBase filters (`filter: \`... = "${id}"\``) in auth/submit/write paths with `pb.filter(...)` or strict ID/date regex validation to eliminate filter-injection surface. Add Zod/input validation on admin writes. |
| **V7 Error Handling & Logging** | `audit_log` redacts `pin` and `pin_hash` on auth/PIN resets. | `updateTeacherAction` and `updateStudentAction` pass raw records with `pin_hash` into `audit_log` and `admin-data.ts` forwards them to `AuditLogViewer`; `src/app/error.tsx:42` renders raw `error.message` to end users—sanitize in production; unify admin server actions to return `{ success: false, error }` instead of throwing; fix `logAudit` entity/id when `topicId` is empty. |
| **V14 Configuration & HTTP Headers** | `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Cache-Control: no-store` on protected routes. | Set `poweredByHeader: false` in `next.config.ts`; add `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`, and `Strict-Transport-Security` (when HTTPS/prod). |
| **Staging Isolation Guard** | `.env.local` points to `127.0.0.1:8090`. | No runtime fail-closed guard exists before QA/test mutations; add `assertStagingEnvironment()` verifying `POCKETBASE_URL` resolves strictly to `127.0.0.1:8090` / `localhost:8090`. |

---

## 7. Performance, Concurrency & Maintainability / Dead-Code Inventory

### 7.1 Performance & Concurrency Findings
1. **Duplicate Queries on Page Load:**
   - `src/app/teacher/page.tsx` queries `timetables` twice (inside `getTeacherDashboardData` line 311 and directly at line 44).
   - `src/app/student/page.tsx` queries `teaching_records` twice (`todaysTeachingRecords` line 315 and `trTodayList` line 385) and fetches `subjectsList` then `topicsList` sequentially.
2. **`/api/health` Latency (611ms dev baseline):** Check standalone build latency and avoid redundant `_superusers` auth overhead when `pbInstance.authStore.isValid` is cached.
3. **Uncached Curriculum & Full Scans:** `dashboard-data.ts` fetches all topics across all courses (`getFullList`) without short-TTL caching; `timetables`, `employee_attendance`, `salary_adjustments`, and `payroll_snapshots` lack PocketBase indexes.
4. **SQLite Concurrency & Busy Timeout:** Concurrent `Mark Taught` requests or burst writes to PocketBase SQLite have no application-level per-`timetable_id` lock/idempotency + DB partial unique index (`idx_tr_active_timetable`).
5. **PocketBase Unavailability Recovery:** `getAdminInitialData()`, `getAdminExecutiveDashboardData()`, and `getTeacherDashboardData()` have `.catch()` on *some* queries (`teaching_records`, `timetables`) but **not** on `courses`, `subjects`, `topics`, `students`, `teachers`, `enrollments`—a transient PB outage crashes the route into `error.tsx` instead of a recoverable degraded banner.

### 7.2 Verified Unused / Legacy / Misleading Artifact Inventory
*(All usages verified across `src/` via grep before flagging)*
- **Demonstrably Unused Components (0 active imports):**
  - `src/components/student/student-pin-modal.tsx` (0 imports anywhere in `src/`) — legacy self-service student PIN change modal.
  - `src/components/auth-disabled-banner.tsx` (0 imports anywhere in `src/`) — legacy Phase 1 dev notice.
- **Dead Self-Service PIN Workflow & Legacy Actions (violates R2/R4):**
  - `src/components/student/student-blocking-pin-change.tsx` (only referenced in `student/page.tsx:21,292` under `const mustChangePin = false`).
  - `src/components/teacher/teacher-portal-client.tsx` Change PIN modal (`showPinModal`, `handleUpdatePin`, lines 56–65, 117–141, 708–813) calling `updateTeacherPinAction` which always throws.
  - `_legacyChangeStudentPinDisabled`, `_legacyUpdateTeacherPinActionDisabled`, and `verifyStudentSubmissionAction` (`auth-actions.ts:801-848`) dead/prohibited functions in `src/app/actions/auth-actions.ts`.
  - `src/app/dashboard/page.tsx:32-157` unreachable legacy teacher-view JSX below line 48.
- **Legacy Dependencies / Integrations (Verify Before Touching):**
  - `src/lib/insforge.ts` & `@insforge/sdk` (0 imports in `src/`; carries transitive Zod advisory in `FINAL_PRODUCTION_READINESS_AUDIT.md`, though `.insforge/` and `AGENTS.md` exist in repo—do not remove `.insforge` or break `npm` lockfile unnecessarily unless verified safe; removing unused `src/lib/insforge.ts` or leaving `.insforge` untouched should be evaluated carefully).
  - `src/lib/db.ts` & `pg` — **Actively imported by `src/scripts/legacy_postgres/*`** (documented historical reference scripts). **Preserve** `src/lib/db.ts` and `src/scripts/legacy_postgres/`!
  - `eslint.config.mjs` — misses ignores for `qa-staging/**`, `scripts/**`, `backups/**`, `database/**`, causing `npm run lint` to fail on generated `qa-staging/pb_data/types.d.ts`.

---

## 8. System Design Trade-Offs Summary

### Scope & Scale Estimate
- **Scope:** Single-academy internal web app (~75–300 students, ~10–25 faculty/staff, ~5–15 courses, 3 portals).
- **Workload:** Read-heavy dashboards + bursty classroom submission windows (75+ students on shared NAT Wi-Fi submitting within 1–2 minutes) + low-QPS admin/teacher writes (~1–5 writes/min, peak ~2 concurrent Mark Taught clicks).
- **Storage:** SQLite via PocketBase (~10–50 MB/year including `audit_log` and `entries`).

### Architecture & Decisions Table
| Decision | Solves | Worsens | Change it when… |
|---|---|---|---|
| **Single-node Next.js standalone + local PocketBase/SQLite** | Zero external DB ops, sub-ms local IPC, atomic SQLite partial unique indexes, simple backup/restore | Single-process bottlenecks; in-memory `rate-limit.ts` & token revocation reset on restart | Multi-instance Next.js scaling is needed OR concurrent write contention > 50 writes/sec |
| **Partial unique index `idx_tr_active_timetable` + `is_voided` soft-delete** | Enforces 1 active teaching record per timetable slot atomically in SQLite while preserving voided audit history and topic-free classes | Requires one-time non-destructive index migration on prod & staging PocketBase | Attendance/session model moves to multi-teacher co-teaching per single timetable slot |
| **Role-isolated HMAC stateless cookies (`abg_student_session`, `abg_teacher_session`, `abg_admin_session`)** | Allows testing/operating portals without cross-role cookie overwrite; zero DB lookup per request | Revocation relies on process-local map until TTL; shared `/dashboard` route requires explicit role precedence (`admin` first) | Immediate global session revocation across multiple containers is required (move to Redis/PB sessions) |
| **Server Actions returning `{ success, error }` via `friendlyWriteError`** | Prevents Next.js production error masking (HTTP 500 blank modals) and preserves form input | Slightly more verbose action return typing vs throwing | Adopting a unified RPC/tRPC boundary with typed error codes |

### Failure Modes & Scale Evolution
- **Failure Modes:** (1) PocketBase down/unreachable → currently crashes server components lacking top-level `try/catch`; must degrade gracefully with retry + clear status banner and `/api/health` readiness check. (2) Concurrent duplicate clicks on Mark Taught / Submit → mitigated by DB partial unique indexes + 409/idempotent handling. (3) Shared classroom Wi-Fi NAT → mitigated by separating account failure lockouts (5 attempts) from high IP threshold (100+ in prod).
- **Weakest Point:** Process-local in-memory `rate-limit.ts` / `revokedSignatures` / `submit-data.ts` cache, which silently lose state on server restart and cannot coordinate across multiple Next.js workers — move those maps to Redis (or PocketBase) if horizontal scaling (`replicas > 1`) is ever introduced.
