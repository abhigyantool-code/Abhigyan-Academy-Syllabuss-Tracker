# Student Attendance Accuracy & Invalid Teacher Session Fix Report

**Date:** 2026-12-09  
**Scope:** Local verification only (not deployed to production).

---

## 1. Issue 1: Incorrect Student Absent / Missing Log Records

### Root Cause
In `src/components/admin/student-daily-logs.tsx`:
- `isHolidayOrUnscheduled` only checked `timetables` when `selectedCourseId !== 'ALL'`, and even then returned `false` when `courseSchedules.length === 0`.
- `relevantRoster` did not verify whether a student's enrolled course(s) actually had a non-holiday, non-cancelled class scheduled on `selectedDate`.
- As a result, on any date with no scheduled classes, all 77 active enrolled students were marked Absent.

### Exact Correction
- Replaced `isHolidayOrUnscheduled` with `scheduledCourseIds` (`useMemo`), which computes the exact set of `course_id`s that have a non-holiday, non-cancelled class scheduled on `selectedDate` (accounting for Sundays, future dates, global holidays, and course-specific holidays).
- Set `attendanceNotApplicable = isSunday || isFutureDate || scheduledCourseIds.size === 0 || (selectedCourseId !== 'ALL' && !scheduledCourseIds.has(selectedCourseId))`.
- Updated `relevantRoster` to return `[]` when `attendanceNotApplicable` is true, exclude BOT/test accounts (`ZZ_`, `BOT-`), exclude inactive students and students enrolled after `selectedDate`, and include only students enrolled in at least one course in `scheduledCourseIds`.
- Updated the empty-state message in the Missing Log / Absent table to display: `"No classes scheduled for this date. Student attendance is not applicable."` when `attendanceNotApplicable` is true.

---

## 2. Issue 2: Invalid / Removed Teacher Login Sessions

### Root Cause
- `getFacultySession()` only verified the signed cookie without checking the live `teachers` collection in PocketBase.
- When a removed or deactivated teacher's browser still held a valid signed cookie, `/teacher/page.tsx` redirected to `/teacher/login` (because `getTeacherDashboardData` returned `null`), while `/teacher/login/page.tsx` saw `session.role === 'faculty'` and redirected back to `/teacher`, causing an infinite redirect loop / blank Rendering state.

### Exact Correction
- **`src/lib/pb.ts`:** Added `validateActiveTeacher(teacherId: string): Promise<boolean>` which queries `teachers.getOne(teacherId)` and returns `true` only if the record exists and `active === true`.
- **`src/app/teacher/page.tsx`:** Validates `await validateActiveTeacher(session.teacherId)`; if `false`, redirects to `/teacher/login?error=account_inactive`.
- **`src/app/dashboard/page.tsx`:** When accessed by faculty (`scopedTeacherId`), validates `await validateActiveTeacher(scopedTeacherId)`; if `false`, redirects to `/teacher/login?error=account_inactive`.
- **`src/app/teacher/login/page.tsx`:** Only redirects to `/teacher` if `await validateActiveTeacher(session.teacherId)` is `true`, breaking the redirect loop. Displays `"Your faculty account is no longer active or could not be verified. Please contact the administrator."` when `?error=account_inactive` is present.

---

## 3. Verification Results

- **`npm run build` (Next.js 16.4.6 Turbopack):** **PASSED** (0 TypeScript errors).
- **Live DB `validateActiveTeacher` Check:**
  - `validateActiveTeacher('j048x54ems8wdwf')` (Pallabi Bhuyan Ma'am, active): `true`
  - `validateActiveTeacher('n9jzoo6nup8caqb')` (deleted teacher): `false`
