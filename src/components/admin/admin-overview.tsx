'use client';

import React from 'react';
import {
  Users,
  GraduationCap,
  BookOpen,
  ClipboardCheck,
  Activity,
  FileBarChart2,
  ShieldAlert,
  KeyRound,
  History,
  ArrowRight,
} from 'lucide-react';

interface AdminOverviewProps {
  today: string;
  studentsCount: number;
  teachersCount: number;
  coursesCount: number;
  todayLogsCount: number;
  activeTeachingCount: number;
  reviewQueueCount: number;
  activeCodesCount: number;
  onNavigate: (
    tab:
      | 'overview'
      | 'students'
      | 'teachers'
      | 'courses'
      | 'calendar'
      | 'daily_logs'
      | 'teacher_activity'
      | 'reports'
      | 'salary'
  ) => void;
}

export function AdminOverview({
  today,
  studentsCount,
  teachersCount,
  coursesCount,
  todayLogsCount,
  activeTeachingCount,
  reviewQueueCount,
  activeCodesCount,
  onNavigate,
}: AdminOverviewProps) {
  const stats = [
    {
      label: 'Enrolled Students',
      value: studentsCount,
      icon: Users,
      color: 'text-emerald-400',
      bg: 'bg-emerald-500/10 border-emerald-500/20',
      tab: 'students' as const,
    },
    {
      label: 'Active Faculty',
      value: teachersCount,
      icon: GraduationCap,
      color: 'text-indigo-400',
      bg: 'bg-indigo-500/10 border-indigo-500/20',
      tab: 'teachers' as const,
    },
    {
      label: 'Courses & Batches',
      value: coursesCount,
      icon: BookOpen,
      color: 'text-sky-400',
      bg: 'bg-sky-500/10 border-sky-500/20',
      tab: 'courses' as const,
    },
    {
      label: `Daily Logs (${today})`,
      value: todayLogsCount,
      icon: ClipboardCheck,
      color: 'text-amber-400',
      bg: 'bg-amber-500/10 border-amber-500/20',
      tab: 'daily_logs' as const,
    },
    {
      label: 'Completed Sessions',
      value: activeTeachingCount,
      icon: Activity,
      color: 'text-violet-400',
      bg: 'bg-violet-500/10 border-violet-500/20',
      tab: 'teacher_activity' as const,
    },
    {
      label: 'Pending Review Queue',
      value: reviewQueueCount,
      icon: ShieldAlert,
      color: reviewQueueCount > 0 ? 'text-rose-400' : 'text-slate-400',
      bg: reviewQueueCount > 0 ? 'bg-rose-500/10 border-rose-500/30' : 'bg-slate-800/40 border-slate-700/50',
      tab: 'courses' as const,
    },
  ];

  return (
    <div className="space-y-6">
      <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-bold text-white tracking-tight">
            Director Overview Dashboard
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Live institutional snapshot for {today} (IST). Select any card below to manage records.
          </p>
        </div>
        <div className="flex items-center gap-2 text-xs">
          <span className="px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-800 text-slate-300 font-mono">
            Active Class Codes: <strong className="text-emerald-400">{activeCodesCount}</strong>
          </span>
          <button
            onClick={() => onNavigate('reports')}
            className="flex items-center gap-1.5 bg-indigo-600 hover:bg-indigo-500 text-white font-semibold px-3 py-1.5 rounded-lg transition-colors"
          >
            <FileBarChart2 className="w-3.5 h-3.5" />
            <span>Open Reports</span>
          </button>
        </div>
      </div>

      {/* KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {stats.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.label}
              onClick={() => onNavigate(item.tab)}
              className="text-left bg-slate-900/70 hover:bg-slate-900 border border-slate-800 hover:border-slate-700 rounded-xl p-4 transition-all group"
            >
              <div className="flex items-center justify-between">
                <div className={`w-9 h-9 rounded-lg border flex items-center justify-center ${item.bg}`}>
                  <Icon className={`w-4 h-4 ${item.color}`} />
                </div>
                <ArrowRight className="w-4 h-4 text-slate-600 group-hover:text-slate-300 transition-colors" />
              </div>
              <div className="mt-3">
                <div className="text-2xl font-black text-white font-mono tabular-nums">
                  {item.value}
                </div>
                <div className="text-xs font-medium text-slate-400 mt-0.5">{item.label}</div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Quick Actions */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <button
          onClick={() => onNavigate('daily_logs')}
          className="p-4 rounded-xl bg-slate-950 border border-slate-800 hover:border-emerald-500/40 text-left transition-all"
        >
          <div className="flex items-center gap-2 text-xs font-bold text-emerald-400 uppercase tracking-wider">
            <ClipboardCheck className="w-4 h-4" />
            <span>Student Daily Logs & Attendance</span>
          </div>
          <p className="text-xs text-slate-400 mt-1.5">
            Inspect date-wise student submissions, review daily logs &amp; attendance (Present vs. Missing Log), and filter by batch.
          </p>
        </button>

        <button
          onClick={() => onNavigate('teacher_activity')}
          className="p-4 rounded-xl bg-slate-950 border border-slate-800 hover:border-indigo-500/40 text-left transition-all"
        >
          <div className="flex items-center gap-2 text-xs font-bold text-indigo-400 uppercase tracking-wider">
            <Activity className="w-4 h-4" />
            <span>Teacher Activity & Corrections</span>
          </div>
          <p className="text-xs text-slate-400 mt-1.5">
            Review faculty teaching sessions, completed topic counts, and void/correct entries with audit trails.
          </p>
        </button>

        <button
          onClick={() => onNavigate('courses')}
          className="p-4 rounded-xl bg-slate-950 border border-slate-800 hover:border-amber-500/40 text-left transition-all"
        >
          <div className="flex items-center gap-2 text-xs font-bold text-amber-400 uppercase tracking-wider">
            <KeyRound className="w-4 h-4" />
            <span>Syllabus, Codes, Queue & Audit</span>
          </div>
          <p className="text-xs text-slate-400 mt-1.5">
            Manage courses, curriculum topics, class codes, flagged review queue, and immutable <History className="w-3 h-3 inline" /> audit logs.
          </p>
        </button>
      </div>
    </div>
  );
}
