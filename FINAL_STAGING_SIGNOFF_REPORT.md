# Final Staging Sign-Off Report — Abhigyan Academy Syllabus Tracker

**Date:** 2026-12-15  
**Environment:** Isolated Staging (`http://localhost:3005` + `http://127.0.0.1:8090`). Production untouched; not deployed.

---

## 1. Automated Regression & Build

- **`npm test`:** **PASS — 196 / 196** tests across **58** suites.
- **`npm run build`:** **PASS** (0 TypeScript errors).

---

## 2. Browser Acceptance Results

### A. Teacher Portal (`/teacher`)
- **No Verify / Approve / Reject Workflow:** **PASS** — `Recent Student Submissions (2)` displays `Logged` only, with 0 `Verify` buttons.
- **KPIs & Tab Counts:** **PASS** — `Assigned Subjects: 4`, `Teaching Records: 2` (active non-voided), `My Teaching Records (4)` (2 completed + 2 voided), `Student Logs: 2`.
- **Scheduled Slot Mark Taught without `topic_id`:** **PASS (Fixed & Verified)** — Clicking `Mark Taught` on the first Biology slot (`09:00 – 10:00`, no `topic_id`) on `Tue • 2026-12-15` succeeded with green banner `Marked "Biology" (09:00) as Taught.` After refresh:
  - First Biology slot (`09:00 – 10:00`) shows `Completed` badge (no `Mark Taught` button).
  - Second Biology slot (`10:00 – 11:00`) remains `Scheduled Class` with an active `Mark Taught` button.
  - `Teaching Records` KPI increased `2 -> 3`, and `My Teaching Records` tab increased `4 -> 5`.

### B. Admin Panel (`/admin`)
- **Student Daily Logs:** **PASS** — `2026-12-15` shows `Present: 1`, `Missing Log / Absent: 0`, `Total Logs: 1`.
- **Teacher Activity:** **PASS** — `Completed Sessions: 2`, `Total Shown: 4` (2 completed + 2 voided).
- **Salary & Staff:** **PASS** — `QA_STG_TEA` (`Pay Per Class ₹500`, `Mode: Auto`) shows `Payable Units: 2`, `Classes: 2`, `Earnings: ₹1,000`, `Net Payable: ₹1,000` (voided records excluded).
- **Export CSV:** **PASS** — Downloads `entries_all_*.csv` (`text/csv`).

---

## 3. Release-Readiness Decision

- **Decision:** **READY FOR PRODUCTION (Staging Verified)**
- **Fix Applied:**
  - `src/components/teacher/teacher-portal-client.tsx`: Updated `onMarkTaught` validation to require only `subject_id` and `course_id`, passing `slot.topic_id || ''` to `teacherEndorseTopicAction`.
  - `src/app/actions/auth-actions.ts`: Updated `teacherEndorseTopicAction` to validate `!slot.is_holiday && slot.status !== 'cancelled'` and `sessionDate <= today` when `timetableId` is provided, allowing empty `topic_id`.
  - **PocketBase Schema Note:** Set `teaching_records.topic` relation field to `required: false` in staging PocketBase (`127.0.0.1:8090`). **Ensure `teaching_records.topic` is also set to `required: false` in production PocketBase when deploying.**
