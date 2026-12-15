'use client';

import React, { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  createTimetableEntryAction,
  updateTimetableStatusAction,
  deleteTimetableEntryAction,
} from '@/app/actions/admin-actions';
import { CalendarDays, Plus, Trash2, XCircle, RefreshCw, AlertCircle } from 'lucide-react';

interface TimetableItem {
  id: string;
  course_id: string;
  course_code: string;
  course_name: string;
  batch: string;
  teacher_id: string;
  teacher_name: string;
  subject_id: string;
  subject_name: string;
  topic_id?: string;
  topic_name?: string;
  day_of_week: number;
  specific_date: string;
  start_time: string;
  end_time: string;
  is_holiday: boolean;
  status: string;
  notes: string;
}

interface TopicOption {
  id: string;
  subject_id: string;
  name: string;
  seq_no: number;
}

interface WeeklyCalendarProps {
  timetables: TimetableItem[];
  courses: Array<{ id: string; name: string; code: string; active?: boolean }>;
  teachers: Array<{ id: string; name: string; active?: boolean; assigned_subject_ids?: string[] }>;
  subjects: Array<{ id: string; name: string; course_id?: string; course?: string }>;
  topics?: TopicOption[];
}

const DAYS = [
  { value: 1, label: 'Monday' },
  { value: 2, label: 'Tuesday' },
  { value: 3, label: 'Wednesday' },
  { value: 4, label: 'Thursday' },
  { value: 5, label: 'Friday' },
  { value: 6, label: 'Saturday' },
];

export function WeeklyCalendar({
  timetables,
  courses,
  teachers,
  subjects,
  topics = [],
}: WeeklyCalendarProps) {
  const router = useRouter();
  const activeCourses = useMemo(() => courses.filter((c) => c.active !== false), [courses]);
  const activeTeachers = useMemo(() => teachers.filter((t) => t.active !== false), [teachers]);
  const [filterCourse, setFilterCourse] = useState('ALL');
  const [filterTeacher, setFilterTeacher] = useState('ALL');
  const [showAdd, setShowAdd] = useState(false);

  const [courseId, setCourseId] = useState(activeCourses[0]?.id || courses[0]?.id || '');
  const [batch, setBatch] = useState('');
  const [teacherId, setTeacherId] = useState('');
  const [subjectId, setSubjectId] = useState('');
  const [topicId, setTopicId] = useState('');
  const [dayOfWeek, setDayOfWeek] = useState(1);
  const [specificDate, setSpecificDate] = useState('');
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('10:00');
  const [isHoliday, setIsHoliday] = useState(false);
  const [notes, setNotes] = useState('');
  const [msg, setMsg] = useState<{ text: string; type: 'success' | 'error' } | null>(null);
  const [modalError, setModalError] = useState<string | null>(null);

  const courseSubjects = useMemo(() => {
    const byCourse = subjects.filter((s) => (s.course_id || s.course) === courseId);
    if (!teacherId) return byCourse;
    const tea = activeTeachers.find((t) => t.id === teacherId);
    if (!tea || !tea.assigned_subject_ids) return byCourse;
    return byCourse.filter((s) => tea.assigned_subject_ids!.includes(s.id));
  }, [subjects, courseId, teacherId, activeTeachers]);

  const subjectTopics = useMemo(() => {
    if (!subjectId) return [];
    return topics
      .filter((t) => t.subject_id === subjectId)
      .sort((a, b) => a.seq_no - b.seq_no);
  }, [topics, subjectId]);

  const filtered = useMemo(() => {
    return timetables.filter((t) => {
      const mCourse = filterCourse === 'ALL' || t.course_id === filterCourse;
      const mTeacher = filterTeacher === 'ALL' || t.teacher_id === filterTeacher;
      return mCourse && mTeacher;
    });
  }, [timetables, filterCourse, filterTeacher]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalError(null);
    if (!isHoliday && !teacherId) {
      setModalError('Select a teacher for this class.');
      return;
    }
    if (!isHoliday && !subjectId) {
      setModalError('Select a subject for this class.');
      return;
    }
    if (!specificDate) {
      setModalError('Select a date for this class.');
      return;
    }
    try {
      const res = await createTimetableEntryAction({
        courseId,
        batch,
        teacherId: isHoliday ? '' : teacherId,
        subjectId: isHoliday ? '' : subjectId,
        topicId: isHoliday ? '' : topicId,
        dayOfWeek,
        specificDate,
        startTime: isHoliday ? '' : startTime,
        endTime: isHoliday ? '' : endTime,
        isHoliday,
        status: 'scheduled',
        notes,
      });
      if (!res.success) {
        setModalError(res.error);
        setMsg({ text: res.error, type: 'error' });
        return;
      }
      setShowAdd(false);
      setNotes('');
      setTopicId('');
      setSpecificDate('');
      setIsHoliday(false);
      router.refresh();
      setMsg({ text: 'Timetable entry saved.', type: 'success' });
    } catch (err: any) {
      const text = err?.message || 'Failed to save timetable entry.';
      setModalError(text);
      setMsg({ text, type: 'error' });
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
            <CalendarDays className="w-4 h-4 text-indigo-400" />
            <span>Weekly Calendar &amp; Timetable</span>
          </h3>
          <p className="text-xs text-slate-400">
            Sunday is always an off day. Batches without scheduled classes or marked holidays never generate absences.
          </p>
        </div>
        <button
          onClick={() => {
            setModalError(null);
            setShowAdd(true);
          }}
          className="flex items-center gap-1.5 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold px-3 py-2 rounded-lg"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Add Schedule / Holiday</span>
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <select
          value={filterCourse}
          onChange={(e) => setFilterCourse(e.target.value)}
          className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-200"
        >
          <option value="ALL">All Batches / Courses</option>
          {courses.map((c) => (
            <option key={c.id} value={c.id}>
              {c.code} — {c.name}
            </option>
          ))}
        </select>

        <select
          value={filterTeacher}
          onChange={(e) => setFilterTeacher(e.target.value)}
          className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-200"
        >
          <option value="ALL">All Teachers</option>
          {teachers.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
      </div>

      <div className="border border-slate-800 rounded-xl overflow-x-auto bg-slate-950">
        <table className="w-full text-left border-collapse text-xs">
          <thead className="bg-slate-900/90 border-b border-slate-800 text-slate-400 uppercase text-[10.5px]">
            <tr>
              <th className="py-2.5 px-3 border-r border-slate-800/80">Day / Date</th>
              <th className="py-2.5 px-3 border-r border-slate-800/80">Batch</th>
              <th className="py-2.5 px-3 border-r border-slate-800/80">Subject / Topic</th>
              <th className="py-2.5 px-3 border-r border-slate-800/80">Teacher</th>
              <th className="py-2.5 px-3 border-r border-slate-800/80">Timing</th>
              <th className="py-2.5 px-3 text-center border-r border-slate-800/80">Status</th>
              <th className="py-2.5 px-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/60">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-6 text-center text-slate-500">
                  No timetable entries configured yet.
                </td>
              </tr>
            ) : (
              filtered.map((t) => (
                <tr key={t.id} className="hover:bg-slate-900/60 text-slate-300">
                  <td className="py-2 px-3 font-mono border-r border-slate-800/60 whitespace-nowrap">
                    {t.specific_date
                      ? t.specific_date
                      : DAYS.find((d) => d.value === t.day_of_week)?.label || `Day ${t.day_of_week}`}
                  </td>
                  <td className="py-2 px-3 font-mono text-indigo-300 border-r border-slate-800/60 whitespace-nowrap">
                    {t.course_code} {t.batch ? `(${t.batch})` : ''}
                  </td>
                  <td className="py-2 px-3 border-r border-slate-800/60">
                    {t.is_holiday ? (
                      <span className="text-amber-400 font-semibold">HOLIDAY: {t.notes || 'Off Day'}</span>
                    ) : (
                      <div>
                        <span className="font-medium text-slate-200 block">{t.subject_name || '-'}</span>
                        <span className="text-[11px] text-slate-400">
                          {t.topic_name || 'General Session (No Topic)'}
                        </span>
                      </div>
                    )}
                  </td>
                  <td className="py-2 px-3 border-r border-slate-800/60">{t.teacher_name || '-'}</td>
                  <td className="py-2 px-3 font-mono border-r border-slate-800/60 whitespace-nowrap">
                    {t.is_holiday ? '—' : `${t.start_time || '--:--'} - ${t.end_time || '--:--'}`}
                  </td>
                  <td className="py-2 px-3 text-center border-r border-slate-800/60">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${
                        t.is_holiday
                          ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                          : t.status === 'cancelled'
                          ? 'bg-rose-500/15 text-rose-300 border-rose-500/30'
                          : t.status === 'rescheduled'
                          ? 'bg-sky-500/15 text-sky-300 border-sky-500/30'
                          : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                      }`}
                    >
                      {t.is_holiday ? 'Holiday' : t.status}
                    </span>
                  </td>
                  <td className="py-2 px-3 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1.5">
                      {!t.is_holiday && t.status !== 'cancelled' && (
                        <button
                          onClick={async () => {
                            try {
                              const res = await updateTimetableStatusAction(t.id, 'cancelled');
                              if (!res.success) {
                                setMsg({ text: res.error, type: 'error' });
                                return;
                              }
                              router.refresh();
                              setMsg({ text: 'Class cancelled.', type: 'success' });
                            } catch (e: any) {
                              setMsg({ text: e?.message || 'Failed to cancel class.', type: 'error' });
                            }
                          }}
                          title="Cancel Class"
                          className="p-1 rounded hover:bg-rose-500/20 text-rose-400"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {!t.is_holiday && t.status !== 'rescheduled' && (
                        <button
                          onClick={async () => {
                            try {
                              const res = await updateTimetableStatusAction(t.id, 'rescheduled');
                              if (!res.success) {
                                setMsg({ text: res.error, type: 'error' });
                                return;
                              }
                              router.refresh();
                              setMsg({ text: 'Class marked rescheduled.', type: 'success' });
                            } catch (e: any) {
                              setMsg({ text: e?.message || 'Failed to reschedule class.', type: 'error' });
                            }
                          }}
                          title="Mark Rescheduled"
                          className="p-1 rounded hover:bg-sky-500/20 text-sky-400"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        onClick={async () => {
                          try {
                            const res = await deleteTimetableEntryAction(t.id);
                            if (!res.success) {
                              setMsg({ text: res.error, type: 'error' });
                              return;
                            }
                            router.refresh();
                            setMsg({ text: 'Schedule deleted.', type: 'success' });
                          } catch (e: any) {
                            setMsg({ text: e?.message || 'Failed to delete schedule.', type: 'error' });
                          }
                        }}
                        title="Delete"
                        className="p-1 rounded hover:bg-slate-800 text-slate-400 hover:text-rose-400"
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

      {showAdd && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <form
            onSubmit={handleCreate}
            className="bg-slate-900 border border-slate-800 rounded-xl max-w-md w-full p-5 space-y-3 shadow-2xl text-xs"
          >
            <h3 className="text-sm font-bold text-white">Add Weekly Schedule or Holiday</h3>
            {modalError && (
              <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-rose-400 flex-shrink-0 mt-0.5" />
                <span className="font-medium leading-relaxed">{modalError}</span>
              </div>
            )}
            <label className="flex items-center gap-2 text-amber-300 font-semibold">
              <input
                type="checkbox"
                checked={isHoliday}
                onChange={(e) => setIsHoliday(e.target.checked)}
              />
              Mark as Holiday / Non-Operating Day
            </label>
            <select
              value={courseId}
              onChange={(e) => {
                setCourseId(e.target.value);
                setSubjectId('');
                setTopicId('');
              }}
              className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2 text-white"
            >
              {activeCourses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.code} — {c.name}
                </option>
              ))}
            </select>
            <div className="grid grid-cols-2 gap-2 items-center">
              <input
                type="date"
                value={specificDate}
                onChange={(e) => {
                  const val = e.target.value;
                  setSpecificDate(val);
                  if (val) {
                    const dow = new Date(`${val}T12:00:00+05:30`).getUTCDay();
                    setDayOfWeek(dow);
                  }
                }}
                required
                aria-label="Schedule Date"
                className="bg-slate-950 border border-slate-800 rounded-lg p-2 text-white"
              />
              <div className="bg-slate-950/60 border border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-300 font-semibold">
                {specificDate
                  ? `Day: ${DAYS.find((d) => d.value === dayOfWeek)?.label || 'Sunday'}`
                  : 'Select a date (day auto-fills)'}
              </div>
            </div>
            {!isHoliday && (
              <>
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={teacherId}
                    onChange={(e) => {
                      setTeacherId(e.target.value);
                      setSubjectId('');
                      setTopicId('');
                    }}
                    className="bg-slate-950 border border-slate-800 rounded-lg p-2 text-white"
                  >
                    <option value="">-- Teacher --</option>
                    {activeTeachers.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                  <select
                    value={subjectId}
                    onChange={(e) => {
                      setSubjectId(e.target.value);
                      setTopicId('');
                    }}
                    className="bg-slate-950 border border-slate-800 rounded-lg p-2 text-white"
                  >
                    <option value="">
                      {teacherId && courseSubjects.length === 0
                        ? 'No subjects assigned to teacher for this course'
                        : '-- Subject --'}
                    </option>
                    {courseSubjects.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">
                    Topic (Optional — leave blank for General Session)
                  </label>
                  <select
                    value={topicId}
                    onChange={(e) => setTopicId(e.target.value)}
                    disabled={!subjectId}
                    aria-label="Topic (Optional)"
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2 text-white disabled:opacity-50"
                  >
                    <option value="">General Session (No Topic)</option>
                    {subjectTopics.map((top) => (
                      <option key={top.id} value={top.id}>
                        #{top.seq_no} — {top.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="time"
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    className="bg-slate-950 border border-slate-800 rounded-lg p-2 text-white"
                  />
                  <input
                    type="time"
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                    className="bg-slate-950 border border-slate-800 rounded-lg p-2 text-white"
                  />
                </div>
              </>
            )}
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                placeholder="Batch (optional, e.g. NDA-Morning)"
                value={batch}
                onChange={(e) => setBatch(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2 text-white"
              />
              <input
                type="text"
                placeholder="Notes (optional)"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2 text-white"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowAdd(false)}
                className="px-3 py-1.5 rounded-lg bg-slate-800 text-slate-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white font-semibold"
              >
                Save
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
