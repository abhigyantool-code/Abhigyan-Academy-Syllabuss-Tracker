# Production Deployment Runbook — Abhigyan Academy Syllabus Tracker

**Target:** `syllabus360.abhigyanintelligence.cloud` (Coolify + Production PocketBase)  
**Verified Staging Baseline:** Commit `19077fa` on `main`

---

## 1. Pre-Deployment Checks
1. Confirm `npm test` (**205 / 205**) and `npm run build` (**0 TypeScript errors**) pass on `main`.
2. Confirm `.env.local.prod.bak` and staging-only files (`qa-staging/`, `backups/`) are excluded from Git.
3. Verify production environment variables are configured in Coolify (without exposing secrets):
   - `POCKETBASE_URL`
   - `PB_ADMIN_EMAIL`
   - `PB_ADMIN_PASSWORD`
   - `ADMIN_MASTER_PASSWORD`
   - `SESSION_SECRET`
   - `NEXT_PUBLIC_APP_TIMEZONE=Asia/Kolkata`

## 2. Required Production PocketBase Schema Migration
- **Collection:** `teaching_records`
- **Field:** `topic` (relation)
- **Change:** Set **`required: false`** (optional) in Production PocketBase Admin UI (`/_/`).
  - *Why:* Allows teachers to click **Mark Taught** on scheduled classes that do not have an assigned topic.

## 3. Backup & Restore
- **Backup before deploy:**
  - Stop or quiesce writes if needed, then copy `pb_data/data.db` (and `data.db-wal` / `data.db-shm` if present) to a timestamped backup directory.
- **Restore:**
  - Stop PocketBase, replace `pb_data/data.db` with the backup copy, and restart PocketBase.

## 4. Deployment Sequence (Coolify)
1. Ensure latest `main` branch is pushed to GitHub (`abhigyantool-code/Abhigyan-Academy-Syllabuss-Tracker`).
2. In Coolify, trigger **Deploy** for `syllabus360.abhigyanintelligence.cloud`.
3. Apply the `teaching_records.topic` (`required: false`) setting in Production PocketBase.

## 5. Rollback Procedure
- In Coolify, redeploy the previous known-good commit/image.
- Restore `pb_data/data.db` from the pre-deployment backup if any data issue occurred.

## 6. Post-Deployment Smoke Tests
1. `GET /api/health` returns `200 OK`.
2. **Admin (`/admin`):** Log in, open **Student Daily Logs**, **Teacher Activity**, and **Salary & Staff**; verify data loads without console/5xx errors.
3. **Teacher (`/teacher`):** Log in, verify **Today's Classes** and **Recent Student Submissions** (no `Verify` buttons).
4. **Student (`/student`, `/submit`):** Log in, verify **Today's Classes** and **My Classroom Submission History**.
