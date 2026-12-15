'use client';

import React, { useMemo, useState } from 'react';
import { Download, Printer, FileBarChart2, Share2 } from 'lucide-react';

interface EntryItem {
  id: string;
  class_date: string;
  status: string;
  homework_status?: string;
  student_id: string;
  student_name: string;
  student_roll: string;
  teacher_name: string;
  subject_name: string;
  topic_id: string;
  topic_name: string;
  topic_seq: number;
  course_id: string;
  course_code: string;
}

interface TeachingRecordItem {
  id: string;
  session_date: string;
  status: string;
  is_voided: boolean;
  teacher_id: string;
  teacher_name: string;
  subject_name: string;
  topic_name: string;
  topic_seq: number;
  course_code: string;
}

interface StudentItem {
  id: string;
  roll_no: string;
  name: string;
  active: boolean;
  parent_phone?: string;
  enrolled_course_ids: string[];
  enrolled_course_codes: string;
}

interface TeacherItem {
  id: string;
  name: string;
  active: boolean;
}

interface CourseItem {
  id: string;
  name: string;
  code: string;
}

interface ReportsManagerProps {
  today: string;
  entries: EntryItem[];
  teachingRecords: TeachingRecordItem[];
  students: StudentItem[];
  teachers: TeacherItem[];
  courses: CourseItem[];
}

function getCalendarRange(
  anchorDate: string,
  anchorMonth: string,
  period: 'weekly' | 'monthly'
): { start: string; end: string; label: string } {
  if (period === 'weekly') {
    const d = new Date(`${anchorDate}T12:00:00+05:30`);
    const day = d.getUTCDay();
    const diffToMonday = day === 0 ? 6 : day - 1;
    const monday = new Date(d);
    monday.setUTCDate(d.getUTCDate() - diffToMonday);
    const sunday = new Date(monday);
    sunday.setUTCDate(monday.getUTCDate() + 6);
    return {
      start: monday.toISOString().slice(0, 10),
      end: sunday.toISOString().slice(0, 10),
      label: 'Calendar Week (Mon–Sun, IST)',
    };
  }
  const [yr, mo] = anchorMonth.split('-').map(Number);
  const lastDay = new Date(Date.UTC(yr, mo, 0)).getUTCDate();
  return {
    start: `${anchorMonth}-01`,
    end: `${anchorMonth}-${String(lastDay).padStart(2, '0')}`,
    label: `Calendar Month (${anchorMonth}, IST)`,
  };
}

function downloadCsv(filename: string, headers: string[], rows: (string | number)[][]) {
  const escape = (val: string | number) => {
    const s = String(val ?? '');
    return s.includes(',') || s.includes('"') || s.includes('\n')
      ? `"${s.replace(/"/g, '""')}"`
      : s;
  };
  const csv = [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function ReportsManager({
  today,
  entries,
  teachingRecords,
  students,
  teachers,
  courses,
}: ReportsManagerProps) {
  const [reportType, setReportType] = useState<'student' | 'teacher' | 'batch'>('student');
  const [period, setPeriod] = useState<'weekly' | 'monthly'>('weekly');
  const [anchorDate, setAnchorDate] = useState(today);
  const [anchorMonth, setAnchorMonth] = useState(today.slice(0, 7));
  const [selectedStudentId, setSelectedStudentId] = useState(students[0]?.id || '');
  const [selectedTeacherId, setSelectedTeacherId] = useState(teachers[0]?.id || '');

  const { start: cutoffDate, end: endDate, label: periodLabel } = useMemo(
    () => getCalendarRange(anchorDate, anchorMonth, period),
    [anchorDate, anchorMonth, period]
  );

  // 1. Individual Student Report
  const studentLogs = useMemo(() => {
    return entries.filter(
      (e) =>
        e.student_id === selectedStudentId &&
        e.class_date >= cutoffDate &&
        e.class_date <= endDate
    );
  }, [entries, selectedStudentId, cutoffDate, endDate]);

  const studentAttendanceDays = useMemo(
    () => new Set(studentLogs.map((l) => l.class_date)).size,
    [studentLogs]
  );

  // 2. Individual Teacher Report
  const teacherSessions = useMemo(() => {
    return teachingRecords.filter(
      (tr) =>
        tr.teacher_id === selectedTeacherId &&
        !tr.is_voided &&
        tr.session_date >= cutoffDate &&
        tr.session_date <= endDate
    );
  }, [teachingRecords, selectedTeacherId, cutoffDate, endDate]);

  // 3. Batch-wise Summary
  const batchSummaries = useMemo(() => {
    return courses.map((c) => {
      const enrolledCount = students.filter(
        (s) => s.active && (s.enrolled_course_ids || []).includes(c.id)
      ).length;
      const batchLogs = entries.filter(
        (e) => e.course_id === c.id && e.class_date >= cutoffDate && e.class_date <= endDate
      );
      const batchSessions = teachingRecords.filter(
        (tr) =>
          tr.course_code === c.code &&
          !tr.is_voided &&
          tr.session_date >= cutoffDate &&
          tr.session_date <= endDate
      );
      const uniqueTopicsCovered = new Set(
        batchSessions
          .filter((s) => s.topic_seq > 0)
          .map((s) => `${s.subject_name}:${s.topic_seq}`)
      ).size;
      return {
        id: c.id,
        code: c.code,
        name: c.name,
        enrolledCount,
        dailyLogsCount: batchLogs.length,
        completedSessionsCount: batchSessions.length,
        uniqueTopicsCovered,
      };
    });
  }, [courses, students, entries, teachingRecords, cutoffDate, endDate]);

  const handleExportCsv = () => {
    if (reportType === 'student') {
      const stu = students.find((s) => s.id === selectedStudentId);
      downloadCsv(
        `student_report_${stu?.roll_no || 'student'}_${period}_${today}.csv`,
        ['Date', 'Student', 'Roll No', 'Batch', 'Subject', 'Teacher', 'Topic', 'Status'],
        studentLogs.map((l) => [
          l.class_date,
          l.student_name,
          l.student_roll,
          l.course_code,
          l.subject_name,
          l.teacher_name,
          `#${l.topic_seq} ${l.topic_name}`,
          l.status,
        ])
      );
    } else if (reportType === 'teacher') {
      const tea = teachers.find((t) => t.id === selectedTeacherId);
      downloadCsv(
        `teacher_report_${tea?.name || 'teacher'}_${period}_${today}.csv`,
        ['Date', 'Teacher', 'Batch', 'Subject', 'Topic', 'Status'],
        teacherSessions.map((s) => [
          s.session_date,
          s.teacher_name,
          s.course_code,
          s.subject_name,
          s.topic_seq
            ? `#${s.topic_seq} ${s.topic_name}`
            : s.topic_name || 'General Session (No Topic)',
          s.status,
        ])
      );
    } else {
      downloadCsv(
        `batch_summary_${period}_${today}.csv`,
        ['Course Code', 'Course Name', 'Enrolled Students', 'Student Daily Logs', 'Completed Teaching Sessions', 'Unique Topics Covered'],
        batchSummaries.map((b) => [
          b.code,
          b.name,
          b.enrolledCount,
          b.dailyLogsCount,
          b.completedSessionsCount,
          b.uniqueTopicsCovered,
        ])
      );
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Controls */}
      <div className="bg-slate-900/80 border border-slate-800 p-4 rounded-xl flex flex-wrap items-center justify-between gap-4 print:hidden">
        <div>
          <h3 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">
            <FileBarChart2 className="w-4 h-4 text-indigo-400" />
            <span>Academic & Activity Reports</span>
          </h3>
          <p className="text-xs text-slate-400">
            Reporting Period: <strong className="text-slate-200">{cutoffDate}</strong> to <strong className="text-slate-200">{endDate}</strong> ({periodLabel}). Calculated directly from live database records.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={handleExportCsv}
            className="flex items-center gap-1.5 bg-slate-950 hover:bg-slate-800 text-emerald-400 border border-slate-800 text-xs font-semibold px-3 py-2 rounded-lg transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download CSV</span>
          </button>
          <button
            onClick={() => window.print()}
            className="flex items-center gap-1.5 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold px-3 py-2 rounded-lg transition-colors"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print / Save PDF</span>
          </button>
        </div>
      </div>

      {/* Report Type & Period Selectors */}
      <div className="flex flex-wrap items-center gap-3 print:hidden">
        <div className="flex rounded-lg bg-slate-950 border border-slate-800 p-1 text-xs">
          {(['student', 'teacher', 'batch'] as const).map((t) => (
            <button
              key={t}
              onClick={() => setReportType(t)}
              className={`px-3 py-1.5 rounded-md font-semibold capitalize transition-colors ${
                reportType === t ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              {t === 'student' ? 'Student Report' : t === 'teacher' ? 'Teacher Report' : 'Batch Summary'}
            </button>
          ))}
        </div>

        <div className="flex rounded-lg bg-slate-950 border border-slate-800 p-1 text-xs">
          {(['weekly', 'monthly'] as const).map((p) => (
            <button
              key={p}
              onClick={() => setPeriod(p)}
              className={`px-3 py-1.5 rounded-md font-semibold capitalize transition-colors ${
                period === p ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              {p === 'weekly' ? 'Weekly (Calendar Week)' : 'Monthly (Calendar Month)'}
            </button>
          ))}
        </div>

        {reportType === 'student' && (
          <>
            <select
              value={selectedStudentId}
              onChange={(e) => setSelectedStudentId(e.target.value)}
              className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-indigo-500"
            >
              {students.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.roll_no})
                </option>
              ))}
            </select>
            {(() => {
              const stu = students.find((s) => s.id === selectedStudentId);
              const phone = (stu?.parent_phone || '').replace(/\D/g, '');
              const msgText = encodeURIComponent(
                `Abhigyan Academy ${period === 'weekly' ? 'Weekly' : 'Monthly'} Report (${cutoffDate} to ${endDate})\nStudent: ${stu?.name} (${stu?.roll_no})\nAttendance Days: ${studentAttendanceDays}\nDaily Logs: ${studentLogs.length}\nHomework Done: ${studentLogs.filter((l) => l.homework_status === 'Done').length} | Pending: ${studentLogs.filter((l) => l.homework_status === 'Pending').length}`
              );
              return phone ? (
                <a
                  href={`https://wa.me/${phone}?text=${msgText}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold px-3 py-2 rounded-lg"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  <span>Share via WhatsApp</span>
                </a>
              ) : (
                <span className="text-[11px] text-slate-500 italic">
                  Add parent_phone in Students to enable WhatsApp sharing
                </span>
              );
            })()}
          </>
        )}

        {period === 'weekly' ? (
          <input
            type="date"
            value={anchorDate}
            onChange={(e) => setAnchorDate(e.target.value)}
            title="Select any date in target week"
            className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-200"
          />
        ) : (
          <input
            type="month"
            value={anchorMonth}
            onChange={(e) => setAnchorMonth(e.target.value)}
            className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-200"
          />
        )}

        {reportType === 'teacher' && (
          <select
            value={selectedTeacherId}
            onChange={(e) => setSelectedTeacherId(e.target.value)}
            className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-indigo-500"
          >
            {teachers.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        )}
      </div>

      {/* Report Content */}
      {reportType === 'student' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div className="bg-slate-900/70 border border-slate-800 rounded-xl p-3.5">
              <span className="text-[11px] text-slate-400 uppercase font-mono">Attendance Days</span>
              <div className="text-xl font-black text-emerald-400 font-mono mt-1">{studentAttendanceDays}</div>
            </div>
            <div className="bg-slate-900/70 border border-slate-800 rounded-xl p-3.5">
              <span className="text-[11px] text-slate-400 uppercase font-mono">Daily Logs Submitted</span>
              <div className="text-xl font-black text-white font-mono mt-1">{studentLogs.length}</div>
            </div>
            <div className="bg-slate-900/70 border border-slate-800 rounded-xl p-3.5">
              <span className="text-[11px] text-slate-400 uppercase font-mono">Unique Topics Logged</span>
              <div className="text-xl font-black text-indigo-400 font-mono mt-1">
                {new Set(studentLogs.map((l) => l.topic_id)).size}
              </div>
            </div>
          </div>

          <div className="border border-slate-800 rounded-xl overflow-x-auto bg-slate-950">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-slate-900/90 border-b border-slate-800 text-slate-400 uppercase text-[10.5px]">
                <tr>
                  <th className="py-2.5 px-3 border-r border-slate-800/80">Date</th>
                  <th className="py-2.5 px-3 border-r border-slate-800/80">Batch</th>
                  <th className="py-2.5 px-3 border-r border-slate-800/80">Subject</th>
                  <th className="py-2.5 px-3 border-r border-slate-800/80">Teacher</th>
                  <th className="py-2.5 px-3">Topic</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {studentLogs.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-6 text-center text-slate-500">
                      No daily logs recorded for this student in the selected {period} window.
                    </td>
                  </tr>
                ) : (
                  studentLogs.map((l) => (
                    <tr key={l.id} className="text-slate-300">
                      <td className="py-2 px-3 font-mono border-r border-slate-800/60">{l.class_date}</td>
                      <td className="py-2 px-3 font-mono text-indigo-300 border-r border-slate-800/60">{l.course_code}</td>
                      <td className="py-2 px-3 border-r border-slate-800/60">{l.subject_name}</td>
                      <td className="py-2 px-3 border-r border-slate-800/60">{l.teacher_name}</td>
                      <td className="py-2 px-3">#{l.topic_seq} • {l.topic_name}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {reportType === 'teacher' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="bg-slate-900/70 border border-slate-800 rounded-xl p-3.5">
              <span className="text-[11px] text-slate-400 uppercase font-mono">Completed Sessions</span>
              <div className="text-xl font-black text-emerald-400 font-mono mt-1">{teacherSessions.length}</div>
            </div>
            <div className="bg-slate-900/70 border border-slate-800 rounded-xl p-3.5">
              <span className="text-[11px] text-slate-400 uppercase font-mono">Topics Covered</span>
              <div className="text-xl font-black text-indigo-400 font-mono mt-1">
                {
                  new Set(
                    teacherSessions
                      .filter((s) => s.topic_seq > 0)
                      .map((s) => `${s.subject_name}:${s.topic_seq}`)
                  ).size
                }
              </div>
            </div>
          </div>

          <div className="border border-slate-800 rounded-xl overflow-x-auto bg-slate-950">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-slate-900/90 border-b border-slate-800 text-slate-400 uppercase text-[10.5px]">
                <tr>
                  <th className="py-2.5 px-3 border-r border-slate-800/80">Date</th>
                  <th className="py-2.5 px-3 border-r border-slate-800/80">Batch</th>
                  <th className="py-2.5 px-3 border-r border-slate-800/80">Subject</th>
                  <th className="py-2.5 px-3">Topic Covered</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {teacherSessions.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-6 text-center text-slate-500">
                      No completed teaching sessions for this teacher in the selected {period} window.
                    </td>
                  </tr>
                ) : (
                  teacherSessions.map((s) => (
                    <tr key={s.id} className="text-slate-300">
                      <td className="py-2 px-3 font-mono border-r border-slate-800/60">{s.session_date}</td>
                      <td className="py-2 px-3 font-mono text-indigo-300 border-r border-slate-800/60">{s.course_code}</td>
                      <td className="py-2 px-3 border-r border-slate-800/60">{s.subject_name}</td>
                      <td className="py-2 px-3">
                        {s.topic_seq ? `#${s.topic_seq} • ` : ''}
                        {s.topic_name || 'General Session (No Topic)'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {reportType === 'batch' && (
        <div className="border border-slate-800 rounded-xl overflow-x-auto bg-slate-950">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="bg-slate-900/90 border-b border-slate-800 text-slate-400 uppercase text-[10.5px]">
              <tr>
                <th className="py-2.5 px-3 border-r border-slate-800/80">Batch / Course</th>
                <th className="py-2.5 px-3 text-center border-r border-slate-800/80">Enrolled Students</th>
                <th className="py-2.5 px-3 text-center border-r border-slate-800/80">Student Daily Logs</th>
                <th className="py-2.5 px-3 text-center border-r border-slate-800/80">Completed Teaching Sessions</th>
                <th className="py-2.5 px-3 text-center">Unique Topics Covered</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {batchSummaries.map((b) => (
                <tr key={b.id} className="text-slate-300">
                  <td className="py-2.5 px-3 border-r border-slate-800/60">
                    <span className="font-mono font-bold text-indigo-300 mr-2">{b.code}</span>
                    <span className="text-white font-semibold">{b.name}</span>
                  </td>
                  <td className="py-2.5 px-3 text-center font-mono border-r border-slate-800/60">{b.enrolledCount}</td>
                  <td className="py-2.5 px-3 text-center font-mono border-r border-slate-800/60">{b.dailyLogsCount}</td>
                  <td className="py-2.5 px-3 text-center font-mono text-emerald-400 border-r border-slate-800/60">{b.completedSessionsCount}</td>
                  <td className="py-2.5 px-3 text-center font-mono">{b.uniqueTopicsCovered}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
