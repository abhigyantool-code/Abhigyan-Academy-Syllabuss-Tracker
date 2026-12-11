# Payroll System Redesign Report — Abhigyan Academy

**Date:** 2026-12-10  
**Scope:** Local implementation & verification only (not deployed to production).

---

## 1. Backup & Scope Protection

- **Pre-migration Backup:** `backups/pre_payroll_redesign_backup.json` (`staff`: 6, `employee_attendance`: 3, `salary_adjustments`: 7, `teaching_records`: 3).
- **Zero Unrelated Changes:** Student Portal, Teacher Portal, Syllabus/Curriculum, Courses/Enrollments, Executive Dashboards, and Timetable functionality were not modified.

---

## 2. Payroll Engine Architecture (`src/lib/payroll-engine.ts`)

### A. Permanent Staff (`fixed_monthly`) — 80/20 Five-Month Retention & Leave
- **Paid Leave:** 1 paid leave day per calendar month (does not reduce salary).
- **Unpaid Absences:** Additional absences (`Math.max(0, absentDays - 1)`) deduct `unpaid_deduction_rate` per day (defaulting to `Math.round(base_rate / daysInMonth)` if not configured).
- **80/20 Retention Cycle (5-Month Cycle):**
  - `current80Payout = Math.round(attendanceAdjustedSalary * 0.8)`
  - `current20Retained = attendanceAdjustedSalary - current80Payout`
  - Months 1–4: `previousRetentionReleased = 0`, `closingRetentionBalance` accumulates `current20Retained`.
  - Month 5 (and every 5th month): `previousRetentionReleased` releases the accumulated balance from the prior months, and `current20Retained` begins the next 5-month cycle.
  - Bonuses and deductions are applied separately to `netPayable` without altering the retention ledger.

### B. Teachers (`per_day` & `per_class`) — Automatic from `teaching_records`
- Counts only non-voided (`is_voided = false`), `completed` teaching records in the selected `YYYY-MM` month.
- **Pay Per Day:** `Distinct dates (session_date) × Daily Rate`
- **Pay Per Class:** `Distinct sessions (session_date:timetable_id) × Per-Class Rate`

### C. UI Integration (`src/components/admin/salary-manager.tsx`)
- Wired `calculateEmployeeMonthlyPayroll` into `SalaryManager` (`payrollRows`), preserving all existing employee management, attendance recording, adjustments, and export controls.

---

## 3. Verification Results

- **`npm run build` (Next.js 16.4.6 Turbopack):** **PASSED** (0 TypeScript errors).
- **`src/tests/unit/payroll-engine.test.ts`:** **PASSED** (**7 / 7** tests):
  1. Permanent employee ₹10,000 80/20 five-month retention cycle (Months 1–4)
  2. Retention release in Month 5 (₹8,000) and Month 10 (₹10,000)
  3. 1 paid leave + ₹500/day additional unpaid absence deduction
  4. Bonuses & deductions handled separately from retention ledger
  5. Pay Per Day teacher (multiple completed classes on same day = 1 payable day, voided excluded)
  6. Pay Per Class teacher (multiple distinct sessions on same day = multiple payable classes, scheduled excluded)
  7. Monthly calendar boundaries (Feb 28/29, 30-day, 31-day months)
