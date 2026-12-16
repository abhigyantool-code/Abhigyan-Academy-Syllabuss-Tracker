'use client';

import React, { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { voidTeachingRecordAction } from '@/app/actions/admin-actions';
import { Activity, Calendar, Filter, ShieldAlert } from 'lucide-react';

interface TeachingRecordItem {
  id: string;
  session_date: string;
  status: string;
  remarks: string | null;
  is_voided: boolean;
  voided_by: string | null;
  void_reason: string | null;
  created_at?: string;
  teacher_id: string;
  teacher_name: string;
  subject_name: string;
  topic_name: string;
  topic_seq: number;
  course_code: string;
}

interface TeacherOption {
  id: string;
  name: string;
}

interface TeacherActivityProps {
  teachingRecords: TeachingRecordItem[];
  teachers: TeacherOption[];
}

export function TeacherActivity({ teachingRecords, teachers }: TeacherActivityProps) {
  const router = useRouter();
  const [selectedTeacherId, setSelectedTeacherId] = useState('ALL');
  const [selectedDate, setSelectedDate] = useState('');
  const [voidingRecord, setVoidingRecord] = useState<TeachingRecordItem | null>(null);
  const [voidReason, setVoidReason] = useState('');
  const [voidBusy, setVoidBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  const filteredRecords = useMemo(() => {
    return teachingRecords
      .filter((tr) => {
        const matchesTeacher = selectedTeacherId === 'ALL' || tr.teacher_id === selectedTeacherId;
        const matchesDate = !selectedDate || tr.session_date === selectedDate;
        return matchesTeacher && matchesDate;
      })
      .sort(
        (a, b) =>
          (b.session_date || '').localeCompare(a.session_date || '') ||
          (b.created_at || '').localeCompare(a.created_at || '')
      );
  }, [teachingRecords, selectedTeacherId, selectedDate]);

  const completedCount = useMemo(
    () => filteredRecords.filter((tr) => !tr.is_voided && tr.status === 'completed').length,
    [filteredRecords]
  );

  const handleVoid = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!voidingRecord) return;
    if (voidReason.trim().length < 10) {
      setMsg({ text: 'Void reason must be at least 10 characters.', type: 'error' });
      return;
    }
    setVoidBusy(true);
    try {
      await voidTeachingRecordAction(voidingRecord.id, voidReason.trim());
      router.refresh();
      setMsg({ text: 'Teaching record voided and logged in Audit Trail.', type: 'success' });
      setVoidingRecord(null);
      setVoidReason('');
    } catch (err: any) {
      setMsg({ text: err?.message || 'Failed to void teaching record.', type: 'error' });
    } finally {
      setVoidBusy(false);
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
          <button onClick={() => setMsg(null)} className="text-slate-400 hover:text-white">
            &times;
          </button>
        </div>
      )}

      {/* Header */}
      <div className="bg-slate-900/80 border border-slate-800 p-4 rounded-xl flex flex-wrap items-center justify-between gap-4">
        <div>
          <h3 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">
            <Activity className="w-4 h-4 text-indigo-400" />
            <span>Teacher Activity & Teaching Records</span>
          </h3>
          <p className="text-xs text-slate-400">
            Completed class counts exclude voided records. All corrections are preserved in the audit log.
          </p>
        </div>
        <div className="flex items-center gap-3 text-xs font-mono">
          <span className="px-2.5 py-1 rounded-lg bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
            Completed Sessions: <strong>{completedCount}</strong>
          </span>
          <span className="px-2.5 py-1 rounded-lg bg-slate-950 text-slate-300 border border-slate-800">
            Total Shown: <strong>{filteredRecords.length}</strong>
          </span>
        </div>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="relative">
          <Filter className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <select
            value={selectedTeacherId}
            onChange={(e) => setSelectedTeacherId(e.target.value)}
            className="w-full bg-slate-950 border border-slate-800 rounded-lg pl-9 pr-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-indigo-500"
          >
            <option value="ALL">All Teachers ({teachers.length})</option>
            {teachers.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <Calendar className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 rounded-lg pl-9 pr-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-indigo-500"
            />
          </div>
          {selectedDate && (
            <button
              onClick={() => setSelectedDate('')}
              className="px-3 py-2 rounded-lg bg-slate-900 border border-slate-800 text-xs text-slate-300 hover:text-white"
            >
              Clear Date
            </button>
          )}
        </div>
      </div>

      {/* Table */}
      <div className="border border-slate-800 rounded-xl overflow-x-auto bg-slate-950">
        <table className="w-full text-left border-collapse text-xs">
          <thead className="bg-slate-900/90 border-b border-slate-800 text-slate-400 font-semibold uppercase tracking-wider text-[10.5px]">
            <tr>
              <th className="py-2.5 px-3 border-r border-slate-800/80">Date</th>
              <th className="py-2.5 px-3 border-r border-slate-800/80">Teacher</th>
              <th className="py-2.5 px-3 border-r border-slate-800/80">Batch</th>
              <th className="py-2.5 px-3 border-r border-slate-800/80">Subject</th>
              <th className="py-2.5 px-3 border-r border-slate-800/80">Topic Covered</th>
              <th className="py-2.5 px-3 border-r border-slate-800/80">Remarks</th>
              <th className="py-2.5 px-3 text-center border-r border-slate-800/80">Status</th>
              <th className="py-2.5 px-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/60">
            {filteredRecords.length === 0 ? (
              <tr>
                <td colSpan={8} className="py-6 text-center text-slate-500">
                  No teaching records found for the selected filters.
                </td>
              </tr>
            ) : (
              filteredRecords.map((tr) => (
                <tr key={tr.id} className="hover:bg-slate-900/60 text-slate-300">
                  <td className="py-2 px-3 font-mono whitespace-nowrap border-r border-slate-800/60">
                    <div>{tr.session_date}</div>
                    {tr.created_at && (
                      <div className="text-[10px] text-slate-500">
                        {new Date(tr.created_at).toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hour12: true })}
                      </div>
                    )}
                  </td>
                  <td className="py-2 px-3 font-semibold text-white border-r border-slate-800/60 whitespace-nowrap">
                    {tr.teacher_name}
                  </td>
                  <td className="py-2 px-3 font-mono text-indigo-300 border-r border-slate-800/60 whitespace-nowrap">
                    {tr.course_code || '-'}
                  </td>
                  <td className="py-2 px-3 border-r border-slate-800/60">{tr.subject_name}</td>
                  <td className="py-2 px-3 border-r border-slate-800/60">
                    {tr.topic_seq ? `#${tr.topic_seq} • ` : ''}
                    {tr.topic_name || 'General Session (No Topic)'}
                  </td>
                  <td className="py-2 px-3 text-slate-400 italic border-r border-slate-800/60 max-w-[200px] break-words">
                    {tr.is_voided ? `Voided: ${tr.void_reason || '-'}` : tr.remarks || '—'}
                  </td>
                  <td className="py-2 px-3 text-center border-r border-slate-800/60 whitespace-nowrap">
                    {tr.is_voided ? (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-rose-500/15 text-rose-300 border border-rose-500/30">
                        Voided
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                        {tr.status}
                      </span>
                    )}
                  </td>
                  <td className="py-2 px-3 text-right whitespace-nowrap">
                    {!tr.is_voided && (
                      <button
                        onClick={() => {
                          setVoidingRecord(tr);
                          setVoidReason('');
                        }}
                        className="px-2 py-1 rounded bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 border border-rose-500/30 text-[11px] font-semibold"
                      >
                        Void / Correct
                      </button>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Void Modal */}
      {voidingRecord && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <form
            onSubmit={handleVoid}
            className="bg-slate-900 border border-slate-800 rounded-xl max-w-md w-full p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center gap-2 text-rose-400 font-bold text-sm">
              <ShieldAlert className="w-4 h-4" />
              <span>Void Teaching Record</span>
            </div>
            <p className="text-xs text-slate-400">
              Voiding <strong className="text-white">{voidingRecord.topic_name || 'General Session (No Topic)'}</strong> by{' '}
              <strong className="text-white">{voidingRecord.teacher_name}</strong> on{' '}
              {voidingRecord.session_date}.
            </p>
            <textarea
              required
              minLength={10}
              rows={3}
              placeholder="Enter audit reason (minimum 10 characters)..."
              value={voidReason}
              onChange={(e) => setVoidReason(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2.5 text-xs text-white focus:outline-none focus:border-rose-500"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setVoidingRecord(null)}
                className="px-3 py-1.5 rounded-lg bg-slate-800 text-slate-300 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={voidBusy}
                className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold disabled:opacity-50"
              >
                {voidBusy ? 'Voiding...' : 'Confirm Void'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
