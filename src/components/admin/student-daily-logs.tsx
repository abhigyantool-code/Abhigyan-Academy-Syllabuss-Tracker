'use client';

import React, { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { updateHomeworkStatusAction } from '@/app/actions/admin-actions';
import { isTestAccount } from '@/lib/dashboard-data';
import { CheckCircle2, XCircle, Search, Calendar, Filter } from 'lucide-react';

interface EntryItem {
  id: string;
  class_date: string;
  created_at?: string;
  status: string;
  remarks: string | null;
  review_status: string;
  homework_status?: string;
  student_id: string;
  student_name: string;
  student_roll: string;
  teacher_id: string;
  teacher_name: string;
  subject_id: string;
  subject_name: string;
  topic_id: string;
  topic_name: string;
  topic_seq: number;
  course_id: string;
  course_code: string;
  course_name: string;
}

interface EnrollmentItem {
  id: string;
  course: string;
  batch: string;
  active?: boolean;
  created?: string;
}

interface StudentItem {
  id: string;
  roll_no: string;
  name: string;
  active: boolean;
  created_at?: string;
  enrolled_course_ids: string[];
  enrolled_course_codes: string;
  enrollments?: EnrollmentItem[];
}

interface CourseItem {
  id: string;
  name: string;
  code: string;
}

interface StudentDailyLogsProps {
  today: string;
  entries: EntryItem[];
  students: StudentItem[];
  courses: CourseItem[];
  timetables?: Array<{
    course_id: string;
    batch?: string;
    day_of_week: number;
    specific_date: string;
    is_holiday: boolean;
    status: string;
  }>;
}

export function StudentDailyLogs({ today, entries, students, courses, timetables = [] }: StudentDailyLogsProps) {
  const router = useRouter();
  const [selectedDate, setSelectedDate] = useState(today);
  const [selectedCourseId, setSelectedCourseId] = useState('ALL');
  const [studentQuery, setStudentQuery] = useState('');
  const [hwBusyId, setHwBusyId] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  // Check if selectedDate is a non-operating day (Sunday in IST) or future date
  const isSunday = useMemo(() => {
    if (!selectedDate) return false;
    const d = new Date(`${selectedDate}T12:00:00+05:30`);
    return d.getUTCDay() === 0;
  }, [selectedDate]);

  const isFutureDate = Boolean(selectedDate && selectedDate > today);

  // Active scheduled slots on selectedDate (after holiday & cancellation exclusions)
  const activeSlotsOnDate = useMemo(() => {
    if (!selectedDate || isSunday || isFutureDate) return [];
    const d = new Date(`${selectedDate}T12:00:00+05:30`);
    const dow = d.getUTCDay(); // 1..6

    const holidayCourses = new Set<string>();
    let hasGlobalHoliday = false;
    for (const t of timetables) {
      if (t.is_holiday && (t.specific_date === selectedDate || (!t.specific_date && t.day_of_week === dow))) {
        if (!t.course_id) hasGlobalHoliday = true;
        else holidayCourses.add(t.course_id);
      }
    }
    if (hasGlobalHoliday) return [];

    return timetables.filter((t) => {
      if (t.is_holiday || t.status === 'cancelled') return false;
      if (holidayCourses.has(t.course_id)) return false;
      if (selectedCourseId !== 'ALL' && t.course_id !== selectedCourseId) return false;
      return t.specific_date === selectedDate || (!t.specific_date && t.day_of_week === dow);
    });
  }, [selectedDate, isSunday, isFutureDate, timetables, selectedCourseId]);

  const attendanceNotApplicable =
    isSunday || isFutureDate || activeSlotsOnDate.length === 0;

  // Relevant active enrolled roster for the selected course/batch & date
  const relevantRoster = useMemo(() => {
    if (attendanceNotApplicable) return [];
    const q = studentQuery.trim().toLowerCase();

    return students.filter((stu) => {
      if (!stu.active) return false;
      if (isTestAccount(stu.name, stu.roll_no)) return false;
      if (selectedDate && stu.created_at) {
        const createdDate = String(stu.created_at).slice(0, 10);
        if (createdDate > selectedDate) return false;
      }

      const stuEnrollments = stu.enrollments;
      let hasScheduledClass = false;

      if (stuEnrollments && stuEnrollments.length > 0) {
        hasScheduledClass = stuEnrollments.some((enr) => {
          if (enr.active === false) return false;
          if (selectedCourseId !== 'ALL' && enr.course !== selectedCourseId) return false;
          if (selectedDate && enr.created && String(enr.created).slice(0, 10) > selectedDate) {
            return false;
          }
          const enrBatch = String(enr.batch || '').trim().toLowerCase();
          return activeSlotsOnDate.some((slot) => {
            if (slot.course_id !== enr.course) return false;
            const slotBatch = String(slot.batch || '').trim().toLowerCase();
            return !slotBatch || slotBatch === enrBatch;
          });
        });
      } else {
        const enrolled = stu.enrolled_course_ids || [];
        const scheduledCourseIds = new Set(activeSlotsOnDate.map((s) => s.course_id));
        hasScheduledClass =
          selectedCourseId === 'ALL'
            ? enrolled.some((cid) => scheduledCourseIds.has(cid))
            : enrolled.includes(selectedCourseId) && scheduledCourseIds.has(selectedCourseId);
      }

      if (!hasScheduledClass) return false;

      const matchesQuery =
        !q || stu.name.toLowerCase().includes(q) || stu.roll_no.toLowerCase().includes(q);
      return matchesQuery;
    });
  }, [students, selectedCourseId, studentQuery, selectedDate, attendanceNotApplicable, activeSlotsOnDate]);

  // Logs matching selected date, course, and student query (always visible even on non-attendance days)
  const filteredLogs = useMemo(() => {
    const q = studentQuery.trim().toLowerCase();
    return entries.filter((e) => {
      const matchesDate = !selectedDate || e.class_date === selectedDate;
      const matchesCourse = selectedCourseId === 'ALL' || e.course_id === selectedCourseId;
      const matchesQuery =
        !q ||
        e.student_name.toLowerCase().includes(q) ||
        e.student_roll.toLowerCase().includes(q);
      return matchesDate && matchesCourse && matchesQuery;
    });
  }, [entries, selectedDate, selectedCourseId, studentQuery]);

  // Attendance calculation: >= 1 valid non-violation daily log = 1 Present day
  const { presentStudentIds, absentStudents } = useMemo(() => {
    const presentSet = new Set<string>();
    for (const log of filteredLogs) {
      if (log.review_status === 'VIOLATION' || log.review_status === 'rejected') {
        continue;
      }
      presentSet.add(log.student_id);
    }
    const absent = attendanceNotApplicable
      ? []
      : relevantRoster.filter((stu) => !presentSet.has(stu.id));
    return { presentStudentIds: presentSet, absentStudents: absent };
  }, [filteredLogs, relevantRoster, attendanceNotApplicable]);

  const presentCount = presentStudentIds.size;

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

      {/* Header & Summary */}
      <div className="bg-slate-900/80 border border-slate-800 p-4 rounded-xl flex flex-wrap items-center justify-between gap-4">
        <div>
          <h3 className="text-sm font-bold text-white uppercase tracking-wider">
            Student Daily Logs &amp; Attendance
          </h3>
          <p className="text-xs text-slate-400">
            Submitting at least 1 valid daily log records Present attendance for that date. Multiple logs count as 1 attendance day.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
          <span className="px-2.5 py-1 rounded-lg bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
            Present: <strong>{presentCount}</strong>
          </span>
          <span className="px-2.5 py-1 rounded-lg bg-rose-500/15 text-rose-300 border border-rose-500/30">
            Missing Log / Absent: <strong>{absentStudents.length}</strong>
          </span>
          <span className="px-2.5 py-1 rounded-lg bg-slate-950 text-slate-300 border border-slate-800">
            Total Logs: <strong>{filteredLogs.length}</strong>
          </span>
        </div>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="relative">
          <Calendar className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            className="w-full bg-slate-950 border border-slate-800 rounded-lg pl-9 pr-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-indigo-500"
          />
        </div>

        <div className="relative">
          <Filter className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <select
            value={selectedCourseId}
            onChange={(e) => setSelectedCourseId(e.target.value)}
            className="w-full bg-slate-950 border border-slate-800 rounded-lg pl-9 pr-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-indigo-500"
          >
            <option value="ALL">All Batches / Courses</option>
            {courses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.code || c.name} — {c.name}
              </option>
            ))}
          </select>
        </div>

        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            placeholder="Filter by student name or roll no..."
            value={studentQuery}
            onChange={(e) => setStudentQuery(e.target.value)}
            className="w-full bg-slate-950 border border-slate-800 rounded-lg pl-9 pr-3 py-2 text-xs text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-indigo-500"
          />
        </div>
      </div>

      {/* Submitted Daily Logs Table */}
      <div className="space-y-2">
        <h4 className="text-xs font-bold uppercase tracking-wider text-emerald-400 flex items-center gap-1.5">
          <CheckCircle2 className="w-3.5 h-3.5" />
          <span>Submitted Daily Logs ({filteredLogs.length})</span>
        </h4>
        <div className="border border-slate-800 rounded-xl overflow-x-auto bg-slate-950">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="bg-slate-900/90 border-b border-slate-800 text-slate-400 font-semibold uppercase tracking-wider text-[10.5px]">
              <tr>
                <th className="py-2.5 px-3 border-r border-slate-800/80">Date</th>
                <th className="py-2.5 px-3 border-r border-slate-800/80">Student</th>
                <th className="py-2.5 px-3 border-r border-slate-800/80">Course</th>
                <th className="py-2.5 px-3 border-r border-slate-800/80">Subject</th>
                <th className="py-2.5 px-3 border-r border-slate-800/80">Teacher</th>
                <th className="py-2.5 px-3 border-r border-slate-800/80">Topic Reported</th>
                <th className="py-2.5 px-3 text-center border-r border-slate-800/80">Log Status</th>
                <th className="py-2.5 px-3 text-center">Homework</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {filteredLogs.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-6 text-center text-slate-500">
                    No student daily logs found for {selectedDate || 'all dates'}.
                  </td>
                </tr>
              ) : (
                filteredLogs.map((log) => {
                  const isViolation =
                    log.review_status === 'VIOLATION' || log.review_status === 'rejected';
                  return (
                    <tr key={log.id} className="hover:bg-slate-900/60 text-slate-300">
                      <td className="py-2 px-3 font-mono whitespace-nowrap border-r border-slate-800/60">
                        <div>{log.class_date}</div>
                        {log.created_at && (
                          <div className="text-[10px] text-slate-500">
                            {new Date(log.created_at).toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hour12: true })}
                          </div>
                        )}
                      </td>
                      <td className="py-2 px-3 border-r border-slate-800/60">
                        <span className="font-semibold text-white block">{log.student_name}</span>
                        <span className="font-mono text-[10px] text-slate-400">{log.student_roll}</span>
                      </td>
                      <td className="py-2 px-3 font-mono text-indigo-300 border-r border-slate-800/60 whitespace-nowrap">
                        {log.course_code || log.course_name}
                      </td>
                      <td className="py-2 px-3 border-r border-slate-800/60">{log.subject_name}</td>
                      <td className="py-2 px-3 border-r border-slate-800/60">{log.teacher_name}</td>
                      <td className="py-2 px-3 border-r border-slate-800/60">
                        {log.topic_seq ? `#${log.topic_seq} • ` : ''}
                        {log.topic_name || 'General Session (No Topic)'}
                      </td>
                      <td className="py-2 px-3 text-center border-r border-slate-800/60 whitespace-nowrap">
                        {isViolation ? (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-rose-500/15 text-rose-300 border border-rose-500/30">
                            {log.review_status}
                          </span>
                        ) : attendanceNotApplicable ? (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-slate-800 text-slate-300 border border-slate-700">
                            Logged ({log.status})
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                            Present ({log.status})
                          </span>
                        )}
                      </td>
                      <td className="py-2 px-3 text-center whitespace-nowrap">
                        <select
                          disabled={hwBusyId === log.id}
                          value={log.homework_status || 'Not Assigned'}
                          onChange={async (e) => {
                            setHwBusyId(log.id);
                            try {
                              const res = await updateHomeworkStatusAction(log.id, e.target.value as any);
                              if (!res.success) {
                                setMsg({ text: res.error, type: 'error' });
                              } else {
                                router.refresh();
                              }
                            } catch (err: any) {
                              setMsg({ text: err?.message || 'Could not update homework status.', type: 'error' });
                            } finally {
                              setHwBusyId(null);
                            }
                          }}
                          className="bg-slate-900 border border-slate-700 rounded px-2 py-1 text-[11px] text-slate-200 focus:outline-none focus:border-indigo-500"
                        >
                          <option value="Not Assigned">Not Assigned</option>
                          <option value="Pending">Pending</option>
                          <option value="Done">Done</option>
                        </select>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Missing Log / Absent Students Table */}
      <div className="space-y-2">
        <h4 className="text-xs font-bold uppercase tracking-wider text-rose-400 flex items-center gap-1.5">
          <XCircle className="w-3.5 h-3.5" />
          <span>Enrolled Students Without Valid Daily Log ({absentStudents.length})</span>
        </h4>
        <div className="border border-slate-800 rounded-xl overflow-x-auto bg-slate-950">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="bg-slate-900/90 border-b border-slate-800 text-slate-400 font-semibold uppercase tracking-wider text-[10.5px]">
              <tr>
                <th className="py-2.5 px-3 border-r border-slate-800/80">Roll Number</th>
                <th className="py-2.5 px-3 border-r border-slate-800/80">Student Name</th>
                <th className="py-2.5 px-3 border-r border-slate-800/80">Enrolled Courses &amp; Batches</th>
                <th className="py-2.5 px-3 text-center">Attendance Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {absentStudents.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-5 text-center text-slate-500">
                    {attendanceNotApplicable
                      ? 'No classes scheduled for this date. Student attendance is not applicable.'
                      : `All matching enrolled students submitted a valid daily log for ${selectedDate || 'this filter'}.`}
                  </td>
                </tr>
              ) : (
                absentStudents.map((stu) => (
                  <tr key={stu.id} className="hover:bg-slate-900/60 text-slate-300">
                    <td className="py-2 px-3 font-mono font-bold text-slate-200 border-r border-slate-800/60 whitespace-nowrap">
                      {stu.roll_no}
                    </td>
                    <td className="py-2 px-3 font-semibold text-slate-100 border-r border-slate-800/60">
                      {stu.name}
                    </td>
                    <td className="py-2 px-3 font-mono text-indigo-300 border-r border-slate-800/60">
                      {stu.enrolled_course_codes}
                    </td>
                    <td className="py-2 px-3 text-center whitespace-nowrap">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-rose-500/15 text-rose-300 border border-rose-500/30">
                        Absent / Missing Log
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
