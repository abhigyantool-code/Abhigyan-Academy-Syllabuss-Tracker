# Syllabus Tracker — Existing System Extraction & Redesign Gap Analysis

**Institution:** Abhigyan Academy  
**Production Frontend:** `https://syllabus360.abhigyanintelligence.cloud`  
**Production Backend:** `https://stracker.abhigyanintelligence.cloud` (PocketBase v0.28.2 / SQLite)  
**Repository:** `/home/ayush/.gemini/antigravity/scratch/syllabus-tracker`  
**Audit Date:** December 8, 2026  
**Scope:** Read-only architectural extraction and gap analysis against the upcoming redesign requirements. No code, UI, or database schemas were modified.

---

## 1. Existing Application Architecture

### 1.1 Technology Stack
- **Frontend & SSR:** Next.js `16.4.6` (App Router, Turbopack), React `19.3.0`, TypeScript `^5`, Tailwind CSS `^4`
- **Icons & Charts:** `lucide-react` (`^1.61.0`), `recharts` (`^3.10.1`)
- **Validation & Dates:** `zod` (`^4.6.7`), `date-fns` (`^4.4.0`), `date-fns-tz` (`^3.2.0` — `Asia/Kolkata` IST)
- **Backend / Database:** PocketBase `v0.28.2` (SQLite `data.db` + `auxiliary.db`) accessed via `pocketbase` JS SDK (`^0.28.2`)
- **Deployment:** Hostinger VPS (Ubuntu), Coolify Docker Standalone Runner, Traefik reverse proxy (HTTPS)
- **Testing:** Node native test runner via `tsx --test` (unit tests), Playwright (`@playwright/test` E2E), live smoke & portal isolation scripts

### 1.2 Directory & File Map
- **Pages & Routes (`src/app/`):**
  - `/` (`page.tsx`): Landing page with live stats and links to Student, Teacher, and Admin portals
  - `/login` (`login/page.tsx`): Legacy/general portal selector
  - `/student/login` (`student/login/page.tsx`) & `/student` (`student/page.tsx`): Student portal & Admin Student Oversight view
  - `/submit` (`submit/page.tsx`): Student daily topic submission form
  - `/teacher/login` (`teacher/login/page.tsx`) & `/teacher` (`teacher/page.tsx`): Faculty login & workspace
  - `/dashboard` (`dashboard/page.tsx`): Executive Syllabus Pacing & Coverage Dashboard (Faculty & Admin)
  - `/admin/login` (`admin/login/page.tsx`) & `/admin` (`admin/page.tsx`): Director Governance Console
- **API Endpoints (`src/app/api/`):**
  - `POST /api/submit` (`api/submit/route.ts`): Authenticated student topic submission with Zod validation, IST operating hours check, anti-spoofing identity lock, duplicate check, and honeypot
  - `GET /api/export` (`api/export/route.ts`): CSV export for entries and progress (Faculty/Admin)
  - `GET /api/health` (`api/health/route.ts`): Container health & PocketBase connectivity check
- **Server Actions (`src/app/actions/`):**
  - `auth-actions.ts`: `studentLoginAction`, `teacherLoginAction`, `adminLoginAction`, `logoutStudentAction`, `logoutTeacherAction`, `logoutAdminAction`, `changeStudentPinAction`, `updateTeacherPinAction`, `teacherEndorseTopicAction`
  - `admin-actions.ts`: CRUD for courses, subjects, topics, teachers, students, enrollments, class codes, review queue actions, `voidTeachingRecordAction`, bulk CSV imports, and BOT cleanup
- **Core Libraries (`src/lib/`):**
  - `pb.ts`: Server-side PocketBase superuser client (`getPbClient`)
  - `session.ts`: HMAC-SHA256 signed HTTP-only cookies (`abg_student_session`, `abg_teacher_session`, `abg_admin_session`) + in-memory token revocation cache
  - `auth-guard.ts`: `requireAccess()` and `evaluateAccess()` role-based route protection
  - `pin-hash.ts`: `scrypt` PIN hashing (`hashPin`, `verifyPinDual`, `markHashAsTemporary`, `isTemporaryPinHash`)
  - `rate-limit.ts`: 3-layer in-memory rate limiting (per-account, shared classroom/CGNAT IP, isolated Admin)
  - `audit.ts`: `logAudit()` writing to `audit_log`
  - `dashboard-data.ts`, `teacher-data.ts`, `admin-data.ts`, `submit-data.ts`: Server-side data aggregators
  - `coverage-calculator.ts`: Topic completion threshold & status computation
  - `date-utils.ts`: IST (`Asia/Kolkata`) date/time helpers
  - `csv-parser.ts`: RFC 4180 CSV parser

---

## 2. Database Structure & Live Record Counts (PocketBase v0.28.2)

All base collections have API rules locked to `null` (HTTP 403 Forbidden to unauthenticated callers; accessed only server-side via Next.js using superuser credentials).

| Collection | Type | Live Count | Key Fields | Indexes |
|---|---|---:|---|---:|
| `courses` | base | 8 | `name*`, `code*`, `sort_order`, `active` | 1 |
| `course_settings` | base | 8 | `course*` (rel), `confirmation_threshold*`, `daily_entry_cap*`, `code_ttl_minutes*`, `require_class_code` | 1 |
| `subjects` | base | 85 | `course*` (rel), `name*`, `sort_order` | 1 |
| `topics` | base | 1,962 | `subject*` (rel), `name*`, `seq_no*`, `target_date`, `notes` | 3 |
| `teachers` | base | 9 | `name*`, `phone`, `pin`, `pin_hash`, `active` | 1 |
| `teacher_subjects` | base | 99 | `teacher*` (rel), `subject*` (rel) | 3 |
| `students` | base | 76 | `roll_no*`, `name*`, `pin`, `pin_hash`, `active` | 2 |
| `enrollments` | base | 76 | `student*` (rel), `course*` (rel), `batch` | 3 |
| `class_codes` | base | 0 | `course*` (rel), `batch`, `class_date*`, `code*`, `valid_from*`, `valid_until*` | 1 |
| `entries` | base | 14 | `course*`, `student*`, `teacher*`, `subject*`, `topic*`, `class_date*`, `status*`, `remarks`, `class_code`, `device_id*`, `flags`, `review_status*` | 8 |
| `teaching_records` | base | 9 | `session_id*`, `session_number*`, `teacher*`, `course*`, `subject*`, `topic*`, `session_date*`, `session_type*`, `status*`, `duration_minutes*`, `batch`, `attendance_count`, `remarks`, `is_voided`, `voided_at`, `voided_by`, `void_reason`, `correction_of`, `version*`, `source*` | 6 |
| `audit_log` | base | 394 | `actor_label*`, `action*`, `entity*`, `entity_id`, `before`, `after` | 2 |
| `users` | auth | 0 | Default PocketBase auth collection (unused) | 2 |

*(Note: Counts include 1 isolated BOT student `BOT-STU-001`, 1 BOT teacher `BOT-TEA-001`, and `TEST_COURSE` with 2 test topics. Genuine baseline: 75 students, 8 teachers, 7 courses, 1,960 topics.)*

---

## 3. Current Features & Workflows

### 3.1 Admin Portal (`/admin`)
- **Authentication:** `ADMIN_MASTER_PASSWORD` via `/admin/login`.
- **Tabs in `AdminPanelClient`:**
  1. **Curriculum Builder:** Manage courses, subjects, topics, bulk CSV import, clone syllabus.
  2. **Courses & Settings:** Toggle course active status; configure confirmation threshold, daily entry cap, class code TTL, and class code requirement.
  3. **Faculty & Allocations:** Create/edit faculty, assign subjects (`teacher_subjects`), reset PINs, monitor `teaching_records`.
  4. **Students & Roster:** Search/filter students, create/edit students, assign course enrollments, reset PINs, bulk import CSV, link to `/student?studentId=...` oversight.
  5. **Class Codes & Board:** Generate time-bound class codes for attendance/submission verification.
  6. **Review Queue:** Approve/reject/clear flagged student `entries`.
  7. **Audit Trail:** View immutable `audit_log` with JSON diff inspection.

### 3.2 Teacher Portal (`/teacher` & `/dashboard`)
- **Workspace (`/teacher`):** View assigned subjects, search topics, mark topics as taught (`teaching_records`), void/correct own teaching records (with >=10-char reason), view recent student submissions, rotate own PIN, export CSV.
- **Executive Dashboard (`/dashboard`):** Course-level and academy-wide syllabus coverage, cross-class comparison, cumulative planned vs. actual chart, faculty scorecard, recent teaching sessions, and syllabus assistant search.

### 3.3 Student Portal (`/student` & `/submit`)
- **Dashboard (`/student`):** View enrolled course(s), syllabus progress summary, recent submission history, and mandatory PIN rotation modal (if `$temp$` flagged).
- **Daily Log (`/submit`):** Cascading dropdowns (Teacher -> Subject -> Topic), status (`covered` / `partial`), optional remarks, IST operating hours enforcement (Mon–Sat, 6:30 AM – 9:00 PM IST), duplicate-per-day protection (`HTTP 409`), and reference ID generation (`ABG-...`).

---

## 4. Redesign Gap Analysis

| Planned Requirement | Status | Existing Support & Exact Gap |
|---|---|---|
| **1. Admin manages students, teachers, staff, courses, batches & weekly timetables** | **Needs Modification / New** | **Exists:** Students, teachers, courses, and `enrollments.batch` exist.<br>**Gap:** No `staff` role/table, no dedicated `batches` management, and **no weekly timetable** collection or fields exist in PocketBase. |
| **2. Admin gets separate Student Daily Logs & Teacher Activity pages** | **Needs Modification** | **Exists:** Data exists in `entries` and `teaching_records` (currently nested inside `/admin` tabs).<br>**Gap:** Needs dedicated `/admin/student-logs` and `/admin/teacher-activity` routes. |
| **3. Student daily log submission determines attendance** | **Needs Modification** | **Exists:** `entries` records `student`, `course`, `class_date`, `topic`.<br>**Gap:** No explicit attendance aggregation view/calculation deriving daily present/absent status from `entries`. |
| **4. Admin marks homework Done or Pending for logged students** | **Cannot Work Without Schema / Convention** | **Gap:** `entries` has `status` (`covered`/`partial`) and `review_status` (`approved`/`pending`/`flagged`/`CLEARED`), but **no `homework_status` field**. Under the strict rule *"do not create, delete, rename or migrate collections or fields"*, this would either require storing homework state in `entries.flags` (JSON) or `entries.remarks`, or adding a field if schema changes are later permitted. |
| **5. Weekly & monthly student and teacher reports with PDF/CSV downloads** | **Needs Modification / New** | **Exists:** `/api/export` supports CSV.<br>**Gap:** No weekly/monthly report generator UI and **no PDF export library** installed. |
| **6. Reports can be shared with parents through registered mobile numbers** | **Cannot Work Without Schema / Integration** | **Gap:** `students` collection has **no `parent_phone` / `mobile` field** (only `roll_no` and `name`). Sharing via WhatsApp/SMS also requires an external messaging provider or `wa.me` deep-link + parent phone storage. |
| **7. Employee salary management (hourly, per-day, fixed monthly + adjustments)** | **Cannot Work Without New Collections** | **Gap:** **Zero salary/payroll collections or fields** exist in PocketBase (`teachers` only has `name`, `phone`, `pin`, `pin_hash`, `active`). |
| **8. Student portal contains only Today's Classes and Daily Log** | **Needs Modification** | **Exists:** `/student` and `/submit` work.<br>**Gap:** Simplify `/student` to show Today's Classes (requires timetable data) + Daily Log (`/submit`), and remove mandatory PIN change if desired. |
| **9. Teacher portal contains daily/weekly schedules and teaching updates** | **Needs Modification** | **Exists:** `/teacher` handles teaching updates (`teaching_records`).<br>**Gap:** No daily/weekly schedule view (depends on timetable data). |

---

## 5. Current Issues & Technical Limitations

1. **Cold `/dashboard` Latency (`AUDIT-03`):** Fetching 1,962 topics dynamically takes ~4–6s on uncached requests.
2. **In-Memory Rate Limiting (`BUG-039`):** Resets on container restart (acceptable for single-container Coolify deployment).
3. **Hardcoded `TEST_COURSE` / BOT Filtering:** Relies on name/code prefixes (`ZZ_TEST`, `BOT-`, `TEST_COURSE`).
4. **Unused `@insforge/sdk`:** Present in `package.json` and `src/lib/insforge.ts` but unused in runtime routes.

---

## 6. Recommended Redesign & Implementation Phases

- **Phase 1 — UI & Navigation Restructuring (Zero Schema Changes):**
  - Separate `/admin/student-logs` and `/admin/teacher-activity` pages reading from `entries` and `teaching_records`.
  - Simplify `/student` to Today's Classes + Daily Log.
  - Derive Student Attendance & Weekly/Monthly CSV/PDF reports from existing `entries` and `teaching_records`.
- **Phase 2 — Schema-Dependent Features (Requires Explicit Approval for New Collections/Fields):**
  - Weekly Timetables (`timetables` collection) to power Today's Classes (Student) and Daily/Weekly Schedules (Teacher).
  - Parent Mobile Numbers (`parent_phone` on `students`) + WhatsApp/PDF report sharing.
  - Homework Tracking (`homework_status` on `entries` or `entries.flags` JSON).
  - Staff & Salary Management (`staff`, `salary_structures`, `salary_adjustments` collections).
