import React from 'react';
import { getPbClient, validateActiveTeacher } from '@/lib/pb';
import { getFacultySession } from '@/lib/session';
import { redirect } from 'next/navigation';
import { TeacherLoginForm } from '@/components/auth/teacher-login-form';
import { UserCheck } from 'lucide-react';

export const metadata = {
  title: 'Faculty Login — Abhigyan Academy',
  description: 'Sign in to access your teacher workspace, lecture pacing tracker, and syllabus endorsements.',
};

export const dynamic = 'force-dynamic';

export default async function TeacherLoginPage({
  searchParams,
}: {
  searchParams?: Promise<{ error?: string }>;
}) {
  const session = await getFacultySession();
  if (session && session.role === 'faculty' && session.teacherId) {
    const isValid = await validateActiveTeacher(session.teacherId);
    if (isValid) {
      redirect('/teacher');
    }
  }
  const resolvedParams = searchParams ? await searchParams : {};
  const accountInactiveError = resolvedParams?.error === 'account_inactive';

  // Fetch active teachers for faculty selection
  let teachers: { id: string; name: string; phone: string | null; subjects: string }[] = [];
  try {
    const pb = await getPbClient();
    const [teachersList, teacherSubjectsList] = await Promise.all([
      pb.collection('teachers').getFullList({
        filter: 'active = true',
        sort: 'name',
      }),
      pb.collection('teacher_subjects').getFullList({
        expand: 'subject',
      }),
    ]);

    const teacherSubMap = new Map<string, Set<string>>();
    for (const ts of teacherSubjectsList) {
      const tId = ts.teacher;
      const subName = (ts.expand as any)?.subject?.name;
      if (tId && subName) {
        if (!teacherSubMap.has(tId)) {
          teacherSubMap.set(tId, new Set());
        }
        teacherSubMap.get(tId)!.add(subName);
      }
    }

    teachers = teachersList.map((t) => {
      const subNames = teacherSubMap.get(t.id);
      const subjectsStr = subNames && subNames.size > 0
        ? Array.from(subNames).sort().join(', ')
        : 'General Faculty';
      return {
        id: t.id,
        name: t.name,
        phone: t.phone || null,
        subjects: subjectsStr,
      };
    });
  } catch (err) {
    console.error('Failed to load teachers for faculty login page:', err);
  }

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 flex flex-col justify-center items-center p-4 font-sans selection:bg-indigo-500/30 selection:text-indigo-200">
      <div className="w-full max-w-md space-y-6">
        {/* Brand Header */}
        <div className="text-center space-y-2">
          <div className="inline-flex w-14 h-14 rounded-2xl bg-gradient-to-tr from-indigo-600 via-indigo-500 to-violet-500 text-white items-center justify-center font-black text-xl shadow-xl shadow-indigo-600/20 ring-1 ring-white/20 mb-2">
            <UserCheck className="w-8 h-8 text-white" />
          </div>
          <h1 className="text-2xl font-black text-white tracking-tight">
            ABHIGYAN ACADEMY
          </h1>
          <p className="text-xs text-zinc-400">
            Faculty Workspace &bull; Lecture Pacing &amp; Syllabus Verification
          </p>
        </div>

        {/* Login Card - Strictly Faculty Mode */}
        <div className="bg-zinc-900/80 backdrop-blur-xl border border-zinc-800/80 rounded-3xl p-6 sm:p-8 shadow-2xl space-y-6">
          {accountInactiveError && (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-300">
              Your faculty account is no longer active or could not be verified. Please contact the administrator.
            </div>
          )}
          <TeacherLoginForm teachers={teachers} portalMode="faculty" />
        </div>

        {/* Footer info */}
        <div className="text-center text-xs text-zinc-600">
          <span>Defence Exam Coaching Curriculum Tracker &bull; Faculty Portal &bull; IST</span>
        </div>
      </div>
    </div>
  );
}
