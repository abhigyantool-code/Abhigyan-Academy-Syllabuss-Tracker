# Admin Academy-Wide Executive Dashboard Report

**Date:** 2026-12-09  
**Scope:** Local verification only (not deployed to production).

---

## 1. Role-Based Dashboard Architecture

`/dashboard` (`src/app/dashboard/page.tsx`) now renders two distinct experiences based on the authenticated user's role:
- **Admin (`access.user?.role !== 'faculty'`):** Calls `getAdminExecutiveDashboardData(courseId)` (`src/lib/admin-executive-data.ts`) and renders `<AdminExecutiveDashboard />` (`src/components/dashboard/admin-executive-dashboard.tsx`).
- **Teacher (`access.user?.role === 'faculty'`):** Validates `validateActiveTeacher(scopedTeacherId)`, calls `getDashboardData(courseId, scopedTeacherId)`, and renders the Personal Teacher Executive Dashboard unchanged.

---

## 2. Admin Executive Dashboard Features & KPI Rules

- **Institutional KPI Cards:** Active Students, Active Faculty, Syllabus Coverage (completed / total / remaining), Teaching Sessions & Hours (non-voided `teaching_records` only).
- **Course Filter:** `ALL` (Academy-Wide) or any active genuine course (`NDA`, `CDS`, `AFCAT`, `OTHER_EXAMS`).
- **Academy Schedule Today:** Scheduled, Completed, and Pending classes + scheduled vs completed hours in IST.
- **Student Attendance Today:** Uses the strict eligibility rules (active non-BOT students enrolled in courses with a non-holiday, non-cancelled class scheduled today). Displays `"No classes scheduled for today. Student attendance is not applicable."` when no classes are scheduled.
- **Course-Wise Syllabus Progress Table:** Enrolled students, subjects, total/completed/remaining topics, coverage %, and completed sessions per course.
- **Faculty Performance & Teaching Activity Table:** Assigned subjects, completed sessions, teaching hours, and today's done/scheduled classes per active faculty member.

---

## 3. Live Verification Results

- **`npm run build` (Next.js 16.4.6 Turbopack):** **PASSED** (0 TypeScript errors).
- **Live DB `getAdminExecutiveDashboardData()` Check:**
  - `totalActiveStudents: 77`, `totalActiveTeachers: 6`, `totalActiveCourses: 4`, `totalSubjects: 32`, `totalTopics: 608`, `coveredTopics: 1`, `remainingTopics: 607`, `overallCoveragePct: 0.2%`
  - `Course Progress`: `AFCAT` (160 topics, 3 students), `CDS` (232 topics, 32 students), `NDA` (216 topics, 35 students), `OTHER_EXAMS` (0 topics, 7 students)
  - `Attendance`: `isNonOperatingDay: true`, `eligibleStudents: 0`, `presentStudents: 0`, `absentStudents: 0`
