import React from 'react';
import Link from 'next/link';
import { requireAccess } from '@/lib/auth-guard';
import { getPbClient } from '@/lib/pb';
import { logoutAction, logoutAdminAction } from '@/app/actions/auth-actions';
import {
  BookOpen,
  CheckCircle2,
  AlertTriangle,
  LogOut,
  Send,
  Layers,
  Shield,
  Users,
  ExternalLink,
  Calendar,
  BarChart3,
} from 'lucide-react';
import { getTodayIST } from '@/lib/date-utils';
import { StudentWeeklySchedule, type StudentScheduleSlot } from '@/components/student/student-weekly-schedule';
import { AutoRefresh } from '@/components/auto-refresh';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Student Dashboard — Abhigyan Academy',
  description: 'View your personal syllabus progress, daily study logs, and class schedule.',
};

interface StudentPageProps {
  searchParams?: Promise<{ studentId?: string }>;
}

function normalizeDateStr(val: unknown): string {
  if (!val) return '';
  return String(val).trim().split(' ')[0].split('T')[0];
}

function getDowIST(dateStr: string): number {
  const d = new Date(`${dateStr}T12:00:00+05:30`);
  const dow = d.getUTCDay();
  return dow === 0 ? 7 : dow;
}

function buildOrFilter(
  pb: Awaited<ReturnType<typeof getPbClient>>,
  field: string,
  values: string[],
  prefix: string
): string {
  const params: Record<string, string> = {};
  const clauses = values.map((val, idx) => {
    const key = `${prefix}_${idx}`;
    params[key] = val;
    return `${field} = {:${key}}`;
  });
  return pb.filter(`(${clauses.join(' || ')})`, params);
}

export default async function StudentDashboardPage({ searchParams }: StudentPageProps) {
  const access = await requireAccess('student');
  const resolvedParams = searchParams ? await searchParams : {};
  const isAdmin = access.user?.role === 'admin';
  const targetStudentId = isAdmin && resolvedParams.studentId
    ? resolvedParams.studentId
    : (access.user?.studentId || access.user?.id);

  let pb: Awaited<ReturnType<typeof getPbClient>> | null = null;
  let pbUnavailable = false;
  try {
    pb = await getPbClient();
  } catch (err) {
    console.error('[StudentPage] PocketBase unavailable:', err);
    pbUnavailable = true;
  }

  if (pbUnavailable || !pb) {
    return (
      <div className="min-h-screen bg-zinc-950 text-zinc-100 flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-zinc-900/90 border border-rose-500/30 rounded-3xl p-6 text-center space-y-4 shadow-2xl">
          <div className="w-12 h-12 rounded-2xl bg-rose-500/10 border border-rose-500/20 flex items-center justify-center mx-auto text-rose-400">
            <AlertTriangle className="w-6 h-6" />
          </div>
          <h1 className="text-lg font-black text-white">Academy Database Temporarily Unavailable</h1>
          <p className="text-xs text-zinc-400 leading-relaxed">
            We could not connect to the syllabus tracker database right now. Your account and logs are safe—please try refreshing in a moment.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            <Link
              href={isAdmin && resolvedParams.studentId ? `/student?studentId=${encodeURIComponent(resolvedParams.studentId)}` : '/student'}
              className="px-4 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white transition-colors"
            >
              Retry Connection
            </Link>
            <Link
              href="/"
              className="px-4 py-2 rounded-xl text-xs font-semibold bg-zinc-800 hover:bg-zinc-700 text-zinc-200 border border-zinc-700 transition-colors"
            >
              Home
            </Link>
          </div>
        </div>
      </div>
    );
  }

  // If Admin is accessing /student without a specific studentId, render Authorized Student Management Directory
  if (isAdmin && !resolvedParams.studentId) {
    const [studentsRes, enrollmentsRes, entriesRes] = await Promise.all([
      pb
        .collection('students')
        .getFullList({ filter: 'active = true', sort: 'roll_no' })
        .then((items) => ({ ok: true, items }))
        .catch((err) => {
          console.error('[StudentPage] Failed to fetch active students:', err);
          return { ok: false, items: [] as any[] };
        }),
      pb
        .collection('enrollments')
        .getFullList({ expand: 'course' })
        .then((items) => ({ ok: true, items }))
        .catch((err) => {
          console.error('[StudentPage] Failed to fetch enrollments:', err);
          return { ok: false, items: [] as any[] };
        }),
      pb
        .collection('entries')
        .getFullList()
        .then((items) => ({ ok: true, items }))
        .catch((err) => {
          console.error('[StudentPage] Failed to fetch entries:', err);
          return { ok: false, items: [] as any[] };
        }),
    ]);
    const adminFetchError = !studentsRes.ok || !enrollmentsRes.ok || !entriesRes.ok;
    const allStudents = studentsRes.items;
    const allEnrollments = enrollmentsRes.items;
    const allEntries = entriesRes.items;

    const studentEnrollments = new Map<string, string[]>();
    for (const en of allEnrollments) {
      const cName = (en.expand as any)?.course?.name;
      if (cName) {
        const arr = studentEnrollments.get(en.student) || [];
        arr.push(cName);
        studentEnrollments.set(en.student, arr);
      }
    }

    const studentEntriesCount = new Map<string, number>();
    for (const entry of allEntries) {
      studentEntriesCount.set(entry.student, (studentEntriesCount.get(entry.student) || 0) + 1);
    }

    const isTestStudent = (s: any) => {
      const roll = (s?.roll_no || '').toUpperCase();
      const name = (s?.name || '').toUpperCase();
      return roll.startsWith('BOT') || roll.startsWith('TEST') || name.startsWith('ZZ_TEST') || name.startsWith('BOT');
    };
    const testStudentSet = new Set(allStudents.filter(isTestStudent).map((s) => s.id));
    const genuineStudents = allStudents.filter((s) => !isTestStudent(s));
    const genuineEntries = allEntries.filter((e) => !testStudentSet.has(e.student));

    const totalStudents = genuineStudents.length;
    const totalEntries = genuineEntries.length;
    const totalValidLogs = genuineEntries.filter(
      (e) => e.review_status !== 'VIOLATION' && e.review_status !== 'rejected'
    ).length;

    return (
      <div className="min-h-screen bg-zinc-950 text-zinc-100 flex flex-col font-sans selection:bg-indigo-500/30 selection:text-indigo-200">
        {/* Top Header */}
        <header className="border-b border-zinc-800/80 bg-zinc-950/80 backdrop-blur-xl sticky top-0 z-30">
          <div className="max-w-6xl mx-auto px-3 sm:px-4 py-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-amber-600 to-amber-500 text-white flex items-center justify-center font-black text-xs shadow-md shadow-amber-500/20 shrink-0">
                AA
              </div>
              <div className="min-w-0">
                <span className="font-extrabold text-sm text-white tracking-tight block leading-tight truncate">
                  ABHIGYAN ACADEMY
                </span>
                <span className="text-[10px] text-amber-400 font-mono flex items-center gap-1 truncate">
                  <Shield className="w-2.5 h-2.5 shrink-0" /> Student Oversight &bull; Director View
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <Link
                href="/admin"
                className="flex items-center gap-1.5 text-xs text-white bg-amber-600 hover:bg-amber-500 px-3 py-1.5 rounded-xl transition-all font-semibold shadow-md shadow-amber-600/20"
              >
                <Shield className="w-3.5 h-3.5" />
                <span>Director Console</span>
              </Link>
              <Link
                href="/dashboard"
                className="flex items-center gap-1.5 text-xs text-zinc-300 hover:text-white bg-zinc-900 border border-zinc-800 hover:border-zinc-700 px-3 py-1.5 rounded-xl transition-all font-medium"
              >
                <span>Executive Dashboard</span>
              </Link>
              <form action={logoutAdminAction}>
                <button
                  type="submit"
                  className="flex items-center gap-1.5 text-xs text-zinc-400 hover:text-white bg-zinc-900 border border-zinc-800 hover:border-zinc-700 px-3 py-1.5 rounded-xl transition-all font-medium whitespace-nowrap"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Sign Out</span>
                </button>
              </form>
            </div>
          </div>
        </header>

        {/* Main Body */}
        <main className="flex-1 max-w-6xl w-full mx-auto px-4 py-6 space-y-6">
          {adminFetchError && (
            <div className="bg-rose-950/50 border border-rose-500/40 rounded-2xl p-4 flex items-center gap-3 text-xs text-rose-200">
              <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
              <span>Some academy records could not be loaded because the database connection was interrupted. Refresh to retry.</span>
            </div>
          )}

          {/* Admin Banner */}
          <div className="bg-gradient-to-r from-zinc-900 via-zinc-900/90 to-zinc-900 border border-amber-900/40 rounded-3xl p-6 sm:p-8 shadow-2xl relative overflow-hidden">
            <div className="absolute top-0 right-0 -mr-16 -mt-16 w-64 h-64 bg-amber-500/5 rounded-full blur-3xl pointer-events-none" />
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 relative z-10">
              <div className="space-y-1.5">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-mono text-xs font-bold text-amber-400 bg-amber-500/10 border border-amber-500/20 px-2.5 py-0.5 rounded-full flex items-center gap-1">
                    <Shield className="w-3 h-3" /> Authorized Admin View
                  </span>
                  <span className="font-mono text-xs text-zinc-400 bg-zinc-800/80 px-2.5 py-0.5 rounded-full">
                    Student Session Isolation Enforced
                  </span>
                </div>
                <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
                  Student Learning Oversight Portal
                </h1>
                <p className="text-xs text-zinc-400 max-w-2xl">
                  Inspect student learning progress and daily study logs in read-only audit mode. To create accounts, assign enrollments, or reset credentials, use the Director Console.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Link
                  href="/admin"
                  className="bg-amber-600 hover:bg-amber-500 text-white font-bold text-xs py-2.5 px-4 rounded-xl shadow-lg shadow-amber-600/20 transition-all flex items-center gap-1.5"
                >
                  <Users className="w-4 h-4" />
                  <span>Manage Students at /admin</span>
                </Link>
              </div>
            </div>
          </div>

          {/* Metrics Overview */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
            <div className="bg-zinc-900/60 border border-zinc-800/80 rounded-2xl p-4 sm:p-5 shadow-lg space-y-1.5">
              <span className="text-[11px] uppercase tracking-wider text-zinc-400 font-semibold font-mono">
                Active Enrolled Students
              </span>
              <div className="text-2xl sm:text-3xl font-black text-white">{totalStudents}</div>
              <p className="text-[10px] text-zinc-500">Registered student roster</p>
            </div>
            <div className="bg-zinc-900/60 border border-zinc-800/80 rounded-2xl p-4 sm:p-5 shadow-lg space-y-1.5">
              <span className="text-[11px] uppercase tracking-wider text-indigo-400 font-semibold font-mono">
                Total Daily Logs
              </span>
              <div className="text-2xl sm:text-3xl font-black text-indigo-400">{totalEntries}</div>
              <p className="text-[10px] text-zinc-500">Student study logs submitted</p>
            </div>
            <div className="bg-zinc-900/60 border border-zinc-800/80 rounded-2xl p-4 sm:p-5 shadow-lg space-y-1.5">
              <span className="text-[11px] uppercase tracking-wider text-emerald-400 font-semibold font-mono">
                Valid Study Logs
              </span>
              <div className="text-2xl sm:text-3xl font-black text-emerald-400">{totalValidLogs}</div>
              <p className="text-[10px] text-zinc-500">Non-violation daily study records</p>
            </div>
          </div>

          {/* Student Roster Table */}
          <div className="bg-zinc-900/80 backdrop-blur-xl border border-zinc-800/80 rounded-3xl p-5 sm:p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div>
                <h2 className="text-lg font-black text-white tracking-tight flex items-center gap-2">
                  <Users className="w-4 h-4 text-amber-400" />
                  <span>Enrolled Student Directory</span>
                </h2>
                <p className="text-xs text-zinc-400">
                  Select any student to inspect their personal syllabus progress and daily study logs.
                </p>
              </div>
              <span className="text-xs font-mono text-zinc-500 bg-zinc-950 px-2.5 py-1 rounded-lg border border-zinc-800">
                {allStudents.length} Students
              </span>
            </div>

            <div className="overflow-x-auto -mx-5 sm:mx-0">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-zinc-800 text-zinc-400 uppercase font-mono text-[10px]">
                    <th className="py-3 px-4 font-bold">Roll Number</th>
                    <th className="py-3 px-4 font-bold">Student Name</th>
                    <th className="py-3 px-4 font-bold">Enrolled Courses</th>
                    <th className="py-3 px-4 font-bold text-center">Daily Logs</th>
                    <th className="py-3 px-4 font-bold text-right">Audit Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800/60 font-sans">
                  {allStudents.map((st) => {
                    const courses = studentEnrollments.get(st.id) || [];
                    const entriesCount = studentEntriesCount.get(st.id) || 0;
                    return (
                      <tr key={st.id} className="hover:bg-zinc-800/30 transition-colors">
                        <td className="py-3.5 px-4 font-mono font-bold text-amber-400 whitespace-nowrap">
                          {st.roll_no}
                          {isTestStudent(st) && (
                            <span className="ml-2 px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30">
                              TEST/BOT
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 font-semibold text-white whitespace-nowrap">
                          {st.name}
                        </td>
                        <td className="py-3.5 px-4 text-zinc-300">
                          {courses.length > 0 ? (
                            <div className="flex flex-wrap gap-1">
                              {courses.map((cName, idx) => (
                                <span key={idx} className="bg-zinc-800/80 border border-zinc-700/50 px-2 py-0.5 rounded text-[11px] text-zinc-300">
                                  {cName}
                                </span>
                              ))}
                            </div>
                          ) : (
                            <span className="text-zinc-500 text-[11px] italic">General Batch</span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-center font-mono font-bold text-zinc-300">
                          {entriesCount}
                        </td>
                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          <Link
                            href={`/student?studentId=${st.id}`}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-amber-400 hover:text-amber-300 bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/20 px-2.5 py-1 rounded-lg transition-all"
                          >
                            <span>Inspect Progress</span>
                            <ExternalLink className="w-3 h-3" />
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </main>

        {/* Footer */}
        <footer className="border-t border-zinc-800/80 py-4 text-center text-xs text-zinc-500 font-mono">
          Abhigyan Academy Syllabus Tracker &bull; Student Oversight Portal &bull; Asia/Kolkata Reference
        </footer>
      </div>
    );
  }

  // Fetch student, enrollments, and entries safely
  const studentFilter = pb.filter('student = {:studentId}', { studentId: targetStudentId || '' });

  const [studentRes, enrollmentsRes, entriesRes] = await Promise.all([
    targetStudentId
      ? pb
          .collection('students')
          .getOne(targetStudentId)
          .then((data) => ({ ok: true, data }))
          .catch((err: any) => {
            if (err?.status !== 404) {
              console.error('[StudentPage] Failed to fetch student profile:', err);
              return { ok: false, data: null as any };
            }
            return { ok: true, data: null as any };
          })
      : Promise.resolve({ ok: true, data: null as any }),
    targetStudentId
      ? pb
          .collection('enrollments')
          .getFullList({
            filter: studentFilter,
            expand: 'course',
          })
          .then((items) => ({ ok: true, items }))
          .catch((err) => {
            console.error('[StudentPage] Failed to fetch student enrollments:', err);
            return { ok: false, items: [] as any[] };
          })
      : Promise.resolve({ ok: true, items: [] as any[] }),
    targetStudentId
      ? pb
          .collection('entries')
          .getFullList({
            filter: studentFilter,
            expand: 'topic,subject,course',
            sort: '-class_date,-created',
          })
          .then((items) => ({ ok: true, items }))
          .catch((err) => {
            console.error('[StudentPage] Failed to fetch student entries:', err);
            return { ok: false, items: [] as any[] };
          })
      : Promise.resolve({ ok: true, items: [] as any[] }),
  ]);

  const studentFetchError = !studentRes.ok || !enrollmentsRes.ok || !entriesRes.ok;
  const student = studentRes.data;
  const enrollments = enrollmentsRes.items;
  const entries = entriesRes.items;

  if (!student) {
    if (studentFetchError) {
      return (
        <div className="min-h-screen bg-zinc-950 text-zinc-100 flex items-center justify-center p-4">
          <div className="max-w-md w-full bg-zinc-900/90 border border-rose-500/30 rounded-3xl p-6 text-center space-y-4 shadow-2xl">
            <div className="w-12 h-12 rounded-2xl bg-rose-500/10 border border-rose-500/20 flex items-center justify-center mx-auto text-rose-400">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <h2 className="text-lg font-bold text-white">Unable to Load Student Dashboard</h2>
            <p className="text-xs text-zinc-400 leading-relaxed">
              The academy database is temporarily unreachable. Please retry in a moment.
            </p>
            <div className="flex items-center justify-center gap-3">
              <Link
                href={isAdmin && resolvedParams.studentId ? `/student?studentId=${encodeURIComponent(resolvedParams.studentId)}` : '/student'}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white transition-colors"
              >
                Retry
              </Link>
              <Link href="/" className="text-xs text-zinc-400 hover:text-white">
                Home
              </Link>
            </div>
          </div>
        </div>
      );
    }

    return (
      <div className="min-h-screen bg-zinc-950 text-white flex items-center justify-center p-4">
        <div className="text-center space-y-4 max-w-md">
          <div className="w-12 h-12 rounded-2xl bg-zinc-900 border border-zinc-800 flex items-center justify-center mx-auto text-zinc-400">
            <Shield className="w-6 h-6 text-amber-400" />
          </div>
          <h2 className="text-lg font-bold text-white">Student Record Not Found</h2>
          <p className="text-zinc-400 text-xs">
            {isAdmin
              ? 'The requested student record could not be found or has been deactivated.'
              : 'Student profile could not be loaded.'}
          </p>
          <div className="flex items-center justify-center gap-3">
            {isAdmin ? (
              <>
                <Link href="/student" className="text-amber-400 hover:underline text-xs">
                  &larr; Return to Student Directory
                </Link>
                <Link href="/admin" className="text-zinc-400 hover:text-white text-xs">
                  Director Console
                </Link>
              </>
            ) : (
              <Link href="/student/login" className="text-emerald-400 hover:underline text-sm">
                Return to Student Login
              </Link>
            )}
          </div>
        </div>
      </div>
    );
  }

  const today = getTodayIST();
  const baseToday = new Date(`${today}T12:00:00+05:30`);
  const currentDow = baseToday.getUTCDay() === 0 ? 7 : baseToday.getUTCDay();
  const monday = new Date(baseToday.getTime() - (currentDow - 1) * 86400000);
  const weekStart = monday.toISOString().slice(0, 10);
  const weekEnd = new Date(monday.getTime() + 5 * 86400000).toISOString().slice(0, 10);
  const weekDateByDow = new Map<number, string>();
  for (let d = 1; d <= 6; d++) {
    weekDateByDow.set(d, new Date(monday.getTime() + (d - 1) * 86400000).toISOString().slice(0, 10));
  }

  const matchesEnrollmentBatch = (courseId: string, recordBatch: string | null | undefined) => {
    const slotBatch = String(recordBatch || '').trim().toLowerCase();
    return enrollments.some((e: any) => {
      if (e.course !== courseId) return false;
      if (!slotBatch) return true; // blank batch = common class for all batches of that course
      return String(e.batch || '').trim().toLowerCase() === slotBatch;
    });
  };

  const enrolledCourseNames = Array.from(
    new Set(
      enrollments
        .map((e) => (e.expand as any)?.course?.name)
        .filter(Boolean)
    )
  );
  const enrolledBatches = Array.from(
    new Set(
      enrollments
        .map((e: any) => String(e.batch || '').trim())
        .filter(Boolean)
    )
  );

  const enrolledCourseIds = Array.from(new Set(enrollments.map((e) => e.course).filter(Boolean)));
  let assignedSubjectsWithTopics: Array<{
    id: string;
    name: string;
    courseCode: string;
    courseName: string;
    topics: Array<{
      id: string;
      seq_no: number;
      name: string;
      loggedByStudent: boolean;
      taughtByTeacher: boolean;
    }>;
  }> = [];

  const studentScheduleSlots: StudentScheduleSlot[] = [];
  let todaysTeachingRecords: any[] = [];
  let batchTeachingRecords: any[] = [];
  let totalCurriculumTopics = 0;
  let teacherConfirmedCount = 0;
  let studentReportedCount = 0;
  let dataFetchWarning = studentFetchError;

  if (enrolledCourseIds.length > 0) {
    const courseFilter = buildOrFilter(pb, 'course', enrolledCourseIds, 'cid');

    const [ttRes, trRes, subjectsRes] = await Promise.all([
      pb
        .collection('timetables')
        .getFullList({
          filter: `${courseFilter} || is_holiday = true`,
          expand: 'course,subject,teacher,topic',
        })
        .then((items) => ({ ok: true, items }))
        .catch((err) => {
          console.error('[StudentPage] Failed to fetch timetables:', err);
          return { ok: false, items: [] as any[] };
        }),
      pb
        .collection('teaching_records')
        .getFullList({
          filter: `${courseFilter} && is_voided = false && status = "completed"`,
          expand: 'teacher,subject,topic,course',
          sort: '-session_date',
        })
        .then((items) => ({ ok: true, items }))
        .catch((err) => {
          console.error('[StudentPage] Failed to fetch teaching_records:', err);
          return { ok: false, items: [] as any[] };
        }),
      pb
        .collection('subjects')
        .getFullList({
          filter: courseFilter,
          sort: 'sort_order',
          expand: 'course',
        })
        .then((items) => ({ ok: true, items }))
        .catch((err) => {
          console.error('[StudentPage] Failed to fetch enrolled subjects:', err);
          return { ok: false, items: [] as any[] };
        }),
    ]);

    const ttList = ttRes.items;
    const allCourseTeachingRecords = trRes.items;
    const subjectsList = subjectsRes.items;
    if (!ttRes.ok || !trRes.ok || !subjectsRes.ok) {
      dataFetchWarning = true;
    }

    // Batch-isolate teaching records for this student's (course, batch) enrollments
    batchTeachingRecords = allCourseTeachingRecords.filter((tr: any) =>
      matchesEnrollmentBatch(tr.course, tr.batch)
    );

    todaysTeachingRecords = batchTeachingRecords.filter(
      (tr: any) => normalizeDateStr(tr.session_date) === today
    );

    // Week-wide completed timetable IDs so earlier days of the active week retain Completed status
    const completedTimetableIds = new Set(
      batchTeachingRecords
        .filter((r: any) => {
          if (!r.timetable_id) return false;
          const sDate = normalizeDateStr(r.session_date);
          return sDate >= weekStart && sDate <= weekEnd;
        })
        .map((r: any) => r.timetable_id)
    );

    // Holiday suppression: global (!course) or matching-course is_holiday = true markers
    const holidayMarkers = ttList.filter((t: any) => Boolean(t.is_holiday));
    const isHolidayForSlot = (slotCourseId: string, slotDate: string, slotDow: number) => {
      return holidayMarkers.some((h: any) => {
        if (h.course && h.course !== slotCourseId) return false;
        const hDate = normalizeDateStr(h.specific_date);
        if (hDate) return hDate === slotDate;
        return Number(h.day_of_week || 0) === slotDow;
      });
    };

    for (const t of ttList) {
      if (t.is_holiday || t.status === 'cancelled') continue;
      if (!matchesEnrollmentBatch(t.course, t.batch)) continue;

      const specDate = normalizeDateStr(t.specific_date);
      const slotDow = specDate ? getDowIST(specDate) : Number(t.day_of_week || 1);
      const effectiveDate = specDate || weekDateByDow.get(slotDow) || '';
      if (effectiveDate && isHolidayForSlot(t.course, effectiveDate, slotDow)) continue;

      studentScheduleSlots.push({
        id: t.id,
        course_id: t.course || '',
        teacher_id: t.teacher || '',
        subject_id: t.subject || '',
        course_name: (t.expand as any)?.course?.name || '',
        course_code: (t.expand as any)?.course?.code || '',
        batch: t.batch || '',
        subject_name: (t.expand as any)?.subject?.name || '',
        teacher_name: (t.expand as any)?.teacher?.name || '',
        topic_name: (t.expand as any)?.topic?.name || '',
        day_of_week: slotDow,
        specific_date: specDate,
        start_time: t.start_time || '',
        end_time: t.end_time || '',
        status: t.status || 'scheduled',
        is_completed: completedTimetableIds.has(t.id),
        is_logged: entriesRes.items.some(
          (e: any) =>
            String(e.class_date || '').slice(0, 10) === (effectiveDate || today) &&
            e.subject === t.subject &&
            e.course === t.course
        ),
      });
    }

    let topicsList: any[] = [];
    if (subjectsList.length > 0) {
      const subFilter = buildOrFilter(
        pb,
        'subject',
        subjectsList.map((s) => s.id),
        'sid'
      );
      const topicsRes = await pb
        .collection('topics')
        .getFullList({
          filter: subFilter,
          sort: 'seq_no',
        })
        .then((items) => ({ ok: true, items }))
        .catch((err) => {
          console.error('[StudentPage] Failed to fetch subject topics:', err);
          return { ok: false, items: [] as any[] };
        });
      topicsList = topicsRes.items;
      if (!topicsRes.ok) {
        dataFetchWarning = true;
      }
    }

    const curriculumTopicIdSet = new Set(topicsList.map((t: any) => t.id));
    totalCurriculumTopics = curriculumTopicIdSet.size;

    const validEntries = entries.filter(
      (e: any) => e.review_status !== 'VIOLATION' && e.review_status !== 'rejected'
    );
    const studentReportedTopicIds = new Set(
      validEntries.map((e: any) => e.topic).filter((id: string) => id && curriculumTopicIdSet.has(id))
    );
    const teacherConfirmedTopicIds = new Set(
      batchTeachingRecords
        .map((tr: any) => tr.topic)
        .filter((id: string) => id && curriculumTopicIdSet.has(id))
    );

    studentReportedCount = studentReportedTopicIds.size;
    teacherConfirmedCount = teacherConfirmedTopicIds.size;

    const topicsBySub = new Map<string, any[]>();
    for (const t of topicsList) {
      if (!topicsBySub.has(t.subject)) topicsBySub.set(t.subject, []);
      topicsBySub.get(t.subject)!.push(t);
    }

    assignedSubjectsWithTopics = subjectsList.map((s) => {
      const courseObj = (s.expand as any)?.course;
      const subTopics = topicsBySub.get(s.id) || [];
      return {
        id: s.id,
        name: s.name,
        courseCode: courseObj?.code || '',
        courseName: courseObj?.name || '',
        topics: subTopics.map((t) => ({
          id: t.id,
          seq_no: t.seq_no,
          name: t.name,
          loggedByStudent: studentReportedTopicIds.has(t.id),
          taughtByTeacher: teacherConfirmedTopicIds.has(t.id),
        })),
      };
    });
  }

  const totalLogged = entries.length;
  const teacherSessionsCount = batchTeachingRecords.length;
  const teacherConfirmedPct =
    totalCurriculumTopics > 0 ? Math.round((teacherConfirmedCount / totalCurriculumTopics) * 100) : 0;
  const studentReportedPct =
    totalCurriculumTopics > 0 ? Math.round((studentReportedCount / totalCurriculumTopics) * 100) : 0;
  const remainingSyllabusTopics = Math.max(0, totalCurriculumTopics - teacherConfirmedCount);

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 flex flex-col font-sans selection:bg-indigo-500/30 selection:text-indigo-200">
      {/* Top Header */}
      <header className="border-b border-zinc-800/80 bg-zinc-950/80 backdrop-blur-xl sticky top-0 z-30">
        <div className="max-w-6xl mx-auto px-3 sm:px-4 py-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className={`w-8 h-8 rounded-xl ${isAdmin ? 'bg-gradient-to-tr from-amber-600 to-amber-500 shadow-amber-500/20' : 'bg-gradient-to-tr from-emerald-600 to-teal-500 shadow-emerald-500/20'} text-white flex items-center justify-center font-black text-xs shadow-md shrink-0`}>
              AA
            </div>
            <div className="min-w-0">
              <span className="font-extrabold text-xs sm:text-sm text-white tracking-tight block leading-tight truncate">
                ABHIGYAN ACADEMY
              </span>
              <span className={`text-[10px] ${isAdmin ? 'text-amber-400' : 'text-zinc-400'} font-mono block truncate`}>
                {isAdmin ? 'Student Learning Center • Admin Audit View' : 'Student Learning Center'}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {!isAdmin ? (
              <span className="hidden sm:inline-flex items-center gap-1.5 text-xs font-mono text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-3 py-1.5 rounded-xl font-bold">
                <Shield className="w-3.5 h-3.5" />
                <span>{student.roll_no}</span>
              </span>
            ) : (
              <Link
                href="/student"
                className="flex items-center gap-1.5 text-xs text-amber-400 bg-amber-950/60 border border-amber-800/80 hover:bg-amber-900/60 px-2.5 sm:px-3 py-1.5 rounded-xl transition-all font-semibold"
              >
                <Users className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">All Students</span>
              </Link>
            )}

            {!isAdmin && (
              <Link
                href="/submit"
                className="flex items-center gap-1.5 text-xs text-white bg-indigo-600 hover:bg-indigo-500 px-2.5 sm:px-3 py-1.5 rounded-xl transition-all font-semibold shadow-md shadow-indigo-600/20 whitespace-nowrap"
              >
                <Send className="w-3.5 h-3.5" />
                <span className="sm:hidden">Log Class</span>
                <span className="hidden sm:inline">Log Today&apos;s Class</span>
              </Link>
            )}

            {isAdmin && (
              <Link
                href="/admin"
                className="flex items-center gap-1.5 text-xs text-zinc-300 hover:text-white bg-zinc-900 border border-zinc-800 hover:border-zinc-700 px-2.5 sm:px-3 py-1.5 rounded-xl transition-all font-medium"
              >
                <Shield className="w-3.5 h-3.5 text-amber-400" />
                <span className="hidden sm:inline">Director Console</span>
              </Link>
            )}

            <form action={logoutAction}>
              <button
                type="submit"
                aria-label="Sign Out"
                className="flex items-center gap-1.5 text-xs text-zinc-400 hover:text-white bg-zinc-900 border border-zinc-800 hover:border-zinc-700 px-2.5 sm:px-3 py-1.5 rounded-xl transition-all font-medium"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Sign Out</span>
              </button>
            </form>
          </div>
        </div>
      </header>

      {/* Main Container */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-3 sm:px-4 py-6 space-y-6">
        <AutoRefresh intervalMs={10000} />
        {dataFetchWarning && (
          <div className="bg-rose-950/50 border border-rose-500/40 rounded-2xl p-4 flex items-center gap-3 text-xs text-rose-200">
            <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
            <span>Some schedule or syllabus records could not be refreshed due to a temporary database issue. Please reload to retry.</span>
          </div>
        )}

        {/* Admin Audit Notice Banner */}
        {isAdmin && (
          <div className="bg-amber-950/40 border border-amber-800/60 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-amber-200">
            <div className="flex items-center gap-3">
              <Shield className="w-5 h-5 text-amber-400 shrink-0" />
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-amber-400 font-mono">
                  Administrator Oversight Mode &bull; Read-Only Audit View
                </p>
                <p className="text-xs text-amber-300/80">
                  Viewing syllabus learning record for <strong>{student.name}</strong> ({student.roll_no}). Student credentials and personal session state remain isolated.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Link
                href="/student"
                className="text-xs font-semibold bg-zinc-900 hover:bg-zinc-800 text-zinc-200 border border-zinc-700 px-3 py-1.5 rounded-xl transition-all"
              >
                &larr; Return to Student Directory
              </Link>
            </div>
          </div>
        )}

        {/* Weekly Class Schedule (Mon-Sat from Admin Timetable) */}
        <StudentWeeklySchedule today={today} slots={studentScheduleSlots} showLogAction={!isAdmin} />

        {/* Classes Conducted Today (from batch-isolated teaching_records for enrolled courses) */}
        <section className="bg-zinc-900/70 border border-zinc-800/80 rounded-2xl p-4 sm:p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-white flex items-center gap-2">
              <Calendar className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>Classes Conducted Today ({today})</span>
            </h2>
            <span className="text-[11px] font-mono text-zinc-400">
              {todaysTeachingRecords.length} {todaysTeachingRecords.length === 1 ? 'session' : 'sessions'} today
            </span>
          </div>
          {todaysTeachingRecords.length === 0 ? (
            <p className="text-xs text-zinc-400">
              No faculty-conducted classes recorded yet for your batch today ({today}).
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {todaysTeachingRecords.map((tr: any) => (
                <div
                  key={tr.id}
                  className="p-3 rounded-xl bg-zinc-950/80 border border-zinc-800 flex items-start justify-between gap-2 min-w-0"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-xs font-bold text-white truncate">
                        {(tr.expand as any)?.subject?.name || 'Subject'}
                      </span>
                      {tr.batch && (
                        <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-zinc-800 text-zinc-300">
                          {tr.batch}
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-zinc-400 mt-0.5 break-words">
                      {(tr.expand as any)?.topic?.seq_no ? `#${(tr.expand as any).topic.seq_no} • ` : ''}
                      {(tr.expand as any)?.topic?.name || 'General Session (No Topic)'}
                    </div>
                    <div className="text-[10px] text-zinc-500 font-mono mt-1 truncate">
                      Faculty: {(tr.expand as any)?.teacher?.name || 'Faculty'}
                    </div>
                  </div>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 shrink-0">
                    {tr.status || 'completed'}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Profile Banner */}
        <div className="bg-gradient-to-r from-zinc-900 via-zinc-900/90 to-zinc-900 border border-zinc-800 rounded-3xl p-5 sm:p-8 shadow-2xl relative overflow-hidden">
          <div className="absolute top-0 right-0 -mr-16 -mt-16 w-64 h-64 bg-emerald-500/5 rounded-full blur-3xl pointer-events-none" />

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 relative z-10">
            <div className="space-y-1.5 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-mono text-xs font-bold text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-2.5 py-0.5 rounded-full">
                  Roll No: {student.roll_no}
                </span>
                <span className="font-mono text-xs text-zinc-400 bg-zinc-800/80 px-2.5 py-0.5 rounded-full">
                  Status: {student.active ? 'Active Enrolled' : 'Inactive'}
                </span>
                {enrolledBatches.map((b) => (
                  <span key={b} className="font-mono text-xs text-indigo-300 bg-indigo-500/10 border border-indigo-500/20 px-2.5 py-0.5 rounded-full">
                    Batch: {b}
                  </span>
                ))}
              </div>
              <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight break-words">
                {isAdmin ? `Student Record: ${student.name}` : `Welcome, ${student.name}`}
              </h1>
              <p className="text-xs text-zinc-400 flex items-center gap-2 flex-wrap">
                <span className="font-medium text-zinc-300">Enrolled In:</span>
                {enrolledCourseNames.length > 0 ? (
                  enrolledCourseNames.map((name, idx) => (
                    <span key={idx} className="bg-zinc-800/60 border border-zinc-700/50 px-2 py-0.5 rounded text-[11px] text-zinc-200">
                      {name}
                    </span>
                  ))
                ) : (
                  <span>General Batch</span>
                )}
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {isAdmin ? (
                <Link
                  href="/admin"
                  className="w-full sm:w-auto text-center bg-zinc-800 hover:bg-zinc-700 text-zinc-200 border border-zinc-700 font-bold text-xs py-2.5 px-4 rounded-xl shadow-lg transition-all flex items-center justify-center gap-1.5"
                >
                  <Shield className="w-4 h-4 text-amber-400" />
                  <span>Manage in Director Console</span>
                </Link>
              ) : (
                <Link
                  href="/submit"
                  className="w-full sm:w-auto text-center bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-bold text-xs py-2.5 px-4 rounded-xl shadow-lg shadow-emerald-600/20 transition-all"
                >
                  + Log New Class Topic
                </Link>
              )}
            </div>
          </div>
        </div>

        {/* Distinct Syllabus Tracking Panel: Student-Reported vs Teacher-Confirmed vs Overall */}
        <section className="space-y-3" aria-label="Syllabus Tracking Summary">
          <div className="flex flex-wrap items-center justify-between gap-2 px-1">
            <h2 className="text-sm font-bold text-white flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-indigo-400" />
              <span>Syllabus Tracking Summary</span>
            </h2>
            <span className="text-[11px] text-zinc-400">
              Faculty teaching records and student daily study logs are tracked separately
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 sm:gap-4">
            {/* Teacher-Confirmed Coverage */}
            <div className="bg-zinc-900/70 border border-emerald-500/25 rounded-2xl p-4 sm:p-5 shadow-lg space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] uppercase tracking-wider text-emerald-400 font-semibold font-mono">
                  Teacher-Confirmed Coverage
                </span>
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              </div>
              <div className="flex items-baseline gap-2">
                <span className="text-2xl sm:text-3xl font-black text-emerald-400">
                  {teacherConfirmedCount}
                </span>
                <span className="text-xs font-mono text-zinc-400">
                  / {totalCurriculumTopics} topics ({teacherConfirmedPct}%)
                </span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-zinc-800 overflow-hidden">
                <div
                  className="h-full bg-emerald-500 rounded-full transition-all"
                  style={{ width: `${teacherConfirmedPct}%` }}
                />
              </div>
              <p className="text-[11px] text-zinc-400">
                {teacherSessionsCount} faculty {teacherSessionsCount === 1 ? 'session' : 'sessions'} completed for your batch
              </p>
            </div>

            {/* Student-Reported Activity */}
            <div className="bg-zinc-900/70 border border-indigo-500/25 rounded-2xl p-4 sm:p-5 shadow-lg space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] uppercase tracking-wider text-indigo-400 font-semibold font-mono">
                  Student-Reported Activity
                </span>
                <BookOpen className="w-4 h-4 text-indigo-400 shrink-0" />
              </div>
              <div className="flex items-baseline gap-2">
                <span className="text-2xl sm:text-3xl font-black text-white">
                  {studentReportedCount}
                </span>
                <span className="text-xs font-mono text-zinc-400">
                  distinct topics ({studentReportedPct}%)
                </span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-zinc-800 overflow-hidden">
                <div
                  className="h-full bg-indigo-500 rounded-full transition-all"
                  style={{ width: `${studentReportedPct}%` }}
                />
              </div>
              <p className="text-[11px] text-zinc-400">
                {totalLogged} total daily study {totalLogged === 1 ? 'log' : 'logs'} submitted
              </p>
            </div>

            {/* Overall Syllabus Progress */}
            <div className="bg-zinc-900/70 border border-zinc-800/80 rounded-2xl p-4 sm:p-5 shadow-lg space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] uppercase tracking-wider text-zinc-300 font-semibold font-mono">
                  Overall Syllabus Progress
                </span>
                <Layers className="w-4 h-4 text-amber-400 shrink-0" />
              </div>
              <div className="flex items-baseline gap-2">
                <span className="text-2xl sm:text-3xl font-black text-amber-400">
                  {teacherConfirmedPct}%
                </span>
                <span className="text-xs font-mono text-zinc-400">
                  official coverage
                </span>
              </div>
              <div className="text-[11px] text-zinc-300 space-y-0.5 font-mono">
                <div className="flex justify-between">
                  <span className="text-zinc-400">Total Curriculum:</span>
                  <span>{totalCurriculumTopics} topics</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-emerald-400">Teacher Confirmed:</span>
                  <span>{teacherConfirmedCount}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-indigo-400">Student Logged:</span>
                  <span>{studentReportedCount}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-zinc-400">Remaining (Faculty):</span>
                  <span>{remainingSyllabusTopics}</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Submissions Timeline / Table */}
        <div className="bg-zinc-900/80 backdrop-blur-xl border border-zinc-800/80 rounded-3xl p-4 sm:p-6 shadow-2xl space-y-4">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div>
              <h2 className="text-lg font-black text-white tracking-tight flex items-center gap-2">
                <Layers className="w-4 h-4 text-indigo-400" />
                <span>{isAdmin ? `${student.name}'s Daily Study Log History` : 'My Daily Study Log History'}</span>
              </h2>
              <p className="text-xs text-zinc-400">
                {isAdmin
                  ? 'Audit log of daily study topics submitted by this student.'
                  : 'Your personal log of daily study topics submitted from class.'}
              </p>
            </div>
            <span className="text-xs font-mono text-zinc-500 bg-zinc-950 px-2.5 py-1 rounded-lg border border-zinc-800">
              {entries.length} {entries.length === 1 ? 'Entry' : 'Entries'}
            </span>
          </div>

          {entries.length === 0 ? (
            <div className="text-center py-12 px-4 border border-dashed border-zinc-800 rounded-2xl space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-zinc-800 text-zinc-500 flex items-center justify-center mx-auto">
                <BookOpen className="w-6 h-6" />
              </div>
              <h3 className="text-sm font-bold text-white">
                {isAdmin ? 'No Daily Logs Found for Student' : 'No Daily Study Logs Yet'}
              </h3>
              <p className="text-xs text-zinc-500 max-w-sm mx-auto">
                {isAdmin
                  ? 'This student has not yet recorded any daily study logs.'
                  : 'You haven\'t logged any daily study entries yet. Log today\'s class topic to begin building your personal study log history.'}
              </p>
              {isAdmin ? (
                <Link
                  href="/student"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-400 bg-amber-500/10 border border-amber-500/20 px-4 py-2 rounded-xl transition-all"
                >
                  &larr; Return to Student Directory
                </Link>
              ) : (
                <Link
                  href="/submit"
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-500 px-4 py-2 rounded-xl transition-all"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Submit First Entry</span>
                </Link>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto -mx-4 sm:mx-0">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-zinc-800 text-zinc-400 uppercase font-mono text-[10px]">
                    <th className="py-3 px-4 font-bold">Class Date</th>
                    <th className="py-3 px-4 font-bold">Course & Subject</th>
                    <th className="py-3 px-4 font-bold">Topic Covered</th>
                    <th className="py-3 px-4 font-bold text-center">Study Status</th>
                    <th className="py-3 px-4 font-bold">Remarks</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800/60 font-sans">
                  {entries.map((entry) => {
                    const topic = (entry.expand as any)?.topic;
                    const subject = (entry.expand as any)?.subject;
                    const course = (entry.expand as any)?.course;

                    return (
                      <tr key={entry.id} className="hover:bg-zinc-800/30 transition-colors">
                        <td className="py-3.5 px-4 font-mono font-medium text-zinc-300 whitespace-nowrap">
                          {entry.class_date}
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <div className="font-semibold text-white">
                            {subject?.name || 'Subject'}
                          </div>
                          <div className="text-[11px] text-zinc-500 font-mono">
                            {course?.code || ''}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 max-w-xs">
                          <div className="font-medium text-zinc-200 truncate">
                            {topic?.seq_no ? `#${topic.seq_no} • ` : ''}
                            {topic?.name || 'General Session (No Topic)'}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-center whitespace-nowrap">
                          <span
                            className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-mono font-bold uppercase ${
                              entry.status === 'covered'
                                ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                                : entry.status === 'partial'
                                ? 'bg-amber-500/10 text-amber-400 border border-amber-500/20'
                                : 'bg-purple-500/10 text-purple-400 border border-purple-500/20'
                            }`}
                          >
                            {entry.status}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 max-w-xs">
                          {entry.remarks ? (
                            <span className="text-zinc-300 italic truncate block">
                              &ldquo;{entry.remarks}&rdquo;
                            </span>
                          ) : (
                            <span className="text-zinc-600">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Assigned Subjects & Syllabus Curriculum */}
        {assignedSubjectsWithTopics.length > 0 && (
          <div className="bg-zinc-900/80 backdrop-blur-xl border border-zinc-800/80 rounded-3xl p-4 sm:p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div>
                <h2 className="text-lg font-black text-white tracking-tight flex items-center gap-2">
                  <BookOpen className="w-4 h-4 text-emerald-400" />
                  <span>Assigned Subjects &amp; Syllabus Topics</span>
                </h2>
                <p className="text-xs text-zinc-400">
                  Curriculum subjects and topics for your enrolled courses ({enrolledCourseNames.join(', ')}).
                </p>
              </div>
              <span className="text-xs font-mono text-zinc-500 bg-zinc-950 px-2.5 py-1 rounded-lg border border-zinc-800">
                {assignedSubjectsWithTopics.length} Subjects
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {assignedSubjectsWithTopics.map((sub) => {
                const taughtCount = sub.topics.filter((t) => t.taughtByTeacher).length;
                const loggedCount = sub.topics.filter((t) => t.loggedByStudent).length;
                return (
                  <div
                    key={sub.id}
                    className="bg-zinc-950/70 border border-zinc-800/80 rounded-2xl p-4 space-y-3 min-w-0"
                  >
                    <div className="flex items-center justify-between gap-2 border-b border-zinc-800/80 pb-2.5">
                      <div className="min-w-0">
                        <span className="text-[10px] font-mono uppercase bg-emerald-500/15 text-emerald-400 border border-emerald-500/20 px-2 py-0.5 rounded font-bold">
                          {sub.courseCode}
                        </span>
                        <h3 className="text-sm font-bold text-white mt-1 truncate">{sub.name}</h3>
                      </div>
                      <span className="text-[11px] font-mono text-zinc-400 text-right shrink-0">
                        {taughtCount}/{sub.topics.length} Taught &bull; {loggedCount} Logged
                      </span>
                    </div>

                    <div className="max-h-48 overflow-y-auto space-y-1.5 pr-1">
                      {sub.topics.map((top) => (
                        <div
                          key={top.id}
                          className="flex items-center justify-between gap-2 text-xs py-1.5 px-2.5 rounded-xl bg-zinc-900/60 border border-zinc-800/50"
                        >
                          <span className="text-zinc-300 truncate min-w-0">
                            <strong className="font-mono text-zinc-500 mr-1.5">#{top.seq_no}</strong>
                            {top.name}
                          </span>
                          {top.taughtByTeacher ? (
                            <span className="text-[10px] font-mono font-bold text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-2 py-0.5 rounded-full shrink-0">
                              Teacher Confirmed
                            </span>
                          ) : top.loggedByStudent ? (
                            <span className="text-[10px] font-mono font-bold text-indigo-300 bg-indigo-500/10 border border-indigo-500/20 px-2 py-0.5 rounded-full shrink-0">
                              Student Logged
                            </span>
                          ) : (
                            <span className="text-[10px] font-mono text-zinc-500 shrink-0">
                              Remaining
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </main>

      {/* Footer */}
      <footer className="border-t border-zinc-800/80 py-4 text-center text-xs text-zinc-500 font-mono">
        Abhigyan Academy Syllabus Tracker &bull; Student Learning Portal &bull; Asia/Kolkata Reference
      </footer>
    </div>
  );
}
