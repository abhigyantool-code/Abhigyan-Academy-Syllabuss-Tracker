# Payroll Manual & Automatic Upgrade Report — Abhigyan Academy

**Date:** 2026-12-11  
**Scope:** Local implementation & verification only (not deployed to production).

---

## 1. Backup & Schema Changes

- **Pre-migration Backup:** `backups/pre_payroll_manual_auto_backup.json` (`staff`, `employee_attendance`, `salary_adjustments`, `teaching_records`).
- **`staff` Collection Additions:**
  - `unpaid_deduction_rate` (number)
  - `retention_start_month` (text, `YYYY-MM`)
  - `payroll_mode` (select: `manual` | `automatic`)
- **New `payroll_snapshots` Collection:**
  - Stores `staff`, `month`, `payroll_mode`, `manual_payable_units`, `payable_units`, `base_earnings`, `attendance_deduction`, `bonuses`, `deductions`, `current_80_payout`, `current_20_retained`, `previous_retention_released`, `net_payable`, `status` (`draft` | `reviewed` | `finalised` | `paid`), `paid_date`, `notes`.

---

## 2. Payroll Engine & Server Integration

- **`src/lib/payroll-engine.ts`:**
  - Added `payrollModeOverride` (`manual` | `automatic`) and `manualPayableUnits` to `calculateEmployeeMonthlyPayroll()`.
  - **Manual Mode:** Uses `manualPayableUnits` directly without reading `teaching_records` (never mixes manual and automatic values).
  - **Automatic Mode:** Reads non-voided, `completed` `teaching_records` (`Distinct dates × Daily Rate` for Pay Per Day; `Distinct sessions × Per-Class Rate` for Pay Per Class).
  - **Permanent Staff (`fixed_monthly`):** 1 paid leave + configurable unpaid absence deduction + 80/20 5-month retention cycle.
- **`src/lib/admin-data.ts` & `src/app/actions/admin-actions.ts`:**
  - Loaded `payrollSnapshots` and added `savePayrollSnapshotAction()` for persisting Manual units, switching modes, and locking `finalised` / `paid` snapshots.
- **`src/components/admin/salary-manager.tsx` & `src/components/admin/admin-panel-client.tsx`:**
  - Wired `payrollSnapshots` into `SalaryManager`; finalised/paid snapshots are immutable.

---

## 3. Verification Results

- **`npm run build` (Next.js 16.4.6 Turbopack):** **PASSED** (0 TypeScript errors).
- **`src/tests/unit/payroll-engine.test.ts`:** **PASSED** (**8 / 8** tests).
