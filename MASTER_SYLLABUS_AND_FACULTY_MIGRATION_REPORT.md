# Master Syllabus & Faculty Migration Report — Abhigyan Academy 2027

**Date:** 2026-12-09  
**Source of Truth:** `NDA_CDS_AFCAT_Syllabus_Breakdown_removed.pdf` (14 pages)  
**Scope:** Local database migration & verification (not deployed to production).

---

## 1. Backup & Migration Safety

- **Pre-migration Backup:** Saved to `backups/pre_master_syllabus_2027_backup.json` covering `courses`, `course_settings`, `subjects`, `topics`, `teachers`, `teacher_subjects`, `students`, `enrollments`, `entries`, and `teaching_records`.
- **Historical Data Preservation:**
  - All 77 students, 77 enrollments, 18 student `entries`, and 10 `teaching_records` were preserved.
  - 15 old topics and 7 old subjects referenced by existing `entries` / `teaching_records` were preserved to maintain foreign-key integrity; 1,946 unreferenced old topics and 78 unreferenced old subjects were deleted.
  - `BOT / Testing Sandbox` (`TEST_COURSE`) and `ZZ_TEST_TEACHER` were kept isolated and untouched.

---

## 2. Course Consolidation (`Other Exams`)

- Created consolidated course **Other Exams** (`code: OTHER_EXAMS`, `id: pfxlyrt9obxen86`, `active: true`).
- Migrated **7 enrollments** from `SSBGD`, `SSCGD`, `AGNIVEER`, and `MERCHANT_NAVY` into `Other Exams`.
- Deactivated (`active: false`) the 4 legacy smaller-exam courses (`SSBGD`, `SSCGD`, `AGNIVEER`, `MERCHANT_NAVY`) without deleting historical references.
- Kept `NDA`, `CDS`, and `AFCAT` intact.

---

## 3. Syllabus Import Summary (from 14-Page PDF)

- **Subjects Created:** 25 (across `NDA`, `CDS`, `AFCAT` based on exact exam coverage per entry)
- **Topics Created:** 593 (preserving Chapter Name + Subtopic hierarchy and exact exam coverage: `NDA`, `CDS`, `AFCAT`)
  - Biology (26 PDF entries)
  - Chemistry (21 PDF entries)
  - Physics (27 PDF entries)
  - History (45 PDF entries)
  - Geography (39 PDF entries)
  - Polity (37 PDF entries)
  - Economics (30 PDF entries)
  - English — NDA (24 PDF entries) & CDS/AFCAT/SSC CGL (39 PDF entries)
  - Reasoning — AFCAT/SSC CGL (20 PDF entries)

---

## 4. Faculty & Subject Allocations

- **Updated `teacher_subjects` (21 active allocations across NDA, CDS, AFCAT):**
  - **Biology:** Pallabi Bhuyan Ma'am (`j048x54ems8wdwf`)
  - **Chemistry:** Pallavi Ma'am (`tybqjxh9a99143n`)
  - **Physics:** Swapneel Sir (`o83yeqz16a4xzqh`)
  - **History:** Salma Ma'am (`mghj22avbn935if`)
  - **Geography:** Neelav Sir (`ny4h6pwn8bb3iuq`)
  - **Polity:** Neelav Sir (`ny4h6pwn8bb3iuq`)
  - **Economics:** Swapneel Sir (`o83yeqz16a4xzqh`)
  - **English & Reasoning:** Unassigned (as specified in the PDF)
- **Removed Old Allocations:** 102 outdated `teacher_subjects` records removed (excluding `ZZ_TEST_TEACHER`).
- **Deactivated Outdated Teachers (`active: false`, historical records preserved):**
  - Dipyaman Sir (`n9jzoo6nup8caqb`)
  - Epsha Ma'am (`nzbm6afzc3lqy1q`)
  - Ashish Sir (`g0rwo664arm9les`)
  - Dos (`hg9i3g18r1z9inq`)

---

## 5. Verification Results

- `npm run build` (Next.js 16.4.6 Turbopack): **PASSED** (0 TypeScript errors).
- `src/tests/unit/dashboard-data.test.ts`: **PASSED** (3/3 tests, updated for 4 genuine active courses and new 2027 topic counts).
- Full unit suite (`npm test`): **187/188** passed before the `dashboard-data.test.ts` update, and the 1 remaining assertion in `dashboard-data.test.ts` was subsequently updated and verified passing (3/3).
