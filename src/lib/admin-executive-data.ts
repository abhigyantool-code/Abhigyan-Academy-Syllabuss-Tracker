import { getPbClient } from './pb';
import { getTodayIST } from './date-utils';
import { isTestCourse, isTestAccount } from './dashboard-data';

export interface AdminExecutiveKpis {
  totalActiveStudents: number;
  totalActiveTeachers: number;
  totalActiveCourses: number;
  totalSubjects: number;
  totalTopics: number;
  coveredTopics: number;
  remainingTopics: number;
  overallCoveragePct: number;
  totalTeachingSessions: number;
  totalTeachingHours: number;
}

export interface AdminCourseProgressItem {
  courseId: string;
  courseName: string;
  courseCode: string;
  enrolledStudents: number;
  subjectCount: number;
  totalTopics: number;
  coveredTopics: number;
  remainingTopics: number;
  coveragePct: number;
  completedSessions: number;
}

export interface AdminFacultyPerformanceItem {
  teacherId: string;
  teacherName: string;
  subjects: string[];
  completedSessions: number;
  teachingHours: number;
  scheduledClassesToday: number;
  completedClassesToday: number;
}

export interface AdminAttendanceSummary {
  date: string;
  isNonOperatingDay: boolean;
  eligibleStudents: number;
  presentStudents: number;
  absentStudents: number;
  attendancePct: number;
  totalLogsSubmitted: number;
}

export interface AdminScheduleOverview {
  date: string;
  scheduledToday: number;
  completedToday: number;
  pendingToday: number;
  scheduledHoursToday: number;
  completedHoursToday: number;
}

export interface AdminExecutiveDashboardData {
  today: string;
  selectedCourseId: string;
  courses: Array<{ id: string; name: string; code: string }>;
  kpis: AdminExecutiveKpis;
  courseProgress: AdminCourseProgressItem[];
  facultyPerformance: AdminFacultyPerformanceItem[];
  attendance: AdminAttendanceSummary;
  schedule: AdminScheduleOverview;
}

function parseDurationMinutes(start?: string, end?: string, fallbackMinutes = 60): number {
  if (!start || !end) return fallbackMinutes;
  const [sh, sm] = start.split(':').map(Number);
  const [eh, em] = end.split(':').map(Number);
  if (Number.isNaN(sh) || Number.isNaN(sm) || Number.isNaN(eh) || Number.isNaN(em)) return fallbackMinutes;
  const diff = eh * 60 + em - (sh * 60 + sm);
  return diff > 0 ? diff : fallbackMinutes;
}

export async function getAdminExecutiveDashboardData(courseFilter?: string): Promise<AdminExecutiveDashboardData> {
  const pb = await getPbClient();
  const today = getTodayIST();
  const d = new Date(`${today}T12:00:00+05:30`);
  const dow = d.getUTCDay();
  const isSunday = dow === 0;

  const [
    allCourses,
    allSubjects,
    allTopics,
    allTeachers,
    allTeacherSubjects,
    allStudents,
    allEnrollments,
    allTeachingRecords,
    allEntries,
    allTimetables,
  ] = await Promise.all([
    pb.collection('courses').getFullList({ filter: 'active = true', sort: 'name' }),
    pb.collection('subjects').getFullList({ sort: 'sort_order,name' }),
    pb.collection('topics').getFullList(),
    pb.collection('teachers').getFullList({ filter: 'active = true', sort: 'name' }),
    pb.collection('teacher_subjects').getFullList({ expand: 'subject' }),
    pb.collection('students').getFullList({ filter: 'active = true' }),
    pb.collection('enrollments').getFullList(),
    pb.collection('teaching_records').getFullList({ filter: 'is_voided = false' }),
    pb.collection('entries').getFullList({ filter: `class_date = "${today}"` }),
    pb.collection('timetables').getFullList().catch(() => []),
  ]);

  const genuineCourses = allCourses.filter((c: any) => !isTestCourse(c));
  const genuineCourseIds = new Set(genuineCourses.map((c: any) => c.id));
  const selectedCourseId = courseFilter && genuineCourseIds.has(courseFilter) ? courseFilter : 'ALL';

  const genuineTeachers = allTeachers.filter((t: any) => !isTestAccount(t.name, t.phone));
  const genuineStudents = allStudents.filter(
    (s: any) => !isTestAccount(s.name, s.roll_no) && !isTestAccount(s.name, s.phone)
  );
  const genuineStudentIds = new Set(genuineStudents.map((s: any) => s.id));
  const genuineStudentMap = new Map(genuineStudents.map((s: any) => [s.id, s]));

  // Filter subjects & topics to genuine courses (and optional selectedCourseId)
  const activeSubjects = allSubjects.filter(
    (s: any) => genuineCourseIds.has(s.course) && (selectedCourseId === 'ALL' || s.course === selectedCourseId)
  );
  const activeSubjectIds = new Set(activeSubjects.map((s: any) => s.id));
  const activeTopics = allTopics.filter((t: any) => activeSubjectIds.has(t.subject));

  // Covered topic IDs from non-voided completed teaching_records
  const coveredTopicIds = new Set<string>();
  const genuineTeachingRecords = allTeachingRecords.filter((tr: any) => {
    if (!genuineCourseIds.has(tr.course)) return false;
    if (selectedCourseId !== 'ALL' && tr.course !== selectedCourseId) return false;
    return true;
  });

  let totalTeachingMinutes = 0;
  for (const tr of genuineTeachingRecords) {
    if (tr.topic && tr.status === 'completed') {
      coveredTopicIds.add(tr.topic);
    }
    totalTeachingMinutes += Number(tr.duration_minutes) || 60;
  }

  const totalTopics = activeTopics.length;
  const coveredTopics = activeTopics.filter((t: any) => coveredTopicIds.has(t.id)).length;
  const remainingTopics = Math.max(0, totalTopics - coveredTopics);
  const overallCoveragePct = totalTopics > 0 ? Number(((coveredTopics / totalTopics) * 100).toFixed(1)) : 0;

  // Course-wise progress
  const courseProgress: AdminCourseProgressItem[] = genuineCourses.map((c: any) => {
    const cSubjects = allSubjects.filter((s: any) => s.course === c.id);
    const cSubIds = new Set(cSubjects.map((s: any) => s.id));
    const cTopics = allTopics.filter((t: any) => cSubIds.has(t.subject));
    const cCovered = cTopics.filter((t: any) => coveredTopicIds.has(t.id)).length;
    const cEnrolled = new Set(
      allEnrollments
        .filter((e: any) => e.active !== false && e.course === c.id && genuineStudentIds.has(e.student))
        .map((e: any) => e.student)
    ).size;
    const cSessions = allTeachingRecords.filter((tr: any) => tr.course === c.id && tr.status === 'completed').length;
    return {
      courseId: c.id,
      courseName: c.name,
      courseCode: c.code,
      enrolledStudents: cEnrolled,
      subjectCount: cSubjects.length,
      totalTopics: cTopics.length,
      coveredTopics: cCovered,
      remainingTopics: Math.max(0, cTopics.length - cCovered),
      coveragePct: cTopics.length > 0 ? Number(((cCovered / cTopics.length) * 100).toFixed(1)) : 0,
      completedSessions: cSessions,
    };
  });

  // Schedule today across academy
  const holidayCourses = new Set<string>();
  let hasGlobalHoliday = false;
  for (const t of allTimetables as any[]) {
    if (t.is_holiday && (t.specific_date === today || (!t.specific_date && t.day_of_week === dow))) {
      if (!t.course) hasGlobalHoliday = true;
      else holidayCourses.add(t.course);
    }
  }

  const todaySlots = isSunday || hasGlobalHoliday
    ? []
    : (allTimetables as any[]).filter((t) => {
        if (t.is_holiday || t.status === 'cancelled') return false;
        if (!genuineCourseIds.has(t.course) || holidayCourses.has(t.course)) return false;
        if (selectedCourseId !== 'ALL' && t.course !== selectedCourseId) return false;
        return t.specific_date === today || (!t.specific_date && t.day_of_week === dow);
      });

  const todayRecords = genuineTeachingRecords.filter(
    (tr: any) => String(tr.session_date || '').split(' ')[0] === today && tr.status === 'completed'
  );
  const completedTimetableIds = new Set(todayRecords.map((tr: any) => tr.timetable_id).filter(Boolean));
  const isSlotCompleted = (slot: any) => completedTimetableIds.has(slot.id);

  let completedToday = 0;
  let scheduledHoursToday = 0;
  let completedHoursToday = 0;
  for (const slot of todaySlots) {
    const hrs = parseDurationMinutes(slot.start_time, slot.end_time, 60) / 60;
    scheduledHoursToday += hrs;
    if (isSlotCompleted(slot)) {
      completedToday++;
      completedHoursToday += hrs;
    }
  }

  // Faculty performance
  const facultyPerformance: AdminFacultyPerformanceItem[] = genuineTeachers.map((tea: any) => {
    const subs = Array.from(
      new Set(
        allTeacherSubjects
          .filter((ts: any) => ts.teacher === tea.id)
          .map((ts: any) => (ts.expand as any)?.subject?.name)
          .filter(Boolean)
      )
    ) as string[];
    const teaRecords = genuineTeachingRecords.filter((tr: any) => tr.teacher === tea.id && tr.status === 'completed');
    const teaMinutes = teaRecords.reduce((acc: number, r: any) => acc + (Number(r.duration_minutes) || 60), 0);
    const teaSlotsToday = todaySlots.filter((s: any) => s.teacher === tea.id);
    const teaCompletedToday = teaSlotsToday.filter((s: any) => isSlotCompleted(s)).length;

    return {
      teacherId: tea.id,
      teacherName: tea.name,
      subjects: subs,
      completedSessions: teaRecords.length,
      teachingHours: Number((teaMinutes / 60).toFixed(1)),
      scheduledClassesToday: teaSlotsToday.length,
      completedClassesToday: teaCompletedToday,
    };
  });

  // Attendance summary for today (per (course_id, batch) enrollment pair matching scheduled slots)
  const isNonOperatingDay = isSunday || hasGlobalHoliday || todaySlots.length === 0;
  const eligibleStudentIds = new Set<string>();
  if (!isNonOperatingDay) {
    for (const enr of allEnrollments as any[]) {
      if (enr.active === false) continue;
      if (!genuineStudentIds.has(enr.student)) continue;
      if (selectedCourseId !== 'ALL' && enr.course !== selectedCourseId) continue;

      const stu = genuineStudentMap.get(enr.student);
      if (!stu) continue;
      if (stu.created && String(stu.created).slice(0, 10) > today) continue;
      if (enr.created && String(enr.created).slice(0, 10) > today) continue;

      const enrBatch = String(enr.batch || '').trim().toLowerCase();
      const hasMatchingSlot = todaySlots.some((slot: any) => {
        if (slot.course !== enr.course) return false;
        const slotBatch = String(slot.batch || '').trim().toLowerCase();
        return !slotBatch || slotBatch === enrBatch;
      });
      if (hasMatchingSlot) {
        eligibleStudentIds.add(enr.student);
      }
    }
  }
  const filteredTodayEntries = (allEntries as any[]).filter(
    (e) =>
      genuineStudentIds.has(e.student) &&
      (selectedCourseId === 'ALL' || e.course === selectedCourseId)
  );
  const presentIds = new Set(
    filteredTodayEntries
      .filter(
        (e) =>
          eligibleStudentIds.has(e.student) &&
          e.review_status !== 'VIOLATION' &&
          e.review_status !== 'rejected'
      )
      .map((e) => e.student)
  );
  const eligibleCount = eligibleStudentIds.size;
  const presentCount = presentIds.size;
  const absentCount = Math.max(0, eligibleCount - presentCount);

  return {
    today,
    selectedCourseId,
    courses: genuineCourses.map((c: any) => ({ id: c.id, name: c.name, code: c.code })),
    kpis: {
      totalActiveStudents: genuineStudents.length,
      totalActiveTeachers: genuineTeachers.length,
      totalActiveCourses: genuineCourses.length,
      totalSubjects: activeSubjects.length,
      totalTopics,
      coveredTopics,
      remainingTopics,
      overallCoveragePct,
      totalTeachingSessions: genuineTeachingRecords.filter((tr: any) => tr.status === 'completed').length,
      totalTeachingHours: Number((totalTeachingMinutes / 60).toFixed(1)),
    },
    courseProgress,
    facultyPerformance,
    attendance: {
      date: today,
      isNonOperatingDay,
      eligibleStudents: eligibleCount,
      presentStudents: presentCount,
      absentStudents: absentCount,
      attendancePct: eligibleCount > 0 ? Number(((presentCount / eligibleCount) * 100).toFixed(1)) : 0,
      totalLogsSubmitted: filteredTodayEntries.length,
    },
    schedule: {
      date: today,
      scheduledToday: todaySlots.length,
      completedToday,
      pendingToday: Math.max(0, todaySlots.length - completedToday),
      scheduledHoursToday: Number(scheduledHoursToday.toFixed(1)),
      completedHoursToday: Number(completedHoursToday.toFixed(1)),
    },
  };
}
