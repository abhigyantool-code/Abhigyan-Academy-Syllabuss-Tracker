'use client';

import React, { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  createStaffAction,
  updateStaffAction,
  toggleStaffActiveAction,
  deleteStaffAction,
  recordEmployeeAttendanceAction,
  addSalaryAdjustmentAction,
  savePayrollSnapshotAction,
  updatePayrollSnapshotStatusAction,
} from '@/app/actions/admin-actions';
import {
  Wallet,
  Plus,
  Download,
  CalendarCheck,
  Edit2,
  Power,
  Trash2,
  AlertCircle,
  Layers,
  CheckCircle2,
} from 'lucide-react';
import { calculateEmployeeMonthlyPayroll } from '@/lib/payroll-engine';

interface StaffItem {
  id: string;
  name: string;
  role: 'teacher' | 'staff';
  teacher_id: string;
  phone: string;
  salary_type: 'hourly' | 'per_day' | 'fixed_monthly' | 'per_class';
  base_rate: number;
  active: boolean;
  unpaid_deduction_rate?: number;
  retention_start_month?: string;
  payroll_mode?: 'manual' | 'automatic';
}

const SALARY_LABELS: Record<string, string> = {
  per_class: 'Pay Per Class',
  per_day: 'Pay Per Day',
  fixed_monthly: 'Fixed Monthly',
  hourly: 'Hourly',
};

const SNAPSHOT_STATUS_BADGE: Record<string, string> = {
  draft: 'bg-slate-800 text-slate-300 border-slate-700',
  reviewed: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
  finalised: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30',
  paid: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
};

interface EmpAttendanceItem {
  id: string;
  staff_id: string;
  attendance_date: string;
  status: 'present' | 'absent' | 'half_day';
  hours_worked: number;
  notes: string;
}

interface SalaryAdjustmentItem {
  id: string;
  staff_id: string;
  month: string;
  type: 'bonus' | 'deduction' | 'incentive';
  amount: number;
  reason: string;
}

interface TeachingRecordItem {
  id: string;
  session_date: string;
  status: string;
  is_voided: boolean;
  teacher_id: string;
  course_code: string;
  timetable_id?: string;
}

interface PayrollSnapshotItem {
  id: string;
  staff_id: string;
  month: string;
  payroll_mode: 'manual' | 'automatic';
  manual_payable_units: number;
  payable_units: number;
  base_earnings: number;
  attendance_deduction: number;
  bonuses: number;
  deductions: number;
  current_80_payout: number;
  current_20_retained: number;
  previous_retention_released: number;
  net_payable: number;
  status: 'draft' | 'reviewed' | 'finalised' | 'paid';
  paid_date: string;
  notes: string;
}

interface SalaryManagerProps {
  today: string;
  staff: StaffItem[];
  teachers: Array<{ id: string; name: string }>;
  attendance: EmpAttendanceItem[];
  adjustments: SalaryAdjustmentItem[];
  teachingRecords: TeachingRecordItem[];
  payrollSnapshots?: PayrollSnapshotItem[];
}

export function SalaryManager({
  today,
  staff,
  teachers,
  attendance,
  adjustments,
  teachingRecords,
  payrollSnapshots = [],
}: SalaryManagerProps) {
  const router = useRouter();
  const [selectedMonth, setSelectedMonth] = useState(today.slice(0, 7));
  const [salaryTab, setSalaryTab] = useState<'teachers' | 'staff'>('teachers');
  const [manualUnitsDraft, setManualUnitsDraft] = useState<Record<string, string>>({});
  const [showAddStaff, setShowAddStaff] = useState(false);
  const [editingStaff, setEditingStaff] = useState<StaffItem | null>(null);
  const [showAttModal, setShowAttModal] = useState(false);
  const [showAdjModal, setShowAdjModal] = useState(false);
  const [ledgerStaffId, setLedgerStaffId] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ text: string; type: 'success' | 'error' } | null>(null);
  const [modalError, setModalError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Add staff form
  const [name, setName] = useState('');
  const [role, setRole] = useState<'teacher' | 'staff'>('teacher');
  const [teacherId, setTeacherId] = useState('');
  const [phone, setPhone] = useState('');
  const [salaryType, setSalaryType] = useState<'hourly' | 'per_day' | 'fixed_monthly' | 'per_class'>('per_class');
  const [baseRate, setBaseRate] = useState('500');
  const [unpaidDeductionRate, setUnpaidDeductionRate] = useState('');
  const [retentionStartMonth, setRetentionStartMonth] = useState(today.slice(0, 7));
  const [payrollMode, setPayrollMode] = useState<'manual' | 'automatic'>('manual');

  // Attendance form
  const [attStaffId, setAttStaffId] = useState(staff[0]?.id || '');
  const [attDate, setAttDate] = useState(today);
  const [attStatus, setAttStatus] = useState<'present' | 'absent' | 'half_day'>('present');
  const [hoursWorked, setHoursWorked] = useState('4');
  const [attNotes, setAttNotes] = useState('');

  // Adjustment form
  const [adjStaffId, setAdjStaffId] = useState(staff[0]?.id || '');
  const [adjType, setAdjType] = useState<'bonus' | 'deduction' | 'incentive'>('bonus');
  const [adjAmount, setAdjAmount] = useState('1000');
  const [adjReason, setAdjReason] = useState('');

  const payrollRows = useMemo(() => {
    return staff.map((emp) => {
      const monthAtt = attendance.filter(
        (a) => a.staff_id === emp.id && a.attendance_date.startsWith(selectedMonth)
      );
      const totalHours = monthAtt.reduce((sum, a) => sum + (a.hours_worked || 0), 0);

      const needsReview =
        emp.role === 'teacher' &&
        (emp.salary_type === 'fixed_monthly' || emp.salary_type === 'hourly');

      const snapshot = payrollSnapshots.find(
        (snap) => snap.staff_id === emp.id && snap.month === selectedMonth
      );
      const isLocked = snapshot?.status === 'finalised' || snapshot?.status === 'paid';

      const payroll = calculateEmployeeMonthlyPayroll({
        staff: emp,
        month: selectedMonth,
        attendance,
        adjustments,
        teachingRecords,
        payrollModeOverride: snapshot?.payroll_mode,
        manualPayableUnits: snapshot?.manual_payable_units,
      });

      const basePay = needsReview ? 0 : isLocked ? snapshot.base_earnings : payroll.baseEarnings;
      const attendanceDeduction = isLocked
        ? snapshot.attendance_deduction
        : payroll.attendanceDeduction;
      const adjustmentDeductions = isLocked ? snapshot.deductions : payroll.deductions;
      const bonuses = isLocked ? snapshot.bonuses : payroll.bonuses;
      const current80Payout = isLocked ? snapshot.current_80_payout : payroll.current80Payout;
      const current20Retained = isLocked ? snapshot.current_20_retained : payroll.current20Retained;
      const previousRetentionReleased = isLocked
        ? snapshot.previous_retention_released
        : payroll.previousRetentionReleased;
      const netPay = needsReview ? 0 : isLocked ? snapshot.net_payable : payroll.netPayable;
      const payableDays = isLocked ? snapshot.payable_units : payroll.payableUnits;

      return {
        ...emp,
        payableDays,
        totalHours,
        completedClasses: isLocked ? snapshot.payable_units : payroll.payableUnits,
        needsReview,
        basePay,
        attendanceDeduction,
        adjustmentDeductions,
        bonuses,
        current80Payout,
        current20Retained,
        previousRetentionReleased,
        netPay,
        payroll,
        snapshot,
        isLocked,
      };
    });
  }, [staff, attendance, adjustments, teachingRecords, selectedMonth, payrollSnapshots]);

  const ledgerRow = useMemo(
    () => payrollRows.find((r) => r.id === ledgerStaffId) || null,
    [payrollRows, ledgerStaffId]
  );

  const handleStatusTransition = async (
    row: (typeof payrollRows)[number],
    nextStatus: 'draft' | 'reviewed' | 'finalised' | 'paid'
  ) => {
    setBusyId(row.id);
    try {
      const res = await updatePayrollSnapshotStatusAction({
        staffId: row.id,
        month: selectedMonth,
        status: nextStatus,
        fallbackSnapshot: {
          payrollMode: row.payroll.dataSource,
          manualPayableUnits: row.snapshot?.manual_payable_units ?? row.completedClasses,
          payableUnits: row.payableDays,
          baseEarnings: row.basePay,
          attendanceDeduction: row.attendanceDeduction,
          bonuses: row.bonuses,
          deductions: row.adjustmentDeductions,
          current80Payout: row.current80Payout,
          current20Retained: row.current20Retained,
          previousRetentionReleased: row.previousRetentionReleased,
          netPayable: row.netPay,
        },
      });
      if (!res.success) {
        setMsg({ text: res.error, type: 'error' });
        return;
      }
      router.refresh();
      setMsg({
        text: `Payroll record for ${row.name} (${selectedMonth}) marked as ${nextStatus.toUpperCase()} (administrative status only).`,
        type: 'success',
      });
    } catch (err: any) {
      setMsg({ text: err?.message || 'Failed to update payroll snapshot status.', type: 'error' });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      {msg && (
        <div
          className={`p-3 rounded-lg text-xs font-semibold flex items-center justify-between ${
            msg.type === 'success'
              ? 'bg-emerald-500/15 border border-emerald-500/30 text-emerald-400'
              : 'bg-rose-500/15 border border-rose-500/30 text-rose-400'
          }`}
        >
          <span>{msg.text}</span>
          <button onClick={() => setMsg(null)}>&times;</button>
        </div>
      )}

      <div className="bg-slate-900/80 border border-slate-800 p-4 rounded-xl flex flex-wrap items-center justify-between gap-4">
        <div>
          <h3 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">
            <Wallet className="w-4 h-4 text-emerald-400" />
            <span>Teacher &amp; Staff Salary Management</span>
          </h3>
          <p className="text-xs text-slate-400">
            Teachers: Per-Class / Per-Day (Manual or Auto from Teaching Records). Permanent Staff: Fixed Monthly with 1 paid leave/month &amp; 80/20 5-month retention cycle.
          </p>
          <p className="text-[11px] text-amber-300/90 mt-1">
            Snapshot statuses (Draft &rarr; Reviewed &rarr; Finalised &rarr; Paid) are administrative records only; no monetary payout is executed by this system.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 print:hidden">
          <input
            type="month"
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-1.5 text-xs text-white"
          />
          <button
            onClick={() => {
              setModalError(null);
              setShowAddStaff(true);
            }}
            className="flex items-center gap-1 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold px-3 py-1.5 rounded-lg"
          >
            <Plus className="w-3.5 h-3.5" /> Add Staff
          </button>
          <button
            onClick={() => {
              setModalError(null);
              if (!attStaffId && staff[0]?.id) setAttStaffId(staff[0].id);
              setShowAttModal(true);
            }}
            className="flex items-center gap-1 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold px-3 py-1.5 rounded-lg"
          >
            <CalendarCheck className="w-3.5 h-3.5 text-emerald-400" /> Record Attendance
          </button>
          <button
            onClick={() => {
              setModalError(null);
              if (!adjStaffId && staff[0]?.id) setAdjStaffId(staff[0].id);
              setShowAdjModal(true);
            }}
            className="flex items-center gap-1 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold px-3 py-1.5 rounded-lg"
          >
            + Adjustment
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="flex items-center gap-1 bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 border border-emerald-500/30 text-xs font-semibold px-3 py-1.5 rounded-lg"
          >
            <Download className="w-3.5 h-3.5" /> Export PDF
          </button>
        </div>
      </div>

      <div className="flex items-center gap-2 print:hidden">
        <button
          type="button"
          onClick={() => setSalaryTab('teachers')}
          className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
            salaryTab === 'teachers'
              ? 'bg-indigo-600 text-white'
              : 'bg-slate-900 text-slate-400 hover:text-white border border-slate-800'
          }`}
        >
          Teachers ({payrollRows.filter((r) => r.role === 'teacher').length})
        </button>
        <button
          type="button"
          onClick={() => setSalaryTab('staff')}
          className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
            salaryTab === 'staff'
              ? 'bg-indigo-600 text-white'
              : 'bg-slate-900 text-slate-400 hover:text-white border border-slate-800'
          }`}
        >
          Permanent Staff ({payrollRows.filter((r) => r.role === 'staff').length})
        </button>
      </div>

      <div className="border border-slate-800 rounded-xl overflow-x-auto bg-slate-950">
        <table className="w-full text-left border-collapse text-xs">
          <thead className="bg-slate-900/90 border-b border-slate-800 text-slate-400 uppercase text-[10.5px]">
            <tr>
              <th className="py-2.5 px-3 border-r border-slate-800/80">Employee</th>
              <th className="py-2.5 px-3 border-r border-slate-800/80">Structure &amp; Rate</th>
              {salaryTab === 'teachers' ? (
                <>
                  <th className="py-2.5 px-3 text-center border-r border-slate-800/80">Payable Units</th>
                  <th className="py-2.5 px-3 text-center border-r border-slate-800/80">Units</th>
                </>
              ) : (
                <>
                  <th className="py-2.5 px-3 text-center border-r border-slate-800/80">Payable Days &amp; Leave</th>
                  <th className="py-2.5 px-3 text-right border-r border-slate-800/80">80/20 Retention Cycle</th>
                </>
              )}
              <th className="py-2.5 px-3 text-right border-r border-slate-800/80">
                {salaryTab === 'teachers' ? 'Earnings' : 'Base & Att. Ded.'}
              </th>
              <th className="py-2.5 px-3 text-right border-r border-slate-800/80">Adj. (Bonus / Ded.)</th>
              <th className="py-2.5 px-3 text-right border-r border-slate-800/80">Net Payable</th>
              <th className="py-2.5 px-3 text-center border-r border-slate-800/80">Snapshot Record</th>
              <th className="py-2.5 px-3 text-right print:hidden">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/60">
            {payrollRows.filter((r) => (salaryTab === 'teachers' ? r.role === 'teacher' : r.role === 'staff')).length === 0 ? (
              <tr>
                <td colSpan={9} className="py-6 text-center text-slate-500">
                  No {salaryTab === 'teachers' ? 'teachers' : 'permanent staff'} added to payroll yet.
                </td>
              </tr>
            ) : (
              payrollRows
                .filter((r) => (salaryTab === 'teachers' ? r.role === 'teacher' : r.role === 'staff'))
                .map((r) => {
                  const snapStatus = r.snapshot?.status;
                  return (
                    <tr key={r.id} className={`hover:bg-slate-900/60 text-slate-300 ${!r.active ? 'opacity-60' : ''}`}>
                      <td className="py-2 px-3 border-r border-slate-800/60">
                        <span className="font-semibold text-white block">{r.name}</span>
                        <span className="text-[10px] uppercase font-mono text-slate-400">
                          {r.role} &bull; {r.active ? 'Active' : 'Inactive'}
                        </span>
                      </td>
                      <td className="py-2 px-3 border-r border-slate-800/60">
                        <span className="font-medium text-slate-200 block">
                          {SALARY_LABELS[r.salary_type] || r.salary_type} (₹{r.base_rate.toLocaleString('en-IN')})
                        </span>
                        {r.role === 'staff' && r.salary_type === 'fixed_monthly' && (
                          <span className="text-[10px] text-slate-400 font-mono block mt-0.5">
                            Start: {r.retention_start_month || selectedMonth}
                            {r.unpaid_deduction_rate !== undefined ? ` • Unpaid Ded: ₹${r.unpaid_deduction_rate}/d` : ''}
                          </span>
                        )}
                        {r.needsReview && (
                          <span className="inline-block mt-0.5 px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30">
                            Needs Review (Update to Per Class / Per Day)
                          </span>
                        )}
                      </td>

                      {r.role === 'teacher' ? (
                        <>
                          <td className="py-2 px-3 text-center font-mono border-r border-slate-800/60">
                            <div className="flex flex-col items-center gap-1">
                              <div className="flex items-center gap-1">
                                <input
                                  type="number"
                                  min={0}
                                  disabled={r.isLocked || r.payroll.dataSource === 'automatic'}
                                  value={
                                    manualUnitsDraft[r.id] !== undefined
                                      ? manualUnitsDraft[r.id]
                                      : String(r.completedClasses)
                                  }
                                  onChange={(e) =>
                                    setManualUnitsDraft((prev) => ({ ...prev, [r.id]: e.target.value }))
                                  }
                                  className="w-14 bg-slate-900 border border-slate-700 rounded px-1.5 py-0.5 text-center text-white text-xs disabled:opacity-50"
                                />
                                {!r.isLocked && r.payroll.dataSource === 'manual' && (
                                  <button
                                    type="button"
                                    disabled={busyId === r.id}
                                    onClick={async () => {
                                      setBusyId(r.id);
                                      try {
                                        const units = Number(manualUnitsDraft[r.id] ?? r.completedClasses) || 0;
                                        const res = await savePayrollSnapshotAction({
                                          staffId: r.id,
                                          month: selectedMonth,
                                          payrollMode: 'manual',
                                          manualPayableUnits: units,
                                          payableUnits: units,
                                          baseEarnings: units * r.base_rate,
                                          attendanceDeduction: 0,
                                          bonuses: r.bonuses,
                                          deductions: r.adjustmentDeductions,
                                          current80Payout: units * r.base_rate,
                                          current20Retained: 0,
                                          previousRetentionReleased: 0,
                                          netPayable: Math.max(0, units * r.base_rate + r.bonuses - r.adjustmentDeductions),
                                          status: r.snapshot?.status || 'draft',
                                        });
                                        if (!res.success) {
                                          setMsg({ text: res.error, type: 'error' });
                                          return;
                                        }
                                        router.refresh();
                                        setMsg({
                                          text: `Saved ${units} ${r.salary_type === 'per_day' ? 'days' : 'classes'} for ${r.name}.`,
                                          type: 'success',
                                        });
                                      } finally {
                                        setBusyId(null);
                                      }
                                    }}
                                    className="px-1.5 py-0.5 rounded bg-indigo-600 hover:bg-indigo-500 text-white text-[10px] font-bold disabled:opacity-50"
                                  >
                                    Save
                                  </button>
                                )}
                              </div>
                              <button
                                type="button"
                                disabled={r.isLocked || busyId === r.id}
                                onClick={async () => {
                                  setBusyId(r.id);
                                  try {
                                    const nextMode = r.payroll.dataSource === 'manual' ? 'automatic' : 'manual';
                                    const nextPayroll = calculateEmployeeMonthlyPayroll({
                                      staff: r,
                                      month: selectedMonth,
                                      attendance,
                                      adjustments,
                                      teachingRecords,
                                      payrollModeOverride: nextMode,
                                      manualPayableUnits: r.snapshot?.manual_payable_units || 0,
                                    });
                                    const res = await savePayrollSnapshotAction({
                                      staffId: r.id,
                                      month: selectedMonth,
                                      payrollMode: nextMode,
                                      manualPayableUnits: r.snapshot?.manual_payable_units || 0,
                                      payableUnits: nextPayroll.payableUnits,
                                      baseEarnings: nextPayroll.baseEarnings,
                                      attendanceDeduction: 0,
                                      bonuses: nextPayroll.bonuses,
                                      deductions: nextPayroll.deductions,
                                      current80Payout: nextPayroll.baseEarnings,
                                      current20Retained: 0,
                                      previousRetentionReleased: 0,
                                      netPayable: nextPayroll.netPayable,
                                      status: r.snapshot?.status || 'draft',
                                    });
                                    if (!res.success) {
                                      setMsg({ text: res.error, type: 'error' });
                                      return;
                                    }
                                    router.refresh();
                                    setMsg({
                                      text: `${r.name} switched to ${nextMode} mode for ${selectedMonth}.`,
                                      type: 'success',
                                    });
                                  } finally {
                                    setBusyId(null);
                                  }
                                }}
                                className="text-[10px] underline text-slate-400 hover:text-white disabled:opacity-50"
                              >
                                Mode: {r.payroll.dataSource === 'manual' ? 'Manual' : 'Auto'}
                              </button>
                            </div>
                          </td>
                          <td className="py-2 px-3 text-center font-mono text-indigo-300 border-r border-slate-800/60">
                            {r.completedClasses}
                          </td>
                        </>
                      ) : (
                        <>
                          <td className="py-2 px-3 text-center font-mono border-r border-slate-800/60">
                            <span className="font-semibold text-white block">
                              {r.payableDays}d / {r.payroll.daysInMonth}d
                            </span>
                            <span className="text-[10px] text-slate-400 block">
                              Paid Leave: {r.payroll.paidLeaveUsed}d &bull; Unpaid Abs: {r.payroll.unpaidAbsenceDays}d
                            </span>
                            {r.totalHours > 0 && (
                              <span className="text-[10px] text-slate-500 block">{r.totalHours}h logged</span>
                            )}
                          </td>
                          <td className="py-2 px-3 text-right font-mono border-r border-slate-800/60">
                            {r.salary_type === 'fixed_monthly' ? (
                              <div className="space-y-0.5">
                                <div className="text-[11px] text-sky-300 font-semibold">
                                  Cycle Mo {r.payroll.cycleMonth}/5
                                </div>
                                <div className="text-[10px] text-slate-300">
                                  80% Pay: ₹{r.current80Payout.toLocaleString('en-IN')}
                                </div>
                                <div className="text-[10px] text-amber-300">
                                  20% Ret: ₹{r.current20Retained.toLocaleString('en-IN')}
                                </div>
                                {r.previousRetentionReleased > 0 && (
                                  <div className="text-[10px] text-emerald-400 font-bold">
                                    5th-Mo Release: +₹{r.previousRetentionReleased.toLocaleString('en-IN')}
                                  </div>
                                )}
                                <button
                                  type="button"
                                  onClick={() => setLedgerStaffId(r.id)}
                                  className="inline-flex items-center gap-1 text-[10px] text-indigo-400 hover:text-indigo-300 underline"
                                >
                                  <Layers className="w-2.5 h-2.5" />
                                  Bal: ₹{r.payroll.closingRetentionBalance.toLocaleString('en-IN')}
                                </button>
                              </div>
                            ) : (
                              <span className="text-slate-500">—</span>
                            )}
                          </td>
                        </>
                      )}

                      <td className="py-2 px-3 text-right font-mono border-r border-slate-800/60">
                        <span className="block">₹{r.basePay.toLocaleString('en-IN')}</span>
                        {r.role === 'staff' && r.attendanceDeduction > 0 && (
                          <span className="text-[10px] text-rose-400 block">
                            Att. Ded: -₹{r.attendanceDeduction.toLocaleString('en-IN')}
                          </span>
                        )}
                      </td>
                      <td className="py-2 px-3 text-right font-mono border-r border-slate-800/60">
                        <span className="text-emerald-400">+₹{r.bonuses.toLocaleString('en-IN')}</span> /{' '}
                        <span className="text-rose-400">-₹{r.adjustmentDeductions.toLocaleString('en-IN')}</span>
                      </td>
                      <td className="py-2 px-3 text-right font-mono font-bold text-white border-r border-slate-800/60">
                        {r.needsReview ? (
                          <span className="text-amber-300 text-[11px]">Review Required</span>
                        ) : (
                          `₹${r.netPay.toLocaleString('en-IN')}`
                        )}
                      </td>
                      <td className="py-2 px-3 text-center border-r border-slate-800/60">
                        <div className="flex flex-col items-center gap-1">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${
                              snapStatus
                                ? SNAPSHOT_STATUS_BADGE[snapStatus] || SNAPSHOT_STATUS_BADGE.draft
                                : 'bg-slate-900 text-slate-500 border-slate-800'
                            }`}
                          >
                            {snapStatus ? (snapStatus === 'paid' ? 'Paid (Record)' : snapStatus) : 'Not Saved'}
                          </span>
                          {!r.needsReview && (
                            <div className="flex flex-wrap justify-center gap-1 print:hidden">
                              {(!snapStatus || snapStatus === 'draft') && (
                                <button
                                  type="button"
                                  disabled={busyId === r.id}
                                  onClick={() =>
                                    handleStatusTransition(r, snapStatus === 'draft' ? 'reviewed' : 'draft')
                                  }
                                  className="px-1.5 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-[10px] text-slate-200 disabled:opacity-50"
                                >
                                  {snapStatus === 'draft' ? 'Review' : 'Save Draft'}
                                </button>
                              )}
                              {snapStatus === 'reviewed' && (
                                <button
                                  type="button"
                                  disabled={busyId === r.id}
                                  onClick={() => handleStatusTransition(r, 'finalised')}
                                  className="px-1.5 py-0.5 rounded bg-indigo-600/30 hover:bg-indigo-600/50 text-[10px] text-indigo-200 border border-indigo-500/30 disabled:opacity-50"
                                >
                                  Finalise
                                </button>
                              )}
                              {snapStatus === 'finalised' && (
                                <button
                                  type="button"
                                  disabled={busyId === r.id}
                                  onClick={() => handleStatusTransition(r, 'paid')}
                                  className="px-1.5 py-0.5 rounded bg-emerald-600/30 hover:bg-emerald-600/50 text-[10px] text-emerald-200 border border-emerald-500/30 disabled:opacity-50"
                                >
                                  Record Paid
                                </button>
                              )}
                              {snapStatus === 'paid' && r.snapshot?.paid_date && (
                                <span className="text-[9.5px] font-mono text-emerald-400">
                                  {r.snapshot.paid_date}
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      </td>
                      <td className="py-2 px-3 text-right whitespace-nowrap print:hidden">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            onClick={() => {
                              setModalError(null);
                              setEditingStaff({ ...r });
                            }}
                            title="Edit Employee & Salary"
                            className="p-1 rounded hover:bg-slate-800 text-slate-400 hover:text-white"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={async () => {
                              const res = await toggleStaffActiveAction(r.id, !r.active);
                              if (!res.success) {
                                setMsg({ text: res.error, type: 'error' });
                                return;
                              }
                              router.refresh();
                              setMsg({
                                text: `${r.name} ${r.active ? 'deactivated' : 'reactivated'}.`,
                                type: 'success',
                              });
                            }}
                            title={r.active ? 'Deactivate Employee' : 'Reactivate Employee'}
                            className={`p-1 rounded hover:bg-slate-800 ${
                              r.active ? 'text-amber-400' : 'text-emerald-400'
                            }`}
                          >
                            <Power className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={async () => {
                              if (!confirm(`Permanently remove ${r.name} and their salary/attendance entries?`)) return;
                              const res = await deleteStaffAction(r.id);
                              if (!res.success) {
                                setMsg({ text: res.error, type: 'error' });
                                return;
                              }
                              router.refresh();
                              setMsg({
                                text: `${r.name} permanently removed.`,
                                type: 'success',
                              });
                            }}
                            title="Permanently Remove"
                            className="p-1 rounded hover:bg-rose-950/60 text-rose-400 hover:text-rose-300"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
            )}
          </tbody>
        </table>
      </div>

      {/* Retention Ledger Modal */}
      {ledgerRow && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-xl max-w-2xl w-full p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div>
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  80/20 Five-Month Retention Ledger — {ledgerRow.name}
                </h3>
                <p className="text-xs text-slate-400">
                  Start Month: {ledgerRow.retention_start_month || selectedMonth} &bull; Through: {selectedMonth}
                </p>
              </div>
              <button onClick={() => setLedgerStaffId(null)} className="text-slate-400 hover:text-white text-lg">
                &times;
              </button>
            </div>
            <div className="border border-slate-800 rounded-lg overflow-x-auto bg-slate-950 max-h-72">
              <table className="w-full text-left text-xs border-collapse font-mono">
                <thead className="bg-slate-900 text-slate-400 uppercase text-[10px] border-b border-slate-800">
                  <tr>
                    <th className="py-2 px-3">Month</th>
                    <th className="py-2 px-3 text-center">Cycle</th>
                    <th className="py-2 px-3 text-right">Adj. Salary</th>
                    <th className="py-2 px-3 text-right">80% Payout</th>
                    <th className="py-2 px-3 text-right">20% Retained</th>
                    <th className="py-2 px-3 text-right">5th-Mo Released</th>
                    <th className="py-2 px-3 text-right">Closing Bal.</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60 text-slate-300">
                  {ledgerRow.payroll.retentionLedger.map((entry) => (
                    <tr key={entry.month} className={entry.cycleMonth === 5 ? 'bg-emerald-500/5' : ''}>
                      <td className="py-1.5 px-3">{entry.month}</td>
                      <td className="py-1.5 px-3 text-center">{entry.cycleMonth}/5</td>
                      <td className="py-1.5 px-3 text-right">₹{entry.attendanceAdjustedSalary.toLocaleString('en-IN')}</td>
                      <td className="py-1.5 px-3 text-right">₹{entry.current80Payout.toLocaleString('en-IN')}</td>
                      <td className="py-1.5 px-3 text-right text-amber-300">₹{entry.current20Retained.toLocaleString('en-IN')}</td>
                      <td className="py-1.5 px-3 text-right text-emerald-400 font-bold">
                        {entry.previousRetentionReleased > 0
                          ? `+₹${entry.previousRetentionReleased.toLocaleString('en-IN')}`
                          : '—'}
                      </td>
                      <td className="py-1.5 px-3 text-right text-white font-semibold">
                        ₹{entry.closingRetentionBalance.toLocaleString('en-IN')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setLedgerStaffId(null)}
                className="px-3 py-1.5 rounded-lg bg-slate-800 text-slate-300 text-xs font-semibold"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add Staff Modal */}
      {showAddStaff && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setModalError(null);
              try {
                const res = await createStaffAction({
                  name,
                  role,
                  teacherId: role === 'teacher' ? teacherId : '',
                  phone,
                  salaryType,
                  baseRate: Number(baseRate),
                  unpaidDeductionRate:
                    role === 'staff' && unpaidDeductionRate.trim() !== ''
                      ? Number(unpaidDeductionRate)
                      : undefined,
                  retentionStartMonth:
                    role === 'staff' && salaryType === 'fixed_monthly'
                      ? retentionStartMonth
                      : undefined,
                  payrollMode: role === 'teacher' ? payrollMode : 'manual',
                });
                if (!res.success) {
                  setModalError(res.error);
                  setMsg({ text: res.error, type: 'error' });
                  return;
                }
                setShowAddStaff(false);
                setName('');
                setPhone('');
                setUnpaidDeductionRate('');
                router.refresh();
                setMsg({ text: 'Employee added to payroll.', type: 'success' });
              } catch (err: any) {
                const text = err?.message || 'Failed to add employee.';
                setModalError(text);
                setMsg({ text, type: 'error' });
              }
            }}
            className="bg-slate-900 border border-slate-800 rounded-xl max-w-md w-full p-5 space-y-3 text-xs"
          >
            <h3 className="text-sm font-bold text-white">Add Teacher / Staff to Payroll</h3>
            {modalError && (
              <div className="p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-300 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                <span>{modalError}</span>
              </div>
            )}
            <input
              required
              placeholder="Employee Name *"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2 text-white"
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={role}
                onChange={(e) => {
                  const nextRole = e.target.value as 'teacher' | 'staff';
                  setRole(nextRole);
                  setSalaryType(nextRole === 'teacher' ? 'per_class' : 'fixed_monthly');
                }}
                className="bg-slate-950 border border-slate-800 rounded-lg p-2 text-white"
              >
                <option value="teacher">Teacher</option>
                <option value="staff">Staff</option>
              </select>
              {role === 'teacher' && (
                <select
                  value={teacherId}
                  onChange={(e) => setTeacherId(e.target.value)}
                  className="bg-slate-950 border border-slate-800 rounded-lg p-2 text-white"
                >
                  <option value="">-- Link Teacher --</option>
                  {teachers.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              )}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <select
                value={salaryType}
                onChange={(e) => setSalaryType(e.target.value as any)}
                className="bg-slate-950 border border-slate-800 rounded-lg p-2 text-white"
              >
                {role === 'teacher' ? (
                  <>
                    <option value="per_class">Pay Per Class</option>
                    <option value="per_day">Pay Per Day</option>
                  </>
                ) : (
                  <>
                    <option value="fixed_monthly">Fixed Monthly</option>
                    <option value="per_day">Pay Per Day</option>
                    <option value="hourly">Hourly</option>
                  </>
                )}
              </select>
              <input
                required
                type="number"
                min="0"
                placeholder="Base Rate (₹) *"
                value={baseRate}
                onChange={(e) => setBaseRate(e.target.value)}
                className="bg-slate-950 border border-slate-800 rounded-lg p-2 text-white"
              />
            </div>

            {role === 'teacher' ? (
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Teacher Payroll Mode</label>
                <select
                  value={payrollMode}
                  onChange={(e) => setPayrollMode(e.target.value as 'manual' | 'automatic')}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2 text-white"
                >
                  <option value="manual">Manual (Admin enters payable units)</option>
                  <option value="automatic">Automatic (From Teaching Records)</option>
                </select>
              </div>
            ) : (
              salaryType === 'fixed_monthly' && (
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">
                      Unpaid Absence Deduction / Day (₹)
                    </label>
                    <input
                      type="number"
                      min="0"
                      placeholder="Auto (Rate / Days)"
                      value={unpaidDeductionRate}
                      onChange={(e) => setUnpaidDeductionRate(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2 text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">
                      Retention Cycle Start Month
                    </label>
                    <input
                      type="month"
                      value={retentionStartMonth}
                      onChange={(e) => setRetentionStartMonth(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2 text-white"
                    />
                  </div>
                </div>
              )
            )}

            <input
              placeholder="Phone (optional)"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2 text-white"
            />
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowAddStaff(false)}
                className="px-3 py-1.5 rounded-lg bg-slate-800 text-slate-300"
              >
                Cancel
              </button>
              <button type="submit" className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white font-semibold">
                Save
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Edit Staff Modal */}
      {editingStaff && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setModalError(null);
              try {
                const res = await updateStaffAction({
                  id: editingStaff.id,
                  name: editingStaff.name,
                  role: editingStaff.role,
                  teacherId: editingStaff.teacher_id,
                  phone: editingStaff.phone,
                  salaryType: editingStaff.salary_type,
                  baseRate: editingStaff.base_rate,
                  active: editingStaff.active,
                  unpaidDeductionRate:
                    editingStaff.unpaid_deduction_rate !== undefined
                      ? Number(editingStaff.unpaid_deduction_rate)
                      : null,
                  retentionStartMonth: editingStaff.retention_start_month || '',
                  payrollMode: editingStaff.payroll_mode || 'manual',
                });
                if (!res.success) {
                  setModalError(res.error);
                  setMsg({ text: res.error, type: 'error' });
                  return;
                }
                setEditingStaff(null);
                router.refresh();
                setMsg({ text: 'Employee details updated.', type: 'success' });
              } catch (err: any) {
                const text = err?.message || 'Update failed.';
                setModalError(text);
                setMsg({ text, type: 'error' });
              }
            }}
            className="bg-slate-900 border border-slate-800 rounded-xl max-w-md w-full p-5 space-y-3 text-xs"
          >
            <h3 className="text-sm font-bold text-white">Edit Employee &amp; Salary Structure</h3>
            {modalError && (
              <div className="p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-300 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                <span>{modalError}</span>
              </div>
            )}
            <input
              required
              value={editingStaff.name}
              onChange={(e) => setEditingStaff({ ...editingStaff, name: e.target.value })}
              className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2 text-white"
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={editingStaff.salary_type}
                onChange={(e) => setEditingStaff({ ...editingStaff, salary_type: e.target.value as any })}
                className="bg-slate-950 border border-slate-800 rounded-lg p-2 text-white"
              >
                {editingStaff.role === 'teacher' ? (
                  <>
                    <option value="per_class">Pay Per Class</option>
                    <option value="per_day">Pay Per Day</option>
                  </>
                ) : (
                  <>
                    <option value="fixed_monthly">Fixed Monthly</option>
                    <option value="per_day">Pay Per Day</option>
                    <option value="hourly">Hourly</option>
                  </>
                )}
              </select>
              <input
                required
                type="number"
                min="0"
                value={editingStaff.base_rate}
                onChange={(e) => setEditingStaff({ ...editingStaff, base_rate: Number(e.target.value) })}
                className="bg-slate-950 border border-slate-800 rounded-lg p-2 text-white"
              />
            </div>

            {editingStaff.role === 'teacher' ? (
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Default Payroll Mode</label>
                <select
                  value={editingStaff.payroll_mode || 'manual'}
                  onChange={(e) =>
                    setEditingStaff({
                      ...editingStaff,
                      payroll_mode: e.target.value as 'manual' | 'automatic',
                    })
                  }
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2 text-white"
                >
                  <option value="manual">Manual</option>
                  <option value="automatic">Automatic (From Teaching Records)</option>
                </select>
              </div>
            ) : (
              editingStaff.salary_type === 'fixed_monthly' && (
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">
                      Unpaid Deduction Rate / Day (₹)
                    </label>
                    <input
                      type="number"
                      min="0"
                      placeholder="Auto"
                      value={editingStaff.unpaid_deduction_rate ?? ''}
                      onChange={(e) =>
                        setEditingStaff({
                          ...editingStaff,
                          unpaid_deduction_rate:
                            e.target.value.trim() === '' ? undefined : Number(e.target.value),
                        })
                      }
                      className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2 text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">
                      Retention Start Month
                    </label>
                    <input
                      type="month"
                      value={editingStaff.retention_start_month || ''}
                      onChange={(e) =>
                        setEditingStaff({
                          ...editingStaff,
                          retention_start_month: e.target.value,
                        })
                      }
                      className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2 text-white"
                    />
                  </div>
                </div>
              )
            )}

            <input
              placeholder="Phone"
              value={editingStaff.phone}
              onChange={(e) => setEditingStaff({ ...editingStaff, phone: e.target.value })}
              className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2 text-white"
            />
            <label className="flex items-center gap-2 text-slate-300">
              <input
                type="checkbox"
                checked={editingStaff.active}
                onChange={(e) => setEditingStaff({ ...editingStaff, active: e.target.checked })}
              />
              Active Employee
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingStaff(null)}
                className="px-3 py-1.5 rounded-lg bg-slate-800 text-slate-300"
              >
                Cancel
              </button>
              <button type="submit" className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white font-semibold">
                Save Changes
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Attendance Modal */}
      {showAttModal && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setModalError(null);
              try {
                const res = await recordEmployeeAttendanceAction({
                  staffId: attStaffId,
                  attendanceDate: attDate,
                  status: attStatus,
                  hoursWorked: Number(hoursWorked || 0),
                  notes: attNotes,
                });
                if (!res.success) {
                  setModalError(res.error);
                  setMsg({ text: res.error, type: 'error' });
                  return;
                }
                setShowAttModal(false);
                setAttNotes('');
                router.refresh();
                setMsg({ text: 'Employee attendance recorded and synced to payroll.', type: 'success' });
              } catch (err: any) {
                const text = err?.message || 'Failed to record attendance.';
                setModalError(text);
                setMsg({ text, type: 'error' });
              }
            }}
            className="bg-slate-900 border border-slate-800 rounded-xl max-w-md w-full p-5 space-y-3 text-xs"
          >
            <h3 className="text-sm font-bold text-white">Record Employee Attendance</h3>
            {modalError && (
              <div className="p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-300 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                <span>{modalError}</span>
              </div>
            )}
            <div>
              <label className="block font-semibold text-slate-300 mb-1">Employee *</label>
              <select
                required
                value={attStaffId}
                onChange={(e) => setAttStaffId(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2 text-white"
              >
                {staff
                  .filter((s) => s.active)
                  .map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.role} • {s.salary_type})
                    </option>
                  ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block font-semibold text-slate-300 mb-1">Date (YYYY-MM-DD) *</label>
                <input
                  required
                  type="date"
                  value={attDate}
                  onChange={(e) => setAttDate(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2 text-white"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-300 mb-1">Attendance Status *</label>
                <select
                  value={attStatus}
                  onChange={(e) => setAttStatus(e.target.value as any)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2 text-white"
                >
                  <option value="present">Present (1 Full Day)</option>
                  <option value="half_day">Half Day (0.5 Day)</option>
                  <option value="absent">Absent (0 Days)</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block font-semibold text-slate-300 mb-1">
                Working Hours <span className="text-slate-500 font-normal">(Required for Hourly; optional otherwise)</span>
              </label>
              <input
                type="number"
                step="0.5"
                min="0"
                placeholder="e.g. 4"
                value={hoursWorked}
                onChange={(e) => setHoursWorked(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2 text-white"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-300 mb-1">
                Notes <span className="text-slate-500 font-normal">(Optional)</span>
              </label>
              <input
                placeholder="e.g. Morning batch + extra doubt session"
                value={attNotes}
                onChange={(e) => setAttNotes(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2 text-white"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowAttModal(false)}
                className="px-3 py-1.5 rounded-lg bg-slate-800 text-slate-300"
              >
                Cancel
              </button>
              <button type="submit" className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-semibold">
                Save Attendance
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Adjustment Modal */}
      {showAdjModal && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setModalError(null);
              try {
                const res = await addSalaryAdjustmentAction({
                  staffId: adjStaffId,
                  month: selectedMonth,
                  type: adjType,
                  amount: Number(adjAmount),
                  reason: adjReason,
                });
                if (!res.success) {
                  setModalError(res.error);
                  setMsg({ text: res.error, type: 'error' });
                  return;
                }
                setShowAdjModal(false);
                setAdjReason('');
                router.refresh();
                setMsg({ text: 'Salary adjustment added.', type: 'success' });
              } catch (err: any) {
                const text = err?.message || 'Failed to add adjustment.';
                setModalError(text);
                setMsg({ text, type: 'error' });
              }
            }}
            className="bg-slate-900 border border-slate-800 rounded-xl max-w-md w-full p-5 space-y-3 text-xs"
          >
            <h3 className="text-sm font-bold text-white">Add Monthly Salary Adjustment ({selectedMonth})</h3>
            {modalError && (
              <div className="p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-300 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                <span>{modalError}</span>
              </div>
            )}
            <select
              required
              value={adjStaffId}
              onChange={(e) => setAdjStaffId(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2 text-white"
            >
              {staff.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
            <div className="grid grid-cols-2 gap-2">
              <select
                value={adjType}
                onChange={(e) => setAdjType(e.target.value as any)}
                className="bg-slate-950 border border-slate-800 rounded-lg p-2 text-white"
              >
                <option value="bonus">Bonus (+)</option>
                <option value="incentive">Incentive (+)</option>
                <option value="deduction">Deduction (-)</option>
              </select>
              <input
                required
                type="number"
                min="1"
                placeholder="Amount (₹)"
                value={adjAmount}
                onChange={(e) => setAdjAmount(e.target.value)}
                className="bg-slate-950 border border-slate-800 rounded-lg p-2 text-white"
              />
            </div>
            <input
              required
              placeholder="Reason (e.g. Extra classes / Leave deduction)"
              value={adjReason}
              onChange={(e) => setAdjReason(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2 text-white"
            />
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowAdjModal(false)}
                className="px-3 py-1.5 rounded-lg bg-slate-800 text-slate-300"
              >
                Cancel
              </button>
              <button type="submit" className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white font-semibold">
                Save Adjustment
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
