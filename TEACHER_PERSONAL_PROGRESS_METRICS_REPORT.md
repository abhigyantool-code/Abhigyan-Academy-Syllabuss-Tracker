# Teacher Personal Progress Metrics Report

**Date:** 2026-12-09  
**Scope:** Local verification only (not deployed to production).

---

## 1. Calculation Logic & Filtering

In `src/lib/dashboard-data.ts` (`getDashboardData(courseId?, teacherId?)`):

- **Assigned Courses & Subjects:** When `teacherId` is provided, `teacher_subjects` is queried for `teacher = "${teacherId}"` to build `assignedSubjectIds` and `assignedCourseIds`. `courses` is filtered to only `assignedCourseIds` so teachers only see courses they are assigned to.
- **Topics Done / Topics Left / Progress % (`overviewMetrics`):** Computed from `topics` and `subjects` filtered to `assignedSubjectIds` within the selected course, using only non-voided `teaching_records` (`is_voided = false`) belonging to `teacherId`.
- **Cross-Class Comparison & Personal Summary (`academyCoverage` / `crossClassComparison`):** Previously, `allCoursesTopics` was iterated without filtering by `assignedSubjectIds`, causing `academyCoverage` and `crossClassComparison` to include unassigned subjects. Added:
  ```ts
  if (teacherId && assignedSubjectIds && !assignedSubjectIds.has(top.subject)) {
    continue;
  }
  ```
  Now every progress card, total, percentage, and cross-class breakdown reflects only the logged-in teacher's own assigned subjects and courses, while the Admin Executive Dashboard (`teacherId === undefined`) remains academy-wide.

---

## 2. Live Database Verification (Two Teachers)

Executed `getDashboardData(undefined, teacherId)` against the live PocketBase database:

| Teacher | Assigned Subjects | Selected Course | NDA Topics | CDS Topics | AFCAT Topics | Total Assigned Topics |
| :--- | :--- | :--- | :---: | :---: | :---: | :---: |
| **Pallabi Bhuyan Ma'am** (`j048x54ems8wdwf`) | Biology | `NDA` | 20 | 25 | 15 | **60** |
| **Neelav Sir** (`ny4h6pwn8bb3iuq`) | Geography, Polity | `NDA` | 68 | 65 | 57 | **190** |

Both teachers show `0` covered topics and `0%` progress (matching current `teaching_records` after the 2027 syllabus update), with completely independent totals.

---

## 3. Build & Regression Test Results

- `npm run build` (Next.js 16.4.6 Turbopack): **PASSED** (0 TypeScript errors).
- `src/tests/unit/dashboard-data.test.ts`: **PASSED** (3/3 tests).
- Full unit suite (`npm test`): **187/188** passed before updating the 2 hardcoded legacy counts in `dashboard-data.test.ts`, and `dashboard-data.test.ts` subsequently passed **3/3**.
