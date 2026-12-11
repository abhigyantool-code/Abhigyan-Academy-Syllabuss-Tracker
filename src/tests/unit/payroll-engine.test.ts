import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateEmployeeMonthlyPayroll,
  getDaysInMonth,
  type PayrollStaffInput,
  type PayrollTeachingRecordInput,
} from '../../lib/payroll-engine';

describe('Payroll Engine — 80/20 Retention, Leave & Teacher Auto-Payroll', () => {
  const permStaff: PayrollStaffInput = {
    id: 'stf_1',
    name: 'Ramesh Kumar',
    role: 'staff',
    teacher_id: '',
    phone: '9999999999',
    salary_type: 'fixed_monthly',
    base_rate: 10000,
    active: true,
    unpaid_deduction_rate: 500,
    retention_start_month: '2026-01',
  };

  it('1. Permanent employee ₹10,000 follows 80/20 five-month retention cycle (Months 1-4)', () => {
    for (let m = 1; m <= 4; m++) {
      const month = `2026-0${m}`;
      const res = calculateEmployeeMonthlyPayroll({
        staff: permStaff,
        month,
        attendance: [],
        adjustments: [],
        teachingRecords: [],
      });
      assert.strictEqual(res.cycleMonth, m);
      assert.strictEqual(res.current80Payout, 8000);
      assert.strictEqual(res.current20Retained, 2000);
      assert.strictEqual(res.previousRetentionReleased, 0);
      assert.strictEqual(res.closingRetentionBalance, m * 2000);
      assert.strictEqual(res.netPayable, 8000);
    }
  });

  it('2. Releases ₹8,000 accumulated retention in Month 5 and Month 10', () => {
    const m5 = calculateEmployeeMonthlyPayroll({
      staff: permStaff,
      month: '2026-05',
      attendance: [],
      adjustments: [],
      teachingRecords: [],
    });
    assert.strictEqual(m5.cycleMonth, 5);
    assert.strictEqual(m5.current80Payout, 8000);
    assert.strictEqual(m5.previousRetentionReleased, 8000);
    assert.strictEqual(m5.closingRetentionBalance, 2000); // Month 5's 20% starts next cycle
    assert.strictEqual(m5.netPayable, 16000);

    const m10 = calculateEmployeeMonthlyPayroll({
      staff: permStaff,
      month: '2026-10',
      attendance: [],
      adjustments: [],
      teachingRecords: [],
    });
    assert.strictEqual(m10.cycleMonth, 5);
    assert.strictEqual(m10.previousRetentionReleased, 10000);
    assert.strictEqual(m10.closingRetentionBalance, 2000);
    assert.strictEqual(m10.netPayable, 18000);
  });

  it('3. Applies 1 paid leave and deducts ₹500 per additional unpaid absence', () => {
    const res = calculateEmployeeMonthlyPayroll({
      staff: permStaff,
      month: '2026-01',
      attendance: [
        { id: 'a1', staff_id: 'stf_1', attendance_date: '2026-01-05', status: 'absent', hours_worked: 0, notes: '' },
        { id: 'a2', staff_id: 'stf_1', attendance_date: '2026-01-10', status: 'absent', hours_worked: 0, notes: '' },
        { id: 'a3', staff_id: 'stf_1', attendance_date: '2026-01-15', status: 'absent', hours_worked: 0, notes: '' },
      ],
      adjustments: [],
      teachingRecords: [],
    });
    assert.strictEqual(res.absentDays, 3);
    assert.strictEqual(res.paidLeaveUsed, 1);
    assert.strictEqual(res.unpaidAbsenceDays, 2);
    assert.strictEqual(res.attendanceDeduction, 1000);
    assert.strictEqual(res.attendanceAdjustedSalary, 9000);
    assert.strictEqual(res.current80Payout, 7200);
    assert.strictEqual(res.current20Retained, 1800);
    assert.strictEqual(res.netPayable, 7200);
  });

  it('4. Handles bonuses and deductions separately from retention ledger', () => {
    const res = calculateEmployeeMonthlyPayroll({
      staff: permStaff,
      month: '2026-01',
      attendance: [],
      adjustments: [
        { id: 'adj1', staff_id: 'stf_1', month: '2026-01', type: 'bonus', amount: 1500, reason: 'Incentive' },
        { id: 'adj2', staff_id: 'stf_1', month: '2026-01', type: 'deduction', amount: 300, reason: 'Advance' },
      ],
      teachingRecords: [],
    });
    assert.strictEqual(res.current20Retained, 2000);
    assert.strictEqual(res.bonuses, 1500);
    assert.strictEqual(res.deductions, 300);
    assert.strictEqual(res.netPayable, 8000 + 1500 - 300);
  });

  it('5. Pay Per Day teacher: multiple completed classes on same day = 1 payable day', () => {
    const teacher: PayrollStaffInput = {
      id: 'stf_t1',
      name: 'Neelav Sir',
      role: 'teacher',
      teacher_id: 'tea_1',
      phone: '',
      salary_type: 'per_day',
      base_rate: 1200,
      active: true,
    };
    const records: PayrollTeachingRecordInput[] = [
      { id: 'tr1', teacher_id: 'tea_1', session_date: '2026-12-01', status: 'completed', is_voided: false, timetable_id: 'tt1' },
      { id: 'tr2', teacher_id: 'tea_1', session_date: '2026-12-01', status: 'completed', is_voided: false, timetable_id: 'tt2' },
      { id: 'tr3', teacher_id: 'tea_1', session_date: '2026-12-01', status: 'completed', is_voided: false, timetable_id: 'tt3' },
      { id: 'tr4', teacher_id: 'tea_1', session_date: '2026-12-02', status: 'completed', is_voided: true, timetable_id: 'tt4' }, // voided!
    ];
    const res = calculateEmployeeMonthlyPayroll({
      staff: teacher,
      month: '2026-12',
      attendance: [],
      adjustments: [],
      teachingRecords: records,
      payrollModeOverride: 'automatic',
    });
    assert.strictEqual(res.payableUnits, 1);
    assert.strictEqual(res.baseEarnings, 1200);
    assert.strictEqual(res.netPayable, 1200);
  });

  it('6. Pay Per Class teacher: multiple distinct sessions on same day = multiple payable classes', () => {
    const teacher: PayrollStaffInput = {
      id: 'stf_t2',
      name: 'Swapneel Sir',
      role: 'teacher',
      teacher_id: 'tea_2',
      phone: '',
      salary_type: 'per_class',
      base_rate: 800,
      active: true,
    };
    const records: PayrollTeachingRecordInput[] = [
      { id: 'tr1', teacher_id: 'tea_2', session_date: '2026-12-01', status: 'completed', is_voided: false, timetable_id: 'tt1' },
      { id: 'tr2', teacher_id: 'tea_2', session_date: '2026-12-01', status: 'completed', is_voided: false, timetable_id: 'tt2' },
      { id: 'tr3', teacher_id: 'tea_2', session_date: '2026-12-01', status: 'completed', is_voided: false, timetable_id: 'tt3' },
      { id: 'tr4', teacher_id: 'tea_2', session_date: '2026-12-01', status: 'scheduled', is_voided: false, timetable_id: 'tt4' }, // not completed!
    ];
    const res = calculateEmployeeMonthlyPayroll({
      staff: teacher,
      month: '2026-12',
      attendance: [],
      adjustments: [],
      teachingRecords: records,
      payrollModeOverride: 'automatic',
    });
    assert.strictEqual(res.payableUnits, 3);
    assert.strictEqual(res.baseEarnings, 2400);
    assert.strictEqual(res.netPayable, 2400);
  });

  it('8. Manual Mode: Pay Per Class and Pay Per Day calculate from manualPayableUnits without teachingRecords', () => {
    const teacher: PayrollStaffInput = {
      id: 'stf_t3',
      name: 'Salma Maam',
      role: 'teacher',
      teacher_id: 'tea_3',
      phone: '',
      salary_type: 'per_class',
      base_rate: 750,
      active: true,
      payroll_mode: 'manual',
    };
    const res = calculateEmployeeMonthlyPayroll({
      staff: teacher,
      month: '2026-12',
      attendance: [],
      adjustments: [{ id: 'b1', staff_id: 'stf_t3', month: '2026-12', type: 'bonus', amount: 500, reason: 'Extra' }],
      teachingRecords: [],
      payrollModeOverride: 'manual',
      manualPayableUnits: 12,
    });
    assert.strictEqual(res.dataSource, 'manual');
    assert.strictEqual(res.payableUnits, 12);
    assert.strictEqual(res.baseEarnings, 9000);
    assert.strictEqual(res.netPayable, 9500);
  });

  it('7. Monthly calendar boundaries handle Feb 28/29, 30-day and 31-day months', () => {
    assert.strictEqual(getDaysInMonth('2026-02'), 28);
    assert.strictEqual(getDaysInMonth('2024-02'), 29);
    assert.strictEqual(getDaysInMonth('2026-04'), 30);
    assert.strictEqual(getDaysInMonth('2026-12'), 31);
  });
});
