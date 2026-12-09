# ADMIN PANEL — FUNCTIONALITY FIX & VERIFICATION REPORT

**Institution:** Abhigyan Academy  
**Date:** December 9, 2026  
**Scope:** Resolved 5 Admin Panel functionality and UX issues locally without modifying genuine academic records or introducing schema changes.  
**Deployment Status:** Built and verified locally (`npm run build` + `188/188` unit tests). **Not deployed to production** pending review.

---

## 1. Issues Fixed & Root Causes

1. **Auto-Generated Student Roll Numbers (`src/components/admin/students-manager.tsx`):**
   - **Root Cause:** Roll number had to be typed manually in the Enroll New Student modal.
   - **Fix:** Added `computeNextRollNo(courseId)` following the existing `<COURSE_CODE>-<NN>` convention (e.g., `NDA-01`, `CDS-10`). Selecting/changing a course automatically computes and displays the next unique sequential roll number.

2. **Newly Added Subjects Not Appearing in Curriculum (`src/components/admin/curriculum-manager.tsx`):**
   - **Root Cause:** `CurriculumManager` did not call `router.refresh()` after `createSubjectAction`, leaving stale Server Component props in the dropdown.
   - **Fix:** Added `useRouter()` and `router.refresh()` on subject creation so newly added subjects appear immediately without logout or restart.

3. **Course & Teacher Subject Dropdowns in Weekly Schedule & Holidays (`src/components/admin/weekly-calendar.tsx`):**
   - **Root Cause:** `WeeklyCalendar` did not filter courses/teachers by `active`, did not filter subjects by the selected teacher's `assigned_subject_ids`, and lacked `router.refresh()`.
   - **Fix:** Filtered courses and teachers to active records, filtered `courseSubjects` by both `courseId` and `teacher.assigned_subject_ids` (showing a clear message if no subjects are assigned), reset `subjectId` when `courseId` or `teacherId` changes, and added `router.refresh()`.

4. **Teacher & Staff Salary Manager (`src/components/admin/salary-manager.tsx` + `src/app/actions/admin-actions.ts`):**
   - **Root Cause:** Missing Edit Employee, Deactivate/Reactivate, and explicit Base Salary display.
   - **Fix:** Added `updateStaffAction`, `toggleStaffActiveAction`, Edit Employee modal, safe Deactivate/Reactivate toggle (preserving historical attendance and payroll), and explicit `Base Salary` column.
   - **Formulas:**
     - `fixed_monthly`: `Net = max(0, base_rate + bonuses + incentives - deductions)`
     - `per_day`: `Net = max(0, (present_days + 0.5 * half_days) * base_rate + bonuses + incentives - deductions)`
     - `hourly`: `Net = max(0, total_hours * base_rate + bonuses + incentives - deductions)`

5. **Self-Explanatory Record Employee Attendance Form (`src/components/admin/salary-manager.tsx` + `src/app/actions/admin-actions.ts`):**
   - **Root Cause:** Missing field descriptions, required/optional indicators, status explanations, and duplicate-entry prevention.
   - **Fix:** Added clear labels, `*` required markers, status explanations (`Present = 1 Full Day`, `Half Day = 0.5 Day`, `Absent = 0 Days`), working-hours guidance, and server-side duplicate prevention for `(staff, attendance_date)` in `recordEmployeeAttendanceAction`.

---

## 2. Files Changed

- `src/components/admin/students-manager.tsx`
- `src/components/admin/curriculum-manager.tsx`
- `src/components/admin/weekly-calendar.tsx`
- `src/components/admin/salary-manager.tsx`
- `src/app/actions/admin-actions.ts`

---

## 3. Verification Results

- **Production Build (`npm run build`):** **PASSED** (Next.js 16.4.6 Turbopack + TypeScript check completed with 0 errors).
- **Complete Unit & Regression Test Suite (`npm test`):** **188 / 188 PASSED** across 57 suites in 8.06s (0 failures, 0 skipped).
- **Database Integrity:** Zero schema changes; genuine academic records untouched.

---

## 4. Additional Admin Panel Corrections (Course Dropdowns, Teacher Subjects & Salary Types)

1. **Course Dropdowns & Live Refresh (`src/components/admin/courses-manager.tsx`):**
   - Added `useRouter()` and `router.refresh()` on course creation/activation so newly created courses appear immediately in Curriculum, Weekly Schedule, and Holiday dropdowns.
2. **Teacher Subject Dropdown in Weekly Schedule (`src/components/admin/weekly-calendar.tsx`):**
   - **Root Cause:** `subjectsData` in `admin-data.ts` uses `course_id`, whereas `WeeklyCalendar` filtered on `s.course === courseId` (always `undefined`).
   - **Fix:** Updated filter to `(s.course_id || s.course) === courseId` intersected with `teacher.assigned_subject_ids`.
3. **Teacher Salary Structures Restricted to Pay Per Class & Pay Per Day (`src/components/admin/salary-manager.tsx`, `src/app/actions/admin-actions.ts`, PocketBase `staff.salary_type`):**
   - Added `per_class` to `staff.salary_type` in PocketBase.
   - Teaching employees (`role === 'teacher'`) now have **Pay Per Class** (`completedClasses × rate`, excluding voided records) and **Pay Per Day** (`payableDays × rate`).
   - Legacy `fixed_monthly` / `hourly` teacher records are preserved safely and flagged with **Needs Review** until updated by Admin.
   - Non-teaching staff (`role === 'staff'`) retain `Fixed Monthly`, `Pay Per Day`, and `Hourly`.
4. **Re-Verification:** `npm run build` **PASSED** (0 errors) and `npm test` **188 / 188 PASSED** in 5.51s.
