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
} from '@/app/actions/admin-actions';
import { Wallet, Plus, Download, CalendarCheck, Edit2, Power, Trash2 } from 'lucide-react';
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
}

const SALARY_LABELS: Record<string, string> = {
  per_class: 'Pay Per Class',
  per_day: 'Pay Per Day',
  fixed_monthly: 'Fixed Monthly',
  hourly: 'Hourly',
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
  const [msg, setMsg] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  // Add staff form
  const [name, setName] = useState('');
  const [role, setRole] = useState<'teacher' | 'staff'>('teacher');
  const [teacherId, setTeacherId] = useState('');
  const [phone, setPhone] = useState('');
  const [salaryType, setSalaryType] = useState<'hourly' | 'per_day' | 'fixed_monthly' | 'per_class'>('per_class');
  const [baseRate, setBaseRate] = useState('500');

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
      const netPay = needsReview ? 0 : isLocked ? snapshot.net_payable : payroll.netPayable;

      return {
        ...emp,
        payableDays: emp.role === 'staff' ? Math.max(0, payroll.daysInMonth - payroll.absentDays) : (isLocked ? snapshot.payable_units : payroll.payableUnits),
        totalHours,
        completedClasses: isLocked ? snapshot.payable_units : payroll.payableUnits,
        needsReview,
        basePay,
        bonuses: isLocked ? snapshot.bonuses : payroll.bonuses,
        deductions: isLocked ? snapshot.deductions : payroll.deductions + payroll.attendanceDeduction,
        netPay,
        payroll,
        snapshot,
        isLocked,
      };
    });
  }, [staff, attendance, adjustments, teachingRecords, selectedMonth, payrollSnapshots]);

  const handleExportSalaryJson = () => {
    const payload = {
      month: selectedMonth,
      generatedAt: new Date().toISOString(),
      employees: payrollRows.map((r) => ({
        id: r.id,
        name: r.name,
        role: r.role,
        active: r.active,
        salary_type: r.salary_type,
        base_rate: r.base_rate,
        payable_days: r.payableDays,
        approved_hours: r.totalHours,
        base_salary: r.basePay,
        completed_classes: r.completedClasses,
        bonuses: r.bonuses,
        deductions: r.deductions,
        net_payable: r.netPay,
      })),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `salary_export_${selectedMonth}.json`;
    a.click();
    URL.revokeObjectURL(url);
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
            <span>Teacher & Staff Salary Management</span>
          </h3>
          <p className="text-xs text-slate-400">
            Supports Fixed Monthly, Per-Day (payable days × rate), and Hourly (hours × rate). Deactivation preserves historical payroll.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="month"
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-1.5 text-xs text-white"
          />
          <button
            onClick={() => setShowAddStaff(true)}
            className="flex items-center gap-1 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold px-3 py-1.5 rounded-lg"
          >
            <Plus className="w-3.5 h-3.5" /> Add Staff
          </button>
          <button
            onClick={() => {
              if (!attStaffId && staff[0]?.id) setAttStaffId(staff[0].id);
              setShowAttModal(true);
            }}
            className="flex items-center gap-1 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold px-3 py-1.5 rounded-lg"
          >
            <CalendarCheck className="w-3.5 h-3.5 text-emerald-400" /> Record Attendance
          </button>
          <button
            onClick={() => {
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

      <div className="flex items-center gap-2">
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
              <th className="py-2.5 px-3 border-r border-slate-800/80">Structure & Rate</th>
              {salaryTab === 'teachers' ? (
                <th className="py-2.5 px-3 text-center border-r border-slate-800/80">Payable Units</th>
              ) : (
                <>
                  <th className="py-2.5 px-3 text-center border-r border-slate-800/80">Days</th>
                  <th className="py-2.5 px-3 text-center border-r border-slate-800/80">Hours</th>
                </>
              )}
              {salaryTab === 'teachers' && (
                <th className="py-2.5 px-3 text-center border-r border-slate-800/80">Classes</th>
              )}
              <th className="py-2.5 px-3 text-right border-r border-slate-800/80">
                {salaryTab === 'teachers' ? 'Earnings' : 'Base Salary'}
              </th>
              <th className="py-2.5 px-3 text-right border-r border-slate-800/80">Bonus / Ded.</th>
              <th className="py-2.5 px-3 text-right border-r border-slate-800/80">Net Payable</th>
              <th className="py-2.5 px-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/60">
            {payrollRows.filter((r) => (salaryTab === 'teachers' ? r.role === 'teacher' : r.role === 'staff')).length === 0 ? (
              <tr>
                <td colSpan={salaryTab === 'teachers' ? 8 : 7} className="py-6 text-center text-slate-500">
                  No {salaryTab === 'teachers' ? 'teachers' : 'permanent staff'} added to payroll yet.
                </td>
              </tr>
            ) : (
              payrollRows
                .filter((r) => (salaryTab === 'teachers' ? r.role === 'teacher' : r.role === 'staff'))
                .map((r) => (
                <tr key={r.id} className={`hover:bg-slate-900/60 text-slate-300 ${!r.active ? 'opacity-60' : ''}`}>
                  <td className="py-2 px-3 border-r border-slate-800/60">
                    <span className="font-semibold text-white block">{r.name}</span>
                    <span className="text-[10px] uppercase font-mono text-slate-400">
                      {r.role} &bull; {r.active ? 'Active' : 'Inactive'}
                    </span>
                  </td>
                  <td className="py-2 px-3 border-r border-slate-800/60">
                    <span className="font-medium text-slate-200 block">
                      {SALARY_LABELS[r.salary_type] || r.salary_type} (₹{r.base_rate})
                    </span>
                    {r.needsReview && (
                      <span className="inline-block mt-0.5 px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30">
                        Needs Review (Update to Per Class / Per Day)
                      </span>
                    )}
                  </td>
                  {r.role === 'teacher' ? (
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
                              onClick={async () => {
                                const units = Number(manualUnitsDraft[r.id] ?? r.completedClasses) || 0;
                                await savePayrollSnapshotAction({
                                  staffId: r.id,
                                  month: selectedMonth,
                                  payrollMode: 'manual',
                                  manualPayableUnits: units,
                                  payableUnits: units,
                                  baseEarnings: units * r.base_rate,
                                  attendanceDeduction: 0,
                                  bonuses: r.bonuses,
                                  deductions: r.deductions,
                                  current80Payout: units * r.base_rate,
                                  current20Retained: 0,
                                  previousRetentionReleased: 0,
                                  netPayable: Math.max(0, units * r.base_rate + r.bonuses - r.deductions),
                                  status: r.snapshot?.status || 'draft',
                                });
                                router.refresh();
                                setMsg({ text: `Saved ${units} ${r.salary_type === 'per_day' ? 'days' : 'classes'} for ${r.name}.`, type: 'success' });
                              }}
                              className="px-1.5 py-0.5 rounded bg-indigo-600 hover:bg-indigo-500 text-white text-[10px] font-bold"
                            >
                              Save
                            </button>
                          )}
                        </div>
                        <button
                          type="button"
                          disabled={r.isLocked}
                          onClick={async () => {
                            const nextMode = r.payroll.dataSource === 'manual' ? 'automatic' : 'manual';
                            await savePayrollSnapshotAction({
                              staffId: r.id,
                              month: selectedMonth,
                              payrollMode: nextMode,
                              manualPayableUnits: r.snapshot?.manual_payable_units || 0,
                              payableUnits: r.completedClasses,
                              baseEarnings: r.basePay,
                              attendanceDeduction: 0,
                              bonuses: r.bonuses,
                              deductions: r.deductions,
                              current80Payout: r.basePay,
                              current20Retained: 0,
                              previousRetentionReleased: 0,
                              netPayable: r.netPay,
                              status: r.snapshot?.status || 'draft',
                            });
                            router.refresh();
                            setMsg({ text: `${r.name} switched to ${nextMode} mode for ${selectedMonth}.`, type: 'success' });
                          }}
                          className="text-[10px] underline text-slate-400 hover:text-white disabled:opacity-50"
                        >
                          Mode: {r.payroll.dataSource === 'manual' ? 'Manual' : 'Auto'}
                        </button>
                      </div>
                    </td>
                  ) : (
                    <>
                      <td className="py-2 px-3 text-center font-mono border-r border-slate-800/60">
                        {r.payableDays}d
                      </td>
                      <td className="py-2 px-3 text-center font-mono border-r border-slate-800/60">
                        {r.totalHours}h
                      </td>
                    </>
                  )}
                  {salaryTab === 'teachers' && (
                    <td className="py-2 px-3 text-center font-mono text-indigo-300 border-r border-slate-800/60">
                      {r.completedClasses}
                    </td>
                  )}
                  <td className="py-2 px-3 text-right font-mono border-r border-slate-800/60">
                    ₹{r.basePay.toLocaleString('en-IN')}
                  </td>
                  <td className="py-2 px-3 text-right font-mono border-r border-slate-800/60">
                    <span className="text-emerald-400">+₹{r.bonuses}</span> /{' '}
                    <span className="text-rose-400">-₹{r.deductions}</span>
                  </td>
                  <td className="py-2 px-3 text-right font-mono font-bold text-white border-r border-slate-800/60">
                    {r.needsReview ? (
                      <span className="text-amber-300 text-[11px]">Review Required</span>
                    ) : (
                      `₹${r.netPay.toLocaleString('en-IN')}`
                    )}
                  </td>
                  <td className="py-2 px-3 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        onClick={() => setEditingStaff(r)}
                        title="Edit Employee & Salary"
                        className="p-1 rounded hover:bg-slate-800 text-slate-400 hover:text-white"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={async () => {
                          await toggleStaffActiveAction(r.id, !r.active);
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
                          await deleteStaffAction(r.id);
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
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Add Staff Modal */}
      {showAddStaff && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await createStaffAction({
                  name,
                  role,
                  teacherId: role === 'teacher' ? teacherId : '',
                  phone,
                  salaryType,
                  baseRate: Number(baseRate),
                });
                setShowAddStaff(false);
                setName('');
                router.refresh();
                setMsg({ text: 'Employee added to payroll.', type: 'success' });
              } catch (err: any) {
                setMsg({ text: err?.message || 'Failed to add employee.', type: 'error' });
              }
            }}
            className="bg-slate-900 border border-slate-800 rounded-xl max-w-md w-full p-5 space-y-3 text-xs"
          >
            <h3 className="text-sm font-bold text-white">Add Teacher / Staff to Payroll</h3>
            <input required placeholder="Employee Name *" value={name} onChange={(e) => setName(e.target.value)} className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2 text-white" />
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
                <select value={teacherId} onChange={(e) => setTeacherId(e.target.value)} className="bg-slate-950 border border-slate-800 rounded-lg p-2 text-white">
                  <option value="">-- Link Teacher --</option>
                  {teachers.map((t) => (
                    <option key={t.id} value={t.id}>{t.name}</option>
                  ))}
                </select>
              )}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <select value={salaryType} onChange={(e) => setSalaryType(e.target.value as any)} className="bg-slate-950 border border-slate-800 rounded-lg p-2 text-white">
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
              <input required type="number" min="0" placeholder="Base Rate (₹) *" value={baseRate} onChange={(e) => setBaseRate(e.target.value)} className="bg-slate-950 border border-slate-800 rounded-lg p-2 text-white" />
            </div>
            <input placeholder="Phone (optional)" value={phone} onChange={(e) => setPhone(e.target.value)} className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2 text-white" />
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowAddStaff(false)} className="px-3 py-1.5 rounded-lg bg-slate-800 text-slate-300">Cancel</button>
              <button type="submit" className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white font-semibold">Save</button>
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
              try {
                await updateStaffAction({
                  id: editingStaff.id,
                  name: editingStaff.name,
                  role: editingStaff.role,
                  teacherId: editingStaff.teacher_id,
                  phone: editingStaff.phone,
                  salaryType: editingStaff.salary_type,
                  baseRate: editingStaff.base_rate,
                  active: editingStaff.active,
                });
                setEditingStaff(null);
                router.refresh();
                setMsg({ text: 'Employee details updated.', type: 'success' });
              } catch (err: any) {
                setMsg({ text: err?.message || 'Update failed.', type: 'error' });
              }
            }}
            className="bg-slate-900 border border-slate-800 rounded-xl max-w-md w-full p-5 space-y-3 text-xs"
          >
            <h3 className="text-sm font-bold text-white">Edit Employee & Salary Structure</h3>
            <input required value={editingStaff.name} onChange={(e) => setEditingStaff({ ...editingStaff, name: e.target.value })} className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2 text-white" />
            <div className="grid grid-cols-2 gap-2">
              <select value={editingStaff.salary_type} onChange={(e) => setEditingStaff({ ...editingStaff, salary_type: e.target.value as any })} className="bg-slate-950 border border-slate-800 rounded-lg p-2 text-white">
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
              <input required type="number" min="0" value={editingStaff.base_rate} onChange={(e) => setEditingStaff({ ...editingStaff, base_rate: Number(e.target.value) })} className="bg-slate-950 border border-slate-800 rounded-lg p-2 text-white" />
            </div>
            <input placeholder="Phone" value={editingStaff.phone} onChange={(e) => setEditingStaff({ ...editingStaff, phone: e.target.value })} className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2 text-white" />
            <label className="flex items-center gap-2 text-slate-300">
              <input type="checkbox" checked={editingStaff.active} onChange={(e) => setEditingStaff({ ...editingStaff, active: e.target.checked })} />
              Active Employee
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditingStaff(null)} className="px-3 py-1.5 rounded-lg bg-slate-800 text-slate-300">Cancel</button>
              <button type="submit" className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white font-semibold">Save Changes</button>
            </div>
          </form>
        </div>
      )}

      {/* Self-Explanatory Attendance Modal */}
      {showAttModal && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await recordEmployeeAttendanceAction({
                  staffId: attStaffId,
                  attendanceDate: attDate,
                  status: attStatus,
                  hoursWorked: Number(hoursWorked || 0),
                  notes: attNotes,
                });
                setShowAttModal(false);
                setAttNotes('');
                router.refresh();
                setMsg({ text: 'Employee attendance recorded and synced to payroll.', type: 'success' });
              } catch (err: any) {
                setMsg({ text: err?.message || 'Failed to record attendance.', type: 'error' });
              }
            }}
            className="bg-slate-900 border border-slate-800 rounded-xl max-w-md w-full p-5 space-y-3 text-xs"
          >
            <h3 className="text-sm font-bold text-white">Record Employee Attendance</h3>
            <div>
              <label className="block font-semibold text-slate-300 mb-1">Employee *</label>
              <select required value={attStaffId} onChange={(e) => setAttStaffId(e.target.value)} className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2 text-white">
                {staff.filter((s) => s.active).map((s) => (
                  <option key={s.id} value={s.id}>{s.name} ({s.role} • {s.salary_type})</option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block font-semibold text-slate-300 mb-1">Date (YYYY-MM-DD) *</label>
                <input required type="date" value={attDate} onChange={(e) => setAttDate(e.target.value)} className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2 text-white" />
              </div>
              <div>
                <label className="block font-semibold text-slate-300 mb-1">Attendance Status *</label>
                <select value={attStatus} onChange={(e) => setAttStatus(e.target.value as any)} className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2 text-white">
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
              <input type="number" step="0.5" min="0" placeholder="e.g. 4" value={hoursWorked} onChange={(e) => setHoursWorked(e.target.value)} className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2 text-white" />
            </div>
            <div>
              <label className="block font-semibold text-slate-300 mb-1">Notes <span className="text-slate-500 font-normal">(Optional)</span></label>
              <input placeholder="e.g. Morning batch + extra doubt session" value={attNotes} onChange={(e) => setAttNotes(e.target.value)} className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2 text-white" />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowAttModal(false)} className="px-3 py-1.5 rounded-lg bg-slate-800 text-slate-300">Cancel</button>
              <button type="submit" className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-semibold">Save Attendance</button>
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
              try {
                await addSalaryAdjustmentAction({
                  staffId: adjStaffId,
                  month: selectedMonth,
                  type: adjType,
                  amount: Number(adjAmount),
                  reason: adjReason,
                });
                setShowAdjModal(false);
                setAdjReason('');
                router.refresh();
                setMsg({ text: 'Salary adjustment added.', type: 'success' });
              } catch (err: any) {
                setMsg({ text: err?.message || 'Failed to add adjustment.', type: 'error' });
              }
            }}
            className="bg-slate-900 border border-slate-800 rounded-xl max-w-md w-full p-5 space-y-3 text-xs"
          >
            <h3 className="text-sm font-bold text-white">Add Monthly Salary Adjustment ({selectedMonth})</h3>
            <select required value={adjStaffId} onChange={(e) => setAdjStaffId(e.target.value)} className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2 text-white">
              {staff.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
            <div className="grid grid-cols-2 gap-2">
              <select value={adjType} onChange={(e) => setAdjType(e.target.value as any)} className="bg-slate-950 border border-slate-800 rounded-lg p-2 text-white">
                <option value="bonus">Bonus (+)</option>
                <option value="incentive">Incentive (+)</option>
                <option value="deduction">Deduction (-)</option>
              </select>
              <input required type="number" min="1" placeholder="Amount (₹)" value={adjAmount} onChange={(e) => setAdjAmount(e.target.value)} className="bg-slate-950 border border-slate-800 rounded-lg p-2 text-white" />
            </div>
            <input required placeholder="Reason (e.g. Extra classes / Leave deduction)" value={adjReason} onChange={(e) => setAdjReason(e.target.value)} className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2 text-white" />
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowAdjModal(false)} className="px-3 py-1.5 rounded-lg bg-slate-800 text-slate-300">Cancel</button>
              <button type="submit" className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white font-semibold">Save Adjustment</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
