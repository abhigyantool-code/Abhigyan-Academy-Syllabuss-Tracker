import React from 'react';
import { getFacultySession } from '@/lib/session';
import { redirect } from 'next/navigation';
import { getTeacherDashboardData } from '@/lib/teacher-data';
import { getPbClient, validateActiveTeacher } from '@/lib/pb';
import { TeacherPortalClient } from '@/components/teacher/teacher-portal-client';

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

  return (
    <TeacherPortalClient
      data={data}
      teacherName={session.name}
      mustChangePin={mustChangePin}
    />
  );
}
