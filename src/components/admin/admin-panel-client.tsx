'use client';

import React, { useState } from 'react';
import { AutoRefresh } from '@/components/auto-refresh';
import { AdminOverview } from './admin-overview';
import { StudentsManager } from './students-manager';
import { FacultyManager } from './faculty-manager';
import { CoursesManager } from './courses-manager';
import { CurriculumManager } from './curriculum-manager';
import { ClassCodesManager } from './class-codes-manager';
import { ReviewQueue } from './review-queue';
import { AuditLogViewer } from './audit-log-viewer';
import { StudentDailyLogs } from './student-daily-logs';
import { TeacherActivity } from './teacher-activity';
import { ReportsManager } from './reports-manager';
import { WeeklyCalendar } from './weekly-calendar';
import { SalaryManager } from './salary-manager';
import {
  LayoutDashboard,
  Users,
  GraduationCap,
  BookOpen,
  ClipboardCheck,
  Activity,
  FileBarChart2,
  CalendarDays,
  Wallet,
} from 'lucide-react';

interface AdminPanelClientProps {
  initialData: any;
}

type AdminTabId =
  | 'overview'
  | 'students'
  | 'teachers'
  | 'courses'
  | 'calendar'
  | 'daily_logs'
  | 'teacher_activity'
  | 'reports'
  | 'salary';

export function AdminPanelClient({ initialData }: AdminPanelClientProps) {
  const [activeTab, setActiveTab] = useState<AdminTabId>('overview');
  const [courseSubTab, setCourseSubTab] = useState<'syllabus' | 'courses' | 'codes' | 'review' | 'audit'>('syllabus');

  const {
    today,
    courses,
    subjects,
    topics,
    teachers,
    students,
    classCodes,
    reviewQueue,
    auditLog,
    teachingRecords = [],
    allEntries = [],
    timetables = [],
    staff = [],
    employeeAttendance = [],
    salaryAdjustments = [],
  } = initialData;

  const todayLogsCount = allEntries.filter((e: any) => e.class_date === today).length;
  const activeTeachingCount = teachingRecords.filter((tr: any) => !tr.is_voided && tr.status === 'completed').length;
  const activeCodesCount = classCodes.filter((c: any) => c.is_active_now).length;

  const navTabs: Array<{
    id: AdminTabId;
    label: string;
    icon: any;
    count?: number;
    badge?: number;
  }> = [
    { id: 'overview', label: 'Overview Dashboard', icon: LayoutDashboard },
    { id: 'students', label: 'Students', icon: Users, count: students.length },
    { id: 'teachers', label: 'Teachers', icon: GraduationCap, count: teachers.length },
    {
      id: 'courses',
      label: 'Courses & Syllabus',
      icon: BookOpen,
      badge: reviewQueue.length > 0 ? reviewQueue.length : undefined,
    },
    { id: 'daily_logs', label: 'Student Daily Logs', icon: ClipboardCheck, count: allEntries.length },
    { id: 'calendar', label: 'Weekly Calendar', icon: CalendarDays, count: timetables.length },
    { id: 'teacher_activity', label: 'Teacher Activity', icon: Activity, count: activeTeachingCount },
    { id: 'reports', label: 'Reports', icon: FileBarChart2 },
    { id: 'salary', label: 'Salary & Staff', icon: Wallet, count: staff.length },
  ];

  return (
    <div className="space-y-6 min-w-0">
      <AutoRefresh intervalMs={10000} />
      {/* Primary Admin Navigation Tabs */}
      <div className="flex items-center gap-1 overflow-x-auto border-b border-slate-800 pb-px text-xs print:hidden">
        {navTabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-1.5 px-3 py-2 font-medium border-b-2 whitespace-nowrap transition-all ${
                isActive
                  ? 'border-indigo-500 text-white bg-slate-900/90 font-semibold'
                  : 'border-transparent text-slate-400 hover:text-slate-200 hover:bg-slate-900/40'
              }`}
            >
              <Icon
                className={`w-4 h-4 ${
                  isActive
                    ? 'text-indigo-400'
                    : tab.badge
                    ? 'text-amber-400'
                    : 'text-slate-500'
                }`}
              />
              <span>{tab.label}</span>
              {tab.badge !== undefined && (
                <span className="bg-amber-500 text-black text-[10px] font-bold px-1.5 py-0.2 rounded-full font-mono">
                  {tab.badge}
                </span>
              )}
              {tab.count !== undefined && !tab.badge && (
                <span className="bg-slate-950 border border-slate-800 text-[10px] text-slate-400 px-1.5 py-0.2 rounded font-mono">
                  {tab.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Tab Panels */}
      <div>
        {activeTab === 'overview' && (
          <AdminOverview
            today={today}
            studentsCount={students.length}
            teachersCount={teachers.length}
            coursesCount={courses.length}
            todayLogsCount={todayLogsCount}
            activeTeachingCount={activeTeachingCount}
            reviewQueueCount={reviewQueue.length}
            activeCodesCount={activeCodesCount}
            onNavigate={setActiveTab}
          />
        )}

        {activeTab === 'students' && <StudentsManager students={students} courses={courses} />}

        {activeTab === 'teachers' && (
          <FacultyManager teachers={teachers} subjects={subjects} teachingRecords={teachingRecords} />
        )}

        {activeTab === 'courses' && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center gap-2 bg-slate-900/60 border border-slate-800 p-2 rounded-xl text-xs">
              {(
                [
                  { id: 'syllabus', label: 'Syllabus & Topics' },
                  { id: 'courses', label: `Courses & Settings (${courses.length})` },
                  { id: 'codes', label: `Class Codes (${activeCodesCount})` },
                  { id: 'review', label: `Review Queue (${reviewQueue.length})` },
                  { id: 'audit', label: 'Audit Trail' },
                ] as const
              ).map((sub) => (
                <button
                  key={sub.id}
                  onClick={() => setCourseSubTab(sub.id)}
                  className={`px-3 py-1.5 rounded-lg font-semibold transition-colors ${
                    courseSubTab === sub.id
                      ? 'bg-indigo-600 text-white'
                      : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
                  }`}
                >
                  {sub.label}
                </button>
              ))}
            </div>

            {courseSubTab === 'syllabus' && (
              <CurriculumManager courses={courses} subjects={subjects} topics={topics} />
            )}
            {courseSubTab === 'courses' && <CoursesManager courses={courses} />}
            {courseSubTab === 'codes' && (
              <ClassCodesManager codes={classCodes} courses={courses} todayIST={today} />
            )}
            {courseSubTab === 'review' && <ReviewQueue entries={reviewQueue} />}
            {courseSubTab === 'audit' && <AuditLogViewer logs={auditLog} />}
          </div>
        )}

        {activeTab === 'daily_logs' && (
          <StudentDailyLogs
            today={today}
            entries={allEntries}
            students={students}
            courses={courses}
            timetables={timetables}
          />
        )}

        {activeTab === 'calendar' && (
          <WeeklyCalendar
            timetables={timetables}
            courses={courses}
            teachers={teachers}
            subjects={subjects}
            topics={topics}
          />
        )}

        {activeTab === 'salary' && (
          <SalaryManager
            today={today}
            staff={staff}
            teachers={teachers}
            attendance={employeeAttendance}
            adjustments={salaryAdjustments}
            payrollSnapshots={initialData.payrollSnapshots || []}
            teachingRecords={teachingRecords}
          />
        )}

        {activeTab === 'teacher_activity' && (
          <TeacherActivity teachingRecords={teachingRecords} teachers={teachers} />
        )}

        {activeTab === 'reports' && (
          <ReportsManager
            today={today}
            entries={allEntries}
            teachingRecords={teachingRecords}
            students={students}
            teachers={teachers}
            courses={courses}
          />
        )}
      </div>
    </div>
  );
}
