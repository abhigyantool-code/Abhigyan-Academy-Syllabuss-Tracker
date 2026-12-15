import React from 'react';
import { requireAccess } from '@/lib/auth-guard';
import { redirect } from 'next/navigation';
import { getAdminExecutiveDashboardData } from '@/lib/admin-executive-data';
import { AdminExecutiveDashboard } from '@/components/dashboard/admin-executive-dashboard';

export const dynamic = 'force-dynamic';

interface DashboardPageProps {
  searchParams: Promise<{ course?: string }>;
}

export default async function DashboardPage({ searchParams }: DashboardPageProps) {
  // Enforce session access: Administrator accesses academy-wide executive dashboard;
  // Faculty is directed to /teacher.
  const access = await requireAccess('dashboard');
  if (access.user?.role === 'faculty') {
    redirect('/teacher');
  }

  const resolvedParams = await searchParams;
  const courseId = resolvedParams.course;
  const adminData = await getAdminExecutiveDashboardData(courseId);

  return <AdminExecutiveDashboard data={adminData} />;
}
