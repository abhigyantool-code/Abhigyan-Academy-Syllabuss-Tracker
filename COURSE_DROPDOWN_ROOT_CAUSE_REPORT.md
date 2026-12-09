# Course Dropdown Root Cause & Fix Report

**Date:** 2026-12-09  
**Scope:** Local verification only (not deployed to production).

---

## 1. Actual Root Cause

`createCourseAction` in `src/app/actions/admin-actions.ts` already persisted new courses to both `courses` (with `active: true`) and `course_settings`, logged `CREATE_COURSE` to `audit_log`, and called `revalidatePath('/admin')`, `revalidatePath('/dashboard')`, `invalidateSubmitFormDataCache()`, and `revalidatePath('/submit')`.

However, `CoursesManager` (`src/components/admin/courses-manager.tsx`) did **not** call `router.refresh()` after creating, updating, or toggling a course's active status. Because `AdminPanelClient` passes server-fetched `initialData.courses` down to `Curriculum for Course`, `Weekly Schedule`, and `Holiday` dropdowns, switching tabs within the Admin Panel without a full page reload or `router.refresh()` kept stale `initialData.courses` props in client memory—so newly created courses were missing from those dropdowns until a manual browser refresh.

---

## 2. Database Collection & Fields Involved

- **Collection:** `courses` (and companion `course_settings` created by `createCourseAction`)
- **Fields:** `id`, `name`, `code`, `description`, `active`
- **Data Loader:** `getAdminInitialData()` in `src/lib/admin-data.ts` fetches `courses` and `subjects` (`course_id: s.course`).

---

## 3. Files Changed & Exact Correction

- **`src/components/admin/courses-manager.tsx`**
  - Imported `useRouter` from `next/navigation` and initialized `const router = useRouter()`.
  - Added `router.refresh()` in `handleCreateCourse`, `handleUpdateCourse`, and `handleToggleActive` so Next.js re-fetches `getAdminInitialData()` and updates `initialData.courses` across all Admin Panel tabs (including **Curriculum for Course**, **Add Weekly Schedule**, and **Add Holiday**) immediately without requiring a logout or manual reload.

---

## 4. Verification Results

### A. Live Database Verification (`getAdminInitialData()`)
Executed a verification script against the PocketBase backend creating a temporary course (`ZZ_TEST_COURSE_TMP`, code `ZZTMP`, `active: true`), calling `getAdminInitialData()`, and asserting its presence in `.courses`:
- **Result:** `VERIFIED: Newly created course found in getAdminInitialData().courses` (`id: 'yjivozv3oz8nvel'`, `totalCourses: 9`).
- **Cleanup:** Temporary course `yjivozv3oz8nvel` was deleted in `finally`, leaving all existing courses, subjects, syllabus topics, and enrollments intact.

### B. Production Build & Automated Test Suite
- `npm run build` (Next.js 16.4.6 Turbopack): **PASSED** (0 TypeScript errors).
- `npm test`: **PASSED** (**188 / 188** tests across 57 suites in 10.55s).
