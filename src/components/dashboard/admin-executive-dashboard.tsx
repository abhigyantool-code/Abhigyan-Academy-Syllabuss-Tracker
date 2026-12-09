'use client';

import React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { AdminExecutiveDashboardData } from '@/lib/admin-executive-data';
import {
  Users,
  GraduationCap,
  BookOpen,
  Layers,
  CheckCircle2,
  Clock,
  Calendar,
  BarChart3,
  ShieldCheck,
  ArrowLeft,
} from 'lucide-react';

interface AdminExecutiveDashboardProps {
  data: AdminExecutiveDashboardData;
}

export function AdminExecutiveDashboard({ data }: AdminExecutiveDashboardProps) {
  const router = useRouter();
  const { kpis, courseProgress, facultyPerformance, attendance, schedule, courses, selectedCourseId, today } = data;

  const handleCourseChange = (courseId: string) => {
    if (courseId === 'ALL') {
      router.push('/dashboard');
    } else {
      router.push(`/dashboard?course=${encodeURIComponent(courseId)}`);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 p-4 sm:p-6 lg:p-8 font-sans">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Top Header */}
        <header className="flex flex-wrap items-center justify-between gap-4 bg-slate-900/80 border border-slate-800 rounded-2xl p-5">
          <div>
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-indigo-400">
              <ShieldCheck className="w-4 h-4" />
              <span>Abhigyan Academy • Institutional Overview</span>
            </div>
            <h1 className="text-2xl font-black text-white mt-1">
              Academy-Wide Executive Dashboard
            </h1>
            <p className="text-xs text-slate-400 mt-0.5">
              Live institutional metrics across all active courses, faculty, and students • IST Date: {today}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <select
              value={selectedCourseId}
              onChange={(e) => handleCourseChange(e.target.value)}
              aria-label="Filter by course"
              className="bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-xs font-semibold text-white focus:outline-none focus:border-indigo-500"
            >
              <option value="ALL">All Active Courses (Academy-Wide)</option>
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.code})
                </option>
              ))}
            </select>

            <Link
              href="/admin"
              className="inline-flex items-center gap-1.5 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold px-3.5 py-2 rounded-lg transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Admin Panel</span>
            </Link>
          </div>
        </header>

        {/* Institutional KPI Cards */}
        <section className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-4">
            <div className="flex items-center justify-between text-slate-400 text-xs font-semibold">
              <span>Active Students</span>
              <Users className="w-4 h-4 text-sky-400" />
            </div>
            <div className="text-2xl font-black text-white mt-2">{kpis.totalActiveStudents}</div>
            <div className="text-[11px] text-slate-500 mt-1">Across {kpis.totalActiveCourses} active courses</div>
          </div>

          <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-4">
            <div className="flex items-center justify-between text-slate-400 text-xs font-semibold">
              <span>Active Faculty</span>
              <GraduationCap className="w-4 h-4 text-emerald-400" />
            </div>
            <div className="text-2xl font-black text-white mt-2">{kpis.totalActiveTeachers}</div>
            <div className="text-[11px] text-slate-500 mt-1">{kpis.totalSubjects} active subjects</div>
          </div>

          <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-4">
            <div className="flex items-center justify-between text-slate-400 text-xs font-semibold">
              <span>Syllabus Coverage</span>
              <BookOpen className="w-4 h-4 text-indigo-400" />
            </div>
            <div className="text-2xl font-black text-white mt-2">{kpis.overallCoveragePct}%</div>
            <div className="text-[11px] text-slate-500 mt-1">
              {kpis.coveredTopics} / {kpis.totalTopics} topics ({kpis.remainingTopics} left)
            </div>
          </div>

          <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-4">
            <div className="flex items-center justify-between text-slate-400 text-xs font-semibold">
              <span>Teaching Sessions</span>
              <Clock className="w-4 h-4 text-amber-400" />
            </div>
            <div className="text-2xl font-black text-white mt-2">{kpis.totalTeachingSessions}</div>
            <div className="text-[11px] text-slate-500 mt-1">{kpis.totalTeachingHours} hrs logged (non-voided)</div>
          </div>
        </section>

        {/* Today's Schedule & Student Attendance */}
        <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-white flex items-center gap-2">
                <Calendar className="w-4 h-4 text-indigo-400" />
                <span>Academy Schedule Today ({schedule.date})</span>
              </h2>
              <span className="text-xs text-slate-400">
                {schedule.completedHoursToday} / {schedule.scheduledHoursToday} hrs
              </span>
            </div>
            <div className="grid grid-cols-3 gap-3 text-center">
              <div className="bg-slate-950 border border-slate-800 rounded-lg p-3">
                <div className="text-lg font-black text-white">{schedule.scheduledToday}</div>
                <div className="text-[11px] text-slate-400">Scheduled</div>
              </div>
              <div className="bg-slate-950 border border-slate-800 rounded-lg p-3">
                <div className="text-lg font-black text-emerald-400">{schedule.completedToday}</div>
                <div className="text-[11px] text-slate-400">Completed</div>
              </div>
              <div className="bg-slate-950 border border-slate-800 rounded-lg p-3">
                <div className="text-lg font-black text-amber-400">{schedule.pendingToday}</div>
                <div className="text-[11px] text-slate-400">Pending</div>
              </div>
            </div>
          </div>

          <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-white flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                <span>Student Attendance Today ({attendance.date})</span>
              </h2>
              <span className="text-xs font-bold text-emerald-400">{attendance.attendancePct}%</span>
            </div>
            {attendance.isNonOperatingDay ? (
              <p className="text-xs text-slate-400 bg-slate-950 border border-slate-800 rounded-lg p-3">
                No classes scheduled for today. Student attendance is not applicable.
              </p>
            ) : (
              <div className="grid grid-cols-3 gap-3 text-center">
                <div className="bg-slate-950 border border-slate-800 rounded-lg p-3">
                  <div className="text-lg font-black text-white">{attendance.eligibleStudents}</div>
                  <div className="text-[11px] text-slate-400">Eligible</div>
                </div>
                <div className="bg-slate-950 border border-slate-800 rounded-lg p-3">
                  <div className="text-lg font-black text-emerald-400">{attendance.presentStudents}</div>
                  <div className="text-[11px] text-slate-400">Present</div>
                </div>
                <div className="bg-slate-950 border border-slate-800 rounded-lg p-3">
                  <div className="text-lg font-black text-rose-400">{attendance.absentStudents}</div>
                  <div className="text-[11px] text-slate-400">Absent</div>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Course-Wise Syllabus Progress */}
        <section className="bg-slate-900/80 border border-slate-800 rounded-xl p-5 space-y-3">
          <h2 className="text-sm font-bold text-white flex items-center gap-2">
            <Layers className="w-4 h-4 text-indigo-400" />
            <span>Course-Wise Syllabus Progress & Coverage</span>
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-slate-950 text-slate-400 uppercase text-[10.5px] border-b border-slate-800">
                <tr>
                  <th className="py-2.5 px-3">Course</th>
                  <th className="py-2.5 px-3 text-right">Students</th>
                  <th className="py-2.5 px-3 text-right">Subjects</th>
                  <th className="py-2.5 px-3 text-right">Total Topics</th>
                  <th className="py-2.5 px-3 text-right">Completed</th>
                  <th className="py-2.5 px-3 text-right">Remaining</th>
                  <th className="py-2.5 px-3 text-right">Coverage %</th>
                  <th className="py-2.5 px-3 text-right">Sessions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {courseProgress.map((cp) => (
                  <tr key={cp.courseId} className="hover:bg-slate-800/30">
                    <td className="py-2.5 px-3 font-semibold text-white">
                      {cp.courseName} <span className="text-slate-400">({cp.courseCode})</span>
                    </td>
                    <td className="py-2.5 px-3 text-right text-slate-300">{cp.enrolledStudents}</td>
                    <td className="py-2.5 px-3 text-right text-slate-300">{cp.subjectCount}</td>
                    <td className="py-2.5 px-3 text-right text-slate-300">{cp.totalTopics}</td>
                    <td className="py-2.5 px-3 text-right text-emerald-400 font-semibold">{cp.coveredTopics}</td>
                    <td className="py-2.5 px-3 text-right text-amber-400">{cp.remainingTopics}</td>
                    <td className="py-2.5 px-3 text-right font-bold text-indigo-400">{cp.coveragePct}%</td>
                    <td className="py-2.5 px-3 text-right text-slate-300">{cp.completedSessions}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Faculty Performance & Teaching Activity */}
        <section className="bg-slate-900/80 border border-slate-800 rounded-xl p-5 space-y-3">
          <h2 className="text-sm font-bold text-white flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-emerald-400" />
            <span>Faculty Performance & Teaching Activity</span>
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-slate-950 text-slate-400 uppercase text-[10.5px] border-b border-slate-800">
                <tr>
                  <th className="py-2.5 px-3">Faculty</th>
                  <th className="py-2.5 px-3">Assigned Subjects</th>
                  <th className="py-2.5 px-3 text-right">Completed Sessions</th>
                  <th className="py-2.5 px-3 text-right">Teaching Hours</th>
                  <th className="py-2.5 px-3 text-right">Today (Done / Scheduled)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {facultyPerformance.map((fp) => (
                  <tr key={fp.teacherId} className="hover:bg-slate-800/30">
                    <td className="py-2.5 px-3 font-semibold text-white">{fp.teacherName}</td>
                    <td className="py-2.5 px-3 text-slate-300">
                      {fp.subjects.length > 0 ? fp.subjects.join(', ') : 'Unassigned'}
                    </td>
                    <td className="py-2.5 px-3 text-right text-emerald-400 font-semibold">{fp.completedSessions}</td>
                    <td className="py-2.5 px-3 text-right text-slate-300">{fp.teachingHours} hrs</td>
                    <td className="py-2.5 px-3 text-right text-slate-300">
                      {fp.completedClassesToday} / {fp.scheduledClassesToday}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}
