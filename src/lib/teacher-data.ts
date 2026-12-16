import { getPbClient } from './pb';
import { getTodayIST, TIMEZONE_IST } from './date-utils';
import { computeEffectiveThreshold, determineTopicStatus } from './coverage-calculator';
import type { StudentScheduleSlot } from '@/components/student/student-weekly-schedule';

export interface TeacherAssignedSubject {
  subject_id: string;
  subject_name: string;
  course_id: string;
  course_name: string;
  course_code: string;
  total_topics: number;
  covered_topics: number;
  progress_pct: number;
  enrolled_students?: number;
}

export interface TeacherRecentEntry {
  id: string;
  class_date: string;
  status: string;
  review_status: string;
  remarks: string | null;
  created_at: string;
  student_name: string;
  student_roll: string;
  subject_name: string;
  topic_id: string;
  topic_name: string;
  topic_seq: number;
  course_code: string;
}

export interface TeacherScheduleItem {
  id: string;
  day_of_week: number;
  specific_date: string;
  course_code: string;
  batch: string;
  subject_id: string;
  subject_name: string;
  topic_name: string;
  start_time: string;
  end_time: string;
  status: string;
  isCompleted: boolean;
  isPast?: boolean;
}

export interface TeacherTeachingRecordItem {
  id: string;
  session_date: string;
  status: string;
  remarks: string | null;
  is_voided: boolean;
  void_reason: string | null;
  created_at: string;
  subject_name: string;
  topic_id: string;
  topic_name: string;
  topic_seq: number;
  course_code: string;
  course_id: string;
  subject_id: string;
  timetable_id: string;
  batch?: string;
}

export interface TeacherTopicItem {
  id: string;
  subject_id: string;
  course_id: string;
  name: string;
  seq_no: number;
  target_date: string | null;
  notes: string | null;
  status: 'covered' | 'in_progress' | 'overdue' | 'not_started';
  student_confirmations: number;
}

export interface TeacherTeachingProgressSummary {
  weekStart: string;
  weekEnd: string;
  totalScheduledInWeek: number;
  completedCount: number;
  upcomingCount: number;
  pastUncompletedCount: number;
}

export interface TeacherMonthlySummary {
  month: string;
  completedSessions: number;
  distinctTopicsTaught: number;
  topicFreeSessions: number;
  scheduledSlots: number;
  studentLogsCount: number;
}

export interface TeacherDashboardData {
  teacher: {
    id: string;
    name: string;
    phone: string | null;
  };
  subjects: TeacherAssignedSubject[];
  selectedSubjectId: string;
  selectedCourseId: string;
  topics: TeacherTopicItem[];
  recentStudentLogs: TeacherRecentEntry[];
  teachingRecords?: TeacherTeachingRecordItem[];
  todaySchedule?: TeacherScheduleItem[];
  weeklySchedule?: TeacherScheduleItem[];
  scheduleSlots?: StudentScheduleSlot[];
  teachingProgress?: TeacherTeachingProgressSummary;
  monthlySummary?: TeacherMonthlySummary;
  today: string;
}

function getCurrentTimeIST(): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: TIMEZONE_IST,
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
  }).formatToParts(new Date());
  const hh = parts.find((p) => p.type === 'hour')?.value || '00';
  const mm = parts.find((p) => p.type === 'minute')?.value || '00';
  return `${hh}:${mm}`;
}

function getWeekBoundsIST(today: string): { weekStart: string; weekEnd: string; dowToDate: Map<number, string> } {
  const base = new Date(`${today}T12:00:00+05:30`);
  const currentDow = base.getUTCDay() === 0 ? 7 : base.getUTCDay();
  const monday = new Date(base.getTime() - (currentDow - 1) * 86400000);
  const dowToDate = new Map<number, string>();
  for (let dow = 1; dow <= 6; dow++) {
    const dt = new Date(monday.getTime() + (dow - 1) * 86400000);
    dowToDate.set(dow, dt.toISOString().slice(0, 10));
  }
  return {
    weekStart: dowToDate.get(1) || today,
    weekEnd: dowToDate.get(6) || today,
    dowToDate,
  };
}

export async function getTeacherDashboardData(
  teacherId: string,
  subjectId?: string
): Promise<TeacherDashboardData | null> {
  const today = getTodayIST();
  const currentMonth = today.slice(0, 7);
  const nowTimeIST = getCurrentTimeIST();
  const { weekStart, weekEnd, dowToDate } = getWeekBoundsIST(today);
  const pb = await getPbClient();

  // 1. Fetch Teacher Profile
  let teacher: any;
  try {
    teacher = await pb.collection('teachers').getOne(teacherId);
  } catch {
    return null;
  }

  // 2. Fetch Assigned Subjects with Courses
  const teacherSubjects = await pb.collection('teacher_subjects').getFullList({
    filter: pb.filter('teacher = {:teacherId}', { teacherId }),
    expand: 'subject.course',
  });

  if (teacherSubjects.length === 0) {
    return {
      teacher: { id: teacher.id, name: teacher.name, phone: teacher.phone || null },
      subjects: [],
      selectedSubjectId: '',
      selectedCourseId: '',
      topics: [],
      recentStudentLogs: [],
      teachingRecords: [],
      todaySchedule: [],
      weeklySchedule: [],
      scheduleSlots: [],
      teachingProgress: {
        weekStart,
        weekEnd,
        totalScheduledInWeek: 0,
        completedCount: 0,
        upcomingCount: 0,
        pastUncompletedCount: 0,
      },
      monthlySummary: {
        month: currentMonth,
        completedSessions: 0,
        distinctTopicsTaught: 0,
        topicFreeSessions: 0,
        scheduledSlots: 0,
        studentLogsCount: 0,
      },
      today,
    };
  }

  // Group by distinct subjects
  const subjectMap = new Map<string, any>();
  for (const ts of teacherSubjects) {
    const sub = (ts.expand as any)?.subject;
    const course = sub?.expand?.course;
    if (sub && course && course.active) {
      subjectMap.set(sub.id, { sub, course });
    }
  }

  // Fetch all enrollments to know student counts per course
  const enrollments = await pb.collection('enrollments').getFullList();
  const courseEnrollmentCount = new Map<string, number>();
  for (const en of enrollments) {
    courseEnrollmentCount.set(en.course, (courseEnrollmentCount.get(en.course) || 0) + 1);
  }

  // Fetch course settings for confirmation thresholds
  const courseSettingsList = await pb.collection('course_settings').getFullList();
  const settingsMap = new Map(courseSettingsList.map((s) => [s.course, s]));

  const subjectIds = Array.from(subjectMap.keys());
  const subjectParams: Record<string, string> = {};
  const subjectFilterExpr = subjectIds
    .map((id, idx) => {
      const key = `sid_${idx}`;
      subjectParams[key] = id;
      return `subject = {:${key}}`;
    })
    .join(' || ');
  const subjectFilter = subjectIds.length > 0 ? pb.filter(subjectFilterExpr, subjectParams) : 'id = ""';

  const teachingRecordsPromise =
    subjectIds.length > 0
      ? pb
          .collection('teaching_records')
          .getFullList({
            filter: `(${subjectFilter}) && is_voided = false`,
          })
          .catch((err) => {
            console.error('[TeacherData] Failed to fetch teaching records for teacher subjects:', err);
            return [] as any[];
          })
      : Promise.resolve([] as any[]);

  const [allTopics, allTeachingRecords] = await Promise.all([
    subjectIds.length > 0
      ? pb.collection('topics').getFullList({
          filter: subjectFilter,
          sort: 'seq_no',
        })
      : Promise.resolve([] as any[]),
    teachingRecordsPromise,
  ]);

  const topicsBySubject = new Map<string, any[]>();
  for (const t of allTopics) {
    if (!topicsBySubject.has(t.subject)) topicsBySubject.set(t.subject, []);
    topicsBySubject.get(t.subject)!.push(t);
  }

  const teachingRecordsBySubject = new Map<string, any[]>();
  for (const tr of allTeachingRecords) {
    if (!teachingRecordsBySubject.has(tr.subject)) teachingRecordsBySubject.set(tr.subject, []);
    teachingRecordsBySubject.get(tr.subject)!.push(tr);
  }

  const subjects: TeacherAssignedSubject[] = [];

  for (const [sId, { sub, course }] of subjectMap.entries()) {
    const subTopics = topicsBySubject.get(sId) || [];
    const teachingRecs = teachingRecordsBySubject.get(sId) || [];
    const enrolled = courseEnrollmentCount.get(course.id) || 10;

    // Only completed, non-voided teaching_records (Mark Taught) mark a topic as covered
    const coveredTopicIds = new Set<string>();
    for (const tr of teachingRecs) {
      if (tr.topic && tr.status === 'completed' && !tr.is_voided) {
        coveredTopicIds.add(tr.topic);
      }
    }

    let coveredCount = 0;
    for (const t of subTopics) {
      if (coveredTopicIds.has(t.id)) coveredCount++;
    }

    const total = subTopics.length;
    const pct = total > 0 ? Math.round((coveredCount / total) * 100) : 0;

    subjects.push({
      subject_id: sub.id,
      subject_name: sub.name,
      course_id: course.id,
      course_name: course.name,
      course_code: course.code,
      total_topics: total,
      covered_topics: coveredCount,
      progress_pct: pct,
      enrolled_students: enrolled,
    });
  }

  const activeSubject = subjects.find((s) => s.subject_id === subjectId) || subjects[0];
  const selectedSubjectId = activeSubject?.subject_id || '';
  const selectedCourseId = activeSubject?.course_id || '';

  // 3. Detailed topic line items for selected subject
  let topics: TeacherTopicItem[] = [];
  if (selectedSubjectId) {
    const rawTopics = topicsBySubject.get(selectedSubjectId) || [];
    const teachingRecs = teachingRecordsBySubject.get(selectedSubjectId) || [];

    const enrolled = courseEnrollmentCount.get(selectedCourseId) || 10;
    const thresholdSetting = settingsMap.get(selectedCourseId)?.confirmation_threshold || 5;
    const effectiveThreshold = computeEffectiveThreshold(thresholdSetting, enrolled);

    const coveredTopicIds = new Set<string>();
    for (const tr of teachingRecs) {
      if (tr.topic && tr.status === 'completed' && !tr.is_voided) {
        coveredTopicIds.add(tr.topic);
      }
    }

    topics = rawTopics.map((t) => {
      const hasApproved = coveredTopicIds.has(t.id);
      const targetDate = t.target_date ? t.target_date.split(' ')[0] : null;

      const rawStatus = determineTopicStatus({
        hasAdminApproval: hasApproved,
        coveredConfirmations: 0,
        partialConfirmations: 0,
        effectiveThreshold,
        targetDate,
        todayIST: today,
      });

      const normalizedStatus = rawStatus === 'unverified' ? 'in_progress' : rawStatus;

      return {
        id: t.id,
        subject_id: t.subject,
        course_id: selectedCourseId,
        name: t.name,
        seq_no: t.seq_no,
        target_date: targetDate,
        notes: t.notes || null,
        status: normalizedStatus as any,
        student_confirmations: 0,
      };
    });
  }

  // 4. Fetch teacher's student logs (read-only), ALL teacher's teaching records, and teacher's timetable (single fetch)
  const [allTeacherLogs, allTeacherTeachingRecs, timetablesRes] = await Promise.all([
    pb
      .collection('entries')
      .getFullList({
        filter: pb.filter('teacher = {:teacherId}', { teacherId }),
        sort: '-created',
        expand: 'student,subject,topic,course',
      })
      .catch(() => [] as any[]),
    pb
      .collection('teaching_records')
      .getFullList({
        filter: pb.filter('teacher = {:teacherId}', { teacherId }),
        sort: '-session_date',
        expand: 'subject,topic,course',
      })
      .catch((err) => {
        console.error(`[TeacherData] Failed to fetch teaching records for teacher ${teacherId}:`, err);
        return [] as any[];
      }),
    pb
      .collection('timetables')
      .getFullList({
        filter: pb.filter('teacher = {:teacherId} && is_holiday = false && status != "cancelled"', { teacherId }),
        expand: 'course,subject,teacher,topic',
        sort: 'day_of_week,start_time',
      })
      .catch(() => [] as any[]),
  ]);

  const recentStudentLogs: TeacherRecentEntry[] = allTeacherLogs.slice(0, 40).map((r) => {
    const student = (r.expand as any)?.student;
    const subject = (r.expand as any)?.subject;
    const topic = (r.expand as any)?.topic;
    const course = (r.expand as any)?.course;

    return {
      id: r.id,
      class_date: r.class_date || '',
      status: r.status,
      review_status: r.review_status || 'auto',
      remarks: r.remarks || null,
      created_at: r.created,
      student_name: student?.name || 'Unknown Student',
      student_roll: student?.roll_no || '',
      subject_name: subject?.name || '',
      topic_id: topic?.id || r.topic || '',
      topic_name: topic?.name || '',
      topic_seq: topic?.seq_no || 0,
      course_code: course?.code || '',
    };
  });

  const teachingRecords: TeacherTeachingRecordItem[] = allTeacherTeachingRecs.map((tr) => {
    const subject = (tr.expand as any)?.subject;
    const topic = (tr.expand as any)?.topic;
    const course = (tr.expand as any)?.course;

    return {
      id: tr.id,
      session_date: tr.session_date ? String(tr.session_date).split(' ')[0] : '',
      status: tr.status || 'completed',
      remarks: tr.remarks || null,
      is_voided: Boolean(tr.is_voided),
      void_reason: tr.void_reason || null,
      created_at: tr.created,
      subject_name: subject?.name || '',
      topic_id: topic?.id || tr.topic || '',
      topic_name: topic?.name || '',
      topic_seq: topic?.seq_no || 0,
      course_code: course?.code || '',
      course_id: tr.course || course?.id || '',
      subject_id: tr.subject || subject?.id || '',
      timetable_id: tr.timetable_id || '',
      batch: tr.batch || '',
    };
  });

  // Exact timetable_id matching across ALL non-voided completed teaching_records (never subject-wide fallback, never today-only)
  const completedTimetableIds = new Set(
    teachingRecords
      .filter((tr) => !tr.is_voided && tr.status === 'completed' && Boolean(tr.timetable_id))
      .map((tr) => tr.timetable_id)
  );
  const completedSubjectDateKeys = new Set(
    teachingRecords
      .filter((tr) => !tr.is_voided && tr.status === 'completed')
      .map((tr) => `${tr.course_id}|${tr.subject_id}|${tr.session_date}`)
  );

  const todayDow = new Date(`${today}T12:00:00+05:30`).getUTCDay(); // 0=Sun..6=Sat

  const scheduleSlots: StudentScheduleSlot[] = timetablesRes.map((t: any) => {
    const slotDate = t.specific_date ? String(t.specific_date).slice(0, 10) : '';
    const isCompleted =
      completedTimetableIds.has(t.id) ||
      (Boolean(slotDate) && completedSubjectDateKeys.has(`${t.course}|${t.subject}|${slotDate}`));
    return {
      id: t.id,
    course_id: t.course,
    subject_id: t.subject,
    topic_id: t.topic || '',
    course_name: (t.expand as any)?.course?.name || '',
    course_code: (t.expand as any)?.course?.code || '',
    batch: t.batch || '',
    subject_name: (t.expand as any)?.subject?.name || 'Subject',
    teacher_name: (t.expand as any)?.teacher?.name || teacher.name,
    topic_name: (t.expand as any)?.topic?.name || '',
    day_of_week: Number(t.day_of_week || 1),
    specific_date: t.specific_date ? String(t.specific_date).slice(0, 10) : '',
    start_time: t.start_time || '',
    end_time: t.end_time || '',
    status: t.status || 'scheduled',
    is_completed: isCompleted,
    };
  });

  const isSlotPast = (slotDate: string, endTime: string) => {
    if (!slotDate) return false;
    if (slotDate < today) return true;
    if (slotDate > today) return false;
    return Boolean(endTime && endTime < nowTimeIST);
  };

  const weeklySchedule: TeacherScheduleItem[] = scheduleSlots.map((slot) => {
    const effectiveDate = slot.specific_date || dowToDate.get(slot.day_of_week) || '';
    return {
      id: slot.id,
      day_of_week: slot.day_of_week,
      specific_date: slot.specific_date,
      course_code: slot.course_code,
      batch: slot.batch,
      subject_id: slot.subject_id || '',
      subject_name: slot.subject_name,
      topic_name: slot.topic_name,
      start_time: slot.start_time,
      end_time: slot.end_time,
      status: slot.status,
      isCompleted: slot.is_completed,
      isPast: isSlotPast(effectiveDate, slot.end_time),
    };
  });

  const todaySchedule = weeklySchedule.filter(
    (item) => item.specific_date === today || (!item.specific_date && item.day_of_week === todayDow)
  );

  // Current week Teaching Progress: upcoming (!isPast && !isCompleted) != missed; past uncompleted (isPast && !isCompleted) = Pending/Unrecorded
  const currentWeekSlots = scheduleSlots.filter((slot) => {
    if (slot.specific_date) {
      return slot.specific_date >= weekStart && slot.specific_date <= weekEnd;
    }
    return slot.day_of_week >= 1 && slot.day_of_week <= 6;
  });

  let weekCompleted = 0;
  let weekUpcoming = 0;
  let weekPastUncompleted = 0;
  for (const slot of currentWeekSlots) {
    if (slot.is_completed) {
      weekCompleted++;
    } else {
      const effectiveDate = slot.specific_date || dowToDate.get(slot.day_of_week) || '';
      if (isSlotPast(effectiveDate, slot.end_time)) {
        weekPastUncompleted++;
      } else {
        weekUpcoming++;
      }
    }
  }

  // Monthly Summary: keep Teacher Performance strictly separate from Student Engagement
  const activeMonthRecords = teachingRecords.filter(
    (tr) => !tr.is_voided && tr.status === 'completed' && tr.session_date.startsWith(currentMonth)
  );
  const distinctTopicsInMonth = new Set(
    activeMonthRecords.map((tr) => tr.topic_id).filter(Boolean)
  );
  const topicFreeInMonth = activeMonthRecords.filter((tr) => !tr.topic_id).length;
  const scheduledSlotsInMonth = scheduleSlots.filter(
    (slot) => !slot.specific_date || slot.specific_date.startsWith(currentMonth)
  ).length;
  const studentLogsInMonth = allTeacherLogs.filter(
    (ent: any) =>
      String(ent.class_date || '').startsWith(currentMonth) &&
      ent.review_status !== 'rejected' &&
      ent.review_status !== 'VIOLATION'
  ).length;

  return {
    teacher: {
      id: teacher.id,
      name: teacher.name,
      phone: teacher.phone || null,
    },
    subjects,
    selectedSubjectId,
    selectedCourseId,
    topics,
    recentStudentLogs,
    teachingRecords,
    todaySchedule,
    weeklySchedule,
    scheduleSlots,
    teachingProgress: {
      weekStart,
      weekEnd,
      totalScheduledInWeek: currentWeekSlots.length,
      completedCount: weekCompleted,
      upcomingCount: weekUpcoming,
      pastUncompletedCount: weekPastUncompleted,
    },
    monthlySummary: {
      month: currentMonth,
      completedSessions: activeMonthRecords.length,
      distinctTopicsTaught: distinctTopicsInMonth.size,
      topicFreeSessions: topicFreeInMonth,
      scheduledSlots: scheduledSlotsInMonth,
      studentLogsCount: studentLogsInMonth,
    },
    today,
  };
}
