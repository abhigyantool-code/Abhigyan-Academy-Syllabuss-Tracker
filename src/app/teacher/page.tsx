import React from 'react';
import { getFacultySession } from '@/lib/session';
import { redirect } from 'next/navigation';
import { getTeacherDashboardData } from '@/lib/teacher-data';
import { getPbClient, validateActiveTeacher } from '@/lib/pb';
import { TeacherPortalClient } from '@/components/teacher/teacher-portal-client';
import type { StudentScheduleSlot } from '@/components/student/student-weekly-schedule';

export const metadata = {
  title: 'Faculty Portal — Abhigyan Academy',
  description: 'Dedicated individual teacher dashboard for lecture pacing and syllabus verification.',
};

export const dynamic = 'force-dynamic';

interface TeacherPageProps {
  searchParams: Promise<{ subject?: string; mustChangePin?: string }>;
}

export default async function TeacherPage({ searchParams }: TeacherPageProps) {
  const session = await getFacultySession();

  // If no faculty session or teacher is no longer active/valid, redirect to login
  if (!session || session.role !== 'faculty' || !session.teacherId) {
    redirect('/teacher/login');
  }
  const isTeacherValid = await validateActiveTeacher(session.teacherId);
  if (!isTeacherValid) {
    redirect('/teacher/login?error=account_inactive');
  }

  const resolvedParams = await searchParams;
  const subjectId = resolvedParams.subject;

  const data = await getTeacherDashboardData(session.teacherId, subjectId);

  if (!data) {
    redirect('/teacher/login');
  }

  const mustChangePin = false;

  const pb = await getPbClient();
  const ttList = await pb.collection('timetables').getFullList({
    filter: `teacher = "${session.teacherId}" && is_holiday = false && status != "cancelled"`,
    expand: 'course,subject,teacher,topic',
  }).catch(() => [] as any[]);
  const completedTimetableIds = new Set(
    (data.teachingRecords || [])
      .filter((r: any) => !r.is_voided && r.status === 'completed' && r.session_date === data.today && r.timetable_id)
      .map((r: any) => r.timetable_id)
  );
  const scheduleSlots: StudentScheduleSlot[] = ttList.map((t: any) => ({
    id: t.id,
    course_id: t.course,
    subject_id: t.subject,
    topic_id: t.topic,
    course_name: (t.expand as any)?.course?.name || '',
    course_code: (t.expand as any)?.course?.code || '',
    batch: t.batch || '',
    subject_name: (t.expand as any)?.subject?.name || '',
    teacher_name: (t.expand as any)?.teacher?.name || session.name,
    topic_name: (t.expand as any)?.topic?.name || '',
    day_of_week: Number(t.day_of_week || 1),
    specific_date: t.specific_date || '',
    start_time: t.start_time || '',
    end_time: t.end_time || '',
    status: t.status || 'scheduled',
    is_completed: completedTimetableIds.has(t.id),
  }));

  return (
    <TeacherPortalClient
      data={data}
      teacherName={session.name}
      mustChangePin={mustChangePin}
      scheduleSlots={scheduleSlots}
    />
  );
}
