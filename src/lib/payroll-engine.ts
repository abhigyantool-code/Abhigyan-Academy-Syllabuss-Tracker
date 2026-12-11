export interface PayrollStaffInput {
  id: string;
  name: string;
  role: 'teacher' | 'staff';
  teacher_id: string;
  phone: string;
  salary_type: 'hourly' | 'per_day' | 'fixed_monthly' | 'per_class';
  base_rate: number;
  active: boolean;
  /** Optional configured deduction per additional unpaid absence day (beyond 1 paid leave/month) */
  unpaid_deduction_rate?: number;
  /** First eligible payroll month (YYYY-MM) for 80/20 retention cycle */
  retention_start_month?: string;
  /** Teacher payroll mode: manual (immediate) or automatic (Syllabus Tracker) */
  payroll_mode?: 'manual' | 'automatic';
}

export interface PayrollAttendanceInput {
  id: string;
  staff_id: string;
  attendance_date: string;
  status: 'present' | 'absent' | 'half_day';
  hours_worked: number;
  notes: string;
}

export interface PayrollAdjustmentInput {
  id: string;
  staff_id: string;
  month: string;
  type: 'bonus' | 'deduction' | 'incentive';
  amount: number;
  reason: string;
}

export interface PayrollTeachingRecordInput {
  id: string;
  teacher_id: string;
  session_date: string;
  status: string;
  is_voided: boolean;
  timetable_id?: string;
  course_id?: string;
  subject_id?: string;
}

export interface RetentionLedgerEntry {
  month: string;
  cycleMonth: number; // 1..5
  attendanceAdjustedSalary: number;
  current80Payout: number;
  current20Retained: number;
  previousRetentionReleased: number;
  closingRetentionBalance: number;
}

export interface EmployeeMonthlyPayroll {
  staffId: string;
  name: string;
  role: 'teacher' | 'staff';
  salaryType: string;
  baseRate: number;
  month: string;
  daysInMonth: number;
  // Attendance / Teaching units
  presentDays: number;
  absentDays: number;
  paidLeaveUsed: number;
  unpaidAbsenceDays: number;
  payableUnits: number; // days or classes
  // Earnings & Deductions
  baseEarnings: number;
  attendanceDeduction: number;
  attendanceAdjustedSalary: number;
  bonuses: number;
  deductions: number;
  // 80/20 Retention (for fixed_monthly)
  cycleMonth: number;
  current80Payout: number;
  current20Retained: number;
  previousRetentionReleased: number;
  closingRetentionBalance: number;
  // Final
  dataSource: 'manual' | 'automatic';
  netPayable: number;
  retentionLedger: RetentionLedgerEntry[];
}

export function getDaysInMonth(month: string): number {
  const [y, m] = month.split('-').map(Number);
  if (!y || !m) return 30;
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

export function getMonthDiff(startMonth: string, targetMonth: string): number {
  const [sy, sm] = startMonth.split('-').map(Number);
  const [ty, tm] = targetMonth.split('-').map(Number);
  if (!sy || !sm || !ty || !tm) return 0;
  return (ty - sy) * 12 + (tm - sm);
}

export function addMonths(month: string, offset: number): string {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + offset, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

export function calculateEmployeeMonthlyPayroll(params: {
  staff: PayrollStaffInput;
  month: string;
  attendance: PayrollAttendanceInput[];
  adjustments: PayrollAdjustmentInput[];
  teachingRecords: PayrollTeachingRecordInput[];
  payrollModeOverride?: 'manual' | 'automatic';
  manualPayableUnits?: number;
}): EmployeeMonthlyPayroll {
  const {
    staff,
    month,
    attendance,
    adjustments,
    teachingRecords,
    payrollModeOverride,
    manualPayableUnits,
  } = params;
  const daysInMonth = getDaysInMonth(month);

  const monthAtt = attendance.filter(
    (a) => a.staff_id === staff.id && a.attendance_date.startsWith(month)
  );
  const monthAdj = adjustments.filter(
    (a) => a.staff_id === staff.id && a.month === month
  );

  const bonuses = monthAdj
    .filter((a) => a.type === 'bonus' || a.type === 'incentive')
    .reduce((sum, a) => sum + Number(a.amount || 0), 0);
  const deductions = monthAdj
    .filter((a) => a.type === 'deduction')
    .reduce((sum, a) => sum + Number(a.amount || 0), 0);

  const presentDays = monthAtt.filter((a) => a.status === 'present').length;
  const absentDays = monthAtt.filter((a) => a.status === 'absent').length;

  // Teacher calculation: Manual Mode OR Automatic Mode (from non-voided completed teaching_records)
  if (staff.role === 'teacher' && (staff.salary_type === 'per_day' || staff.salary_type === 'per_class')) {
    const mode: 'manual' | 'automatic' = payrollModeOverride || staff.payroll_mode || 'manual';
    let payableUnits = 0;

    if (mode === 'manual') {
      payableUnits = Math.max(0, Number(manualPayableUnits ?? 0));
    } else {
      const validRecords = teachingRecords.filter(
        (r) =>
          r.teacher_id === staff.teacher_id &&
          !r.is_voided &&
          r.status === 'completed' &&
          r.session_date.startsWith(month)
      );

      if (staff.salary_type === 'per_day') {
        const distinctDates = new Set(validRecords.map((r) => r.session_date));
        payableUnits = distinctDates.size;
      } else {
        const distinctSessions = new Set(
          validRecords.map((r) => (r.timetable_id ? `${r.session_date}:${r.timetable_id}` : r.id))
        );
        payableUnits = distinctSessions.size;
      }
    }

    const baseEarnings = payableUnits * staff.base_rate;
    const netPayable = Math.max(0, baseEarnings + bonuses - deductions);

    return {
      staffId: staff.id,
      name: staff.name,
      role: staff.role,
      salaryType: staff.salary_type,
      baseRate: staff.base_rate,
      month,
      daysInMonth,
      presentDays,
      absentDays,
      paidLeaveUsed: 0,
      unpaidAbsenceDays: 0,
      payableUnits,
      baseEarnings,
      attendanceDeduction: 0,
      attendanceAdjustedSalary: baseEarnings,
      bonuses,
      deductions,
      cycleMonth: 0,
      current80Payout: baseEarnings,
      current20Retained: 0,
      previousRetentionReleased: 0,
      closingRetentionBalance: 0,
      dataSource: mode,
      netPayable,
      retentionLedger: [],
    };
  }

  // Permanent Staff: Fixed Monthly + 1 Paid Leave + 80/20 Five-Month Retention Cycle
  const paidLeaveUsed = Math.min(1, absentDays);
  const unpaidAbsenceDays = Math.max(0, absentDays - 1);
  const perDayDeduction =
    staff.unpaid_deduction_rate !== undefined
      ? staff.unpaid_deduction_rate
      : Math.round(staff.base_rate / daysInMonth);
  const attendanceDeduction = unpaidAbsenceDays * perDayDeduction;
  const attendanceAdjustedSalary = Math.max(0, staff.base_rate - attendanceDeduction);

  const startMonth = staff.retention_start_month || month;
  const totalMonths = Math.max(0, getMonthDiff(startMonth, month));

  let runningBalance = 0;
  const ledger: RetentionLedgerEntry[] = [];

  for (let i = 0; i <= totalMonths; i++) {
    const mStr = addMonths(startMonth, i);
    const cycleMonth = (i % 5) + 1; // 1..5
    // For historical months before target month, use base_rate; for target month, use attendanceAdjustedSalary
    const sal = i === totalMonths ? attendanceAdjustedSalary : staff.base_rate;
    const payout80 = Math.round(sal * 0.8);
    const retained20 = sal - payout80;

    let released = 0;
    if (cycleMonth === 5) {
      released = runningBalance;
      runningBalance = retained20; // Current month's 20% begins next cycle
    } else {
      runningBalance += retained20;
    }

    ledger.push({
      month: mStr,
      cycleMonth,
      attendanceAdjustedSalary: sal,
      current80Payout: payout80,
      current20Retained: retained20,
      previousRetentionReleased: released,
      closingRetentionBalance: runningBalance,
    });
  }

  const currentEntry = ledger[ledger.length - 1];
  const netPayable = Math.max(
    0,
    currentEntry.current80Payout + currentEntry.previousRetentionReleased + bonuses - deductions
  );

  return {
    staffId: staff.id,
    name: staff.name,
    role: staff.role,
    salaryType: staff.salary_type,
    baseRate: staff.base_rate,
    month,
    daysInMonth,
    presentDays,
    absentDays,
    paidLeaveUsed,
    unpaidAbsenceDays,
    payableUnits: Math.max(0, daysInMonth - unpaidAbsenceDays),
    baseEarnings: staff.base_rate,
    attendanceDeduction,
    attendanceAdjustedSalary,
    bonuses,
    deductions,
    cycleMonth: currentEntry.cycleMonth,
    current80Payout: currentEntry.current80Payout,
    current20Retained: currentEntry.current20Retained,
    previousRetentionReleased: currentEntry.previousRetentionReleased,
    closingRetentionBalance: currentEntry.closingRetentionBalance,
    dataSource: 'manual',
    netPayable,
    retentionLedger: ledger,
  };
}
