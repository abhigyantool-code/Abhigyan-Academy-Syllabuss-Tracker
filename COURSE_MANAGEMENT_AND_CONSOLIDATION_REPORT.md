# Course Management & Consolidation Report

**Date:** 2026-12-09  
**Scope:** Local verification only (not deployed to production).

---

## 1. Add Course Functionality

- **Location:** Admin Panel → **Courses & Syllabus** → **Courses & Settings** (`src/components/admin/courses-manager.tsx`).
- **Capabilities:**
  - **Add Course** button opens the **Create New Course** modal (`createCourseAction` in `src/app/actions/admin-actions.ts`).
  - Persists to `courses` and `course_settings` in PocketBase, logs `CREATE_COURSE` in `audit_log`, and calls `revalidatePath('/admin')`, `revalidatePath('/dashboard')`, `invalidateSubmitFormDataCache()`, `revalidatePath('/submit')`, and `router.refresh()`.
  - Supports editing course details (`updateCourseAction`) and toggling active status (`toggleCourseActiveAction`).

---

## 2. Consolidation of Other Exams & Curriculum Dropdown Fix

- **Root Cause:** Although `SSBGD`, `SSCGD`, `AGNIVEER`, and `MERCHANT_NAVY` were deactivated (`active: false`) and their 7 enrollments migrated to **Other Exams** (`OTHER_EXAMS`, `id: pfxlyrt9obxen86`), `CurriculumManager` (`src/components/admin/curriculum-manager.tsx`) rendered `courses.map(...)` without filtering out inactive courses.
- **Fix Applied:**
  - Added `active?: boolean` to `CourseItem` in `src/components/admin/curriculum-manager.tsx`.
  - Updated the **Curriculum for Course** `<select>` to `courses.filter((c) => c.active !== false).map(...)`.
- **Final Active Course List:**
  1. `National Defence Academy (NDA)`
  2. `Combined Defence Services (CDS)`
  3. `Air Force Common Admission Test (AFCAT)`
  4. `Other Exams (OTHER_EXAMS)`
  *(Plus `BOT / Testing Sandbox (TEST_COURSE)` isolated for testing.)*

---

## 3. Verification

- **`npm run build` (Next.js 16.4.6 Turbopack):** **PASSED** (0 TypeScript errors).
- **Pre-migration Backup:** `backups/pre_master_syllabus_2027_backup.json` preserved.
