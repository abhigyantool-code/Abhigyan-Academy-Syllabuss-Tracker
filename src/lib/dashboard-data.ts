import { getPbClient } from './pb';
import { getTodayIST } from './date-utils';
import { computeEffectiveThreshold, determineTopicStatus } from './coverage-calculator';

export interface DashboardCourse {
  id: string;
  name: string;
  code: string;
  sort_order: number;
}

export interface OverviewMetrics {
  totalTopics: number;
  coveredTopics: number;
  coveragePct: number;
  plannedTopics: number;
  plannedPct: number;
  variancePct: number;
  overdueCount: number;
  pendingReviewCount: number;
  enrolledStudents: number;
  totalClassesLogged: number;
  confirmationThreshold: number;
}

export interface PacingMetrics {
  dailyClassesCount: number;
  weeklyClassesCount: number;
  monthlyClassesCount: number;
  pendingTopicsCount: number;
}

export interface CrossClassComparisonItem {
  courseId: string;
  courseName: string;
  courseCode: string;
  totalTopics: number;
  coveredTopics: number;
  pendingTopics: number;
  coveragePct: number;
}

export interface AcademyCoverageSummary {
  totalTopics: number;
  coveredTopics: number;
  pendingTopics: number;
  overallCoveragePct: number;
}

export interface SubjectProgressItem {
  subject_id: string;
  course_id: string;
  subject_name: string;
  total_topics: number;
  planned_topics: number;
  covered_topics: number;
  planned_pct: number;
  actual_pct: number;
  variance_pct: number;
}

export interface TopicProgressItem {
  topic_id: string;
  subject_id: string;
  course_id: string;
  subject_name: string;
  course_name: string;
  topic_name: string;
  seq_no: number;
  target_date: string | null;
  covered_confirmations: number;
  partial_confirmations: number;
  first_date_taught: string | null;
  last_date_taught: string | null;
  effective_threshold: number;
  status: 'covered' | 'unverified' | 'in_progress' | 'overdue' | 'not_started';
  teacher_names?: string;
}

export interface TeacherScorecardItem {
  teacher_id: string;
  teacher_name: string;
  topics_covered: number;
  avg_lag_days: number;
  last_class_logged: string | null;
  classes_logged_this_month: number;
  subject_names?: string;
}

export interface TimelineDataPoint {
  date: string;
  plannedCumulative: number;
  actualCumulative: number;
}

export interface TeachingSessionItem {
  id: string;
  session_date: string;
  teacher_name: string;
  course_name: string;
  subject_name: string;
  topic_seq?: number;
  topic_name: string;
  session_type: string;
  status: string;
  remarks?: string | null;
  created_at: string;
}

export function isTestCourse(c: { code?: string; name?: string }): boolean {
  const code = (c.code || '').toUpperCase();
  const name = (c.name || '').toUpperCase();
  return (
    code === 'TEST_COURSE' ||
    code.startsWith('TEST_') ||
    code.startsWith('BOT_') ||
    code === 'SANDBOX' ||
    name.startsWith('ZZ_TEST') ||
    name.startsWith('BOT /') ||
    name.startsWith('TEST /') ||
    name.startsWith('TESTING SANDBOX')
  );
}

export function isTestAccount(name?: string, rollOrPhone?: string): boolean {
  const n = (name || '').toUpperCase();
  const r = (rollOrPhone || '').toUpperCase();
  return (
    n.startsWith('ZZ_TEST') ||
    n.startsWith('BOT') ||
    n.includes('TEST/BOT') ||
    r.startsWith('BOT') ||
    r.startsWith('TEST')
  );
}

export async function getActiveCourses(): Promise<DashboardCourse[]> {
  try {
    const pb = await getPbClient();
    const list = await pb.collection('courses').getFullList({
      filter: 'active = true',
      sort: 'sort_order',
    });
    return list.map((c) => ({
      id: c.id,
      name: c.name,
      code: c.code,
      sort_order: c.sort_order || 0,
    }));
  } catch (err) {
    console.error('[Dashboard] Failed to fetch active courses from PocketBase:', err);
    return [];
  }
}

export async function getDashboardData(courseId?: string, teacherId?: string) {
  try {
    const pb = await getPbClient();
    let courses = await getActiveCourses();

    let assignedSubjectIds: Set<string> | null = null;
    if (teacherId) {
      const tsList = await pb.collection('teacher_subjects').getFullList({
        filter: `teacher = "${teacherId}"`,
        expand: 'subject',
      });
      assignedSubjectIds = new Set(tsList.map((ts) => ts.subject));
      const assignedCourseIds = new Set(
        tsList.map((ts) => (ts.expand as any)?.subject?.course).filter(Boolean)
      );
      courses = courses.filter((c) => assignedCourseIds.has(c.id));
    }

    if (courses.length === 0) {
      return null;
    }

    const selectedCourse = courses.find((c) => c.id === courseId) || courses[0];
  const cId = selectedCourse.id;
  const today = getTodayIST();

  // Calculate 7-day bounds and month prefix for pacing metrics
  const now = new Date();
  const sevenDaysAgoDate = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  const sevenDaysAgo = sevenDaysAgoDate.toISOString().split('T')[0];
  const currentMonthPrefix = today.substring(0, 7); // YYYY-MM

  // 1. Settings & Enrollment Count
  const [settingsList, enrollments, pendingEntriesRes] = await Promise.all([
    pb.collection('course_settings').getFullList({ filter: `course = "${cId}"` }),
    pb.collection('enrollments').getFullList({ filter: `course = "${cId}"`, expand: 'student' }),
    pb.collection('entries').getList(1, 1, { filter: `course = "${cId}" && review_status = "pending"` }),
  ]);

  const activeEnrolledStudents = enrollments.filter((e) => (e.expand as any)?.student?.active).length;
  const enrolledCount = activeEnrolledStudents || enrollments.length;
  const pendingReviewCount = pendingEntriesRes.totalItems;
  const configuredThreshold = settingsList[0]?.confirmation_threshold || 5;
  const effectiveThreshold = computeEffectiveThreshold(configuredThreshold, enrolledCount);

  // 2. Fetch Subjects & Topics for selected course
  const teachingRecordsPromise = pb
    .collection('teaching_records')
    .getFullList({
      filter: teacherId
        ? `course = "${cId}" && teacher = "${teacherId}" && is_voided = false`
        : `course = "${cId}" && is_voided = false`,
      expand: 'teacher',
    })
    .catch((err) => {
      console.error(`[Dashboard] Failed to fetch course teaching records for course ${cId}:`, err);
      return [] as any[];
    });

  // All teaching records across the academy (or scoped to teacher) for pacing and cross-course analytics
  const allTeachingRecordsPromise = pb
    .collection('teaching_records')
    .getFullList({
      filter: teacherId ? `teacher = "${teacherId}" && is_voided = false` : `is_voided = false`,
      expand: 'teacher,course,subject,topic',
      sort: '-session_date',
    })
    .catch((err) => {
      console.error('[Dashboard] Failed to fetch all teaching records across academy:', err);
      return [] as any[];
    });

  // All topics and subjects across the academy for cross-class comparison
  const [
    rawSubjects,
    rawTopics,
    rawCourseEntries,
    teacherSubjects,
    courseTeachingRecords,
    allTeachingRecords,
    rawAllCoursesTopics,
  ] = await Promise.all([
    pb.collection('subjects').getFullList({ filter: `course = "${cId}"`, sort: 'sort_order' }),
    pb.collection('topics').getFullList({
      filter: `subject.course = "${cId}"`,
      sort: 'seq_no',
    }),
    pb.collection('entries').getFullList({
      filter: `course = "${cId}" && review_status != "rejected" && review_status != "VIOLATION"`,
    }),
    pb.collection('teacher_subjects').getFullList({
      filter: teacherId ? `subject.course = "${cId}" && teacher = "${teacherId}"` : `subject.course = "${cId}"`,
      expand: 'teacher',
    }),
    teachingRecordsPromise,
    allTeachingRecordsPromise,
    pb.collection('topics').getFullList({
      expand: 'subject',
      fields: 'id,subject,name,seq_no,target_date,expand.subject.course',
    }).catch((err) => {
      console.error('[Dashboard] Failed to fetch all courses topics:', err);
      return [] as any[];
    }),
  ]);

  const subjects = assignedSubjectIds
    ? rawSubjects.filter((s) => assignedSubjectIds!.has(s.id))
    : rawSubjects;
  const topics = assignedSubjectIds
    ? rawTopics.filter((t) => assignedSubjectIds!.has(t.subject))
    : rawTopics;
  const courseEntries = teacherId
    ? rawCourseEntries.filter((e) => e.teacher === teacherId || assignedSubjectIds?.has(e.subject))
    : rawCourseEntries;
  const allCoursesTopics = assignedSubjectIds
    ? rawAllCoursesTopics.filter((t) => assignedSubjectIds!.has(t.subject))
    : rawAllCoursesTopics;

  // Genuine teaching records for selected course (filter test teachers on genuine courses)
  const isSelectedTestCourse = isTestCourse(selectedCourse);
  const validCourseTeachingRecords = isSelectedTestCourse
    ? courseTeachingRecords
    : courseTeachingRecords.filter((tr) => {
        const teaObj = (tr.expand as any)?.teacher;
        return !isTestAccount(teaObj?.name, teaObj?.phone);
      });

  // Subject ID to Name map
  const subjectNameMap = new Map(subjects.map((s) => [s.id, s.name]));

  // Subject to Teacher Names map
  const subjectTeachersMap = new Map<string, Set<string>>();
  for (const ts of teacherSubjects) {
    const teacherName = (ts.expand as any)?.teacher?.name;
    if (teacherName) {
      if (!subjectTeachersMap.has(ts.subject)) {
        subjectTeachersMap.set(ts.subject, new Set());
      }
      subjectTeachersMap.get(ts.subject)!.add(teacherName);
    }
  }

  // Topic ID to stats map
  const topicStatsMap = new Map<
    string,
    {
      covered: Set<string>;
      partial: Set<string>;
      approved: boolean;
      firstDate: string | null;
      lastDate: string | null;
    }
  >();

  for (const ent of courseEntries) {
    if (!topicStatsMap.has(ent.topic)) {
      topicStatsMap.set(ent.topic, {
        covered: new Set(),
        partial: new Set(),
        approved: false,
        firstDate: null,
        lastDate: null,
      });
    }
    const stat = topicStatsMap.get(ent.topic)!;
    if (!teacherId) {
      if (ent.status === 'covered' && (ent.review_status === 'auto' || ent.review_status === 'approved' || ent.review_status === 'CLEARED')) {
        stat.covered.add(ent.student);
      }
      if (ent.status === 'partial' && (ent.review_status === 'auto' || ent.review_status === 'approved' || ent.review_status === 'CLEARED')) {
        stat.partial.add(ent.student);
      }
      if (ent.review_status === 'approved' && ent.status === 'covered') {
        stat.approved = true;
      }
    }

    if (ent.class_date) {
      if (!stat.firstDate || ent.class_date < stat.firstDate) stat.firstDate = ent.class_date;
      if (!stat.lastDate || ent.class_date > stat.lastDate) stat.lastDate = ent.class_date;
    }
  }

  // Combine teaching_records (genuine completed teaching records satisfy coverage directly)
  for (const tr of validCourseTeachingRecords) {
    if (!topicStatsMap.has(tr.topic)) {
      topicStatsMap.set(tr.topic, {
        covered: new Set(),
        partial: new Set(),
        approved: false,
        firstDate: null,
        lastDate: null,
      });
    }
    const stat = topicStatsMap.get(tr.topic)!;
    if (tr.status === 'completed' && !tr.is_voided) {
      stat.approved = true;
    }
    if (tr.session_date) {
      if (!stat.firstDate || tr.session_date < stat.firstDate) stat.firstDate = tr.session_date;
      if (!stat.lastDate || tr.session_date > stat.lastDate) stat.lastDate = tr.session_date;
    }
  }

  // Build Topic Progress
  const topicProgress: TopicProgressItem[] = topics.map((t) => {
    const stat = topicStatsMap.get(t.id);
    const coveredConfirmations = stat?.covered.size || 0;
    const partialConfirmations = stat?.partial.size || 0;
    const targetDate = t.target_date ? t.target_date.split(' ')[0] : null;

    const status = determineTopicStatus({
      hasAdminApproval: stat?.approved || false,
      coveredConfirmations,
      partialConfirmations,
      effectiveThreshold,
      targetDate,
      todayIST: today,
    });

    const teacherSet = subjectTeachersMap.get(t.subject);
    const teacherNames = teacherSet && teacherSet.size > 0 ? Array.from(teacherSet).join(', ') : 'Unassigned';

    return {
      topic_id: t.id,
      subject_id: t.subject,
      course_id: cId,
      subject_name: subjectNameMap.get(t.subject) || 'General',
      course_name: selectedCourse.name,
      topic_name: t.name,
      seq_no: t.seq_no,
      target_date: targetDate,
      covered_confirmations: coveredConfirmations,
      partial_confirmations: partialConfirmations,
      first_date_taught: stat?.firstDate || null,
      last_date_taught: stat?.lastDate || null,
      effective_threshold: effectiveThreshold,
      status,
      teacher_names: teacherNames,
    };
  });

  // Group by Subject for Subject Progress
  const subjectProgressMap = new Map<
    string,
    { total: number; planned: number; covered: number; name: string }
  >();

  for (const s of subjects) {
    subjectProgressMap.set(s.id, { total: 0, planned: 0, covered: 0, name: s.name });
  }

  for (const tp of topicProgress) {
    let sProg = subjectProgressMap.get(tp.subject_id);
    if (!sProg) {
      sProg = { total: 0, planned: 0, covered: 0, name: tp.subject_name };
      subjectProgressMap.set(tp.subject_id, sProg);
    }
    sProg.total++;
    if (tp.target_date && tp.target_date <= today) {
      sProg.planned++;
    }
    if (tp.status === 'covered') {
      sProg.covered++;
    }
  }

  const subjectProgress: SubjectProgressItem[] = Array.from(subjectProgressMap.entries()).map(
    ([sId, val]) => {
      const plannedPct = val.total > 0 ? Number(((val.planned / val.total) * 100).toFixed(1)) : 0;
      const actualPct = val.total > 0 ? Number(((val.covered / val.total) * 100).toFixed(1)) : 0;
      const variancePct = Number((actualPct - plannedPct).toFixed(1));

      return {
        subject_id: sId,
        course_id: cId,
        subject_name: val.name,
        total_topics: val.total,
        planned_topics: val.planned,
        covered_topics: val.covered,
        planned_pct: plannedPct,
        actual_pct: actualPct,
        variance_pct: variancePct,
      };
    }
  );

  // 4. Overview Metrics & Pacing for Selected Course
  const totalTopics = topicProgress.length;
  const coveredTopics = topicProgress.filter((t) => t.status === 'covered').length;
  const plannedTopics = topicProgress.filter(
    (t) => t.target_date !== null && t.target_date <= today
  ).length;
  const overdueCount = topicProgress.filter((t) => t.status === 'overdue').length;
  const pendingTopicsCount = totalTopics - coveredTopics;

  const coveragePct = totalTopics > 0 ? Number(((coveredTopics / totalTopics) * 100).toFixed(1)) : 0;
  const plannedPct = totalTopics > 0 ? Number(((plannedTopics / totalTopics) * 100).toFixed(1)) : 0;
  const variancePct = Number((coveragePct - plannedPct).toFixed(1));

  // Pacing calculations (daily, weekly, monthly classes)
  const dailyClassesSet = new Set<string>();
  const weeklyClassesSet = new Set<string>();
  const monthlyClassesSet = new Set<string>();

  for (const tr of validCourseTeachingRecords) {
    if (tr.teacher && tr.session_date && tr.status === 'completed' && !tr.is_voided) {
      const key = `${tr.teacher}_${tr.session_date}_${tr.topic}`;
      if (tr.session_date === today) dailyClassesSet.add(key);
      if (tr.session_date >= sevenDaysAgo) weeklyClassesSet.add(key);
      if (tr.session_date.startsWith(currentMonthPrefix)) monthlyClassesSet.add(key);
    }
  }

  for (const ent of courseEntries) {
    if (ent.teacher && ent.class_date) {
      const key = `${ent.teacher}_${ent.class_date}_${ent.topic}`;
      if (ent.class_date === today) dailyClassesSet.add(key);
      if (ent.class_date >= sevenDaysAgo) weeklyClassesSet.add(key);
      if (ent.class_date.startsWith(currentMonthPrefix)) monthlyClassesSet.add(key);
    }
  }

  const pacingMetrics: PacingMetrics = {
    dailyClassesCount: dailyClassesSet.size,
    weeklyClassesCount: weeklyClassesSet.size,
    monthlyClassesCount: monthlyClassesSet.size,
    pendingTopicsCount,
  };

  // Distinct classes logged = distinct (teacher, class_date)
  const distinctClasses = new Set<string>();
  for (const ent of courseEntries) {
    if (ent.teacher && ent.class_date) {
      distinctClasses.add(`${ent.teacher}_${ent.class_date}`);
    }
  }
  for (const tr of validCourseTeachingRecords) {
    if (tr.teacher && tr.session_date && tr.status === 'completed' && !tr.is_voided) {
      distinctClasses.add(`${tr.teacher}_${tr.session_date}`);
    }
  }

  const overviewMetrics: OverviewMetrics = {
    totalTopics,
    coveredTopics,
    coveragePct,
    plannedTopics,
    plannedPct,
    variancePct,
    overdueCount,
    pendingReviewCount,
    enrolledStudents: enrolledCount,
    totalClassesLogged: distinctClasses.size,
    confirmationThreshold: configuredThreshold,
  };

  // 5. Cross-Class Comparison & Academy-Wide Summary
  // Build covered topic set across all courses from teaching records and completed entries
  const allCoveredTopicIds = new Set<string>();
  for (const tr of allTeachingRecords) {
    const teaObj = (tr.expand as any)?.teacher;
    const courseObj = (tr.expand as any)?.course;
    // Exclude BOT accounts and test courses from genuine academic metrics
    if (isTestAccount(teaObj?.name, teaObj?.phone) || (courseObj && isTestCourse(courseObj))) {
      continue;
    }
    if (tr.topic && tr.status === 'completed' && !tr.is_voided) {
      allCoveredTopicIds.add(tr.topic);
    }
  }

  // Count topics per course
  const topicsByCourse = new Map<string, { total: number; covered: number }>();
  for (const c of courses) {
    topicsByCourse.set(c.id, { total: 0, covered: 0 });
  }

  for (const top of allCoursesTopics) {
    if (teacherId && assignedSubjectIds && !assignedSubjectIds.has(top.subject)) {
      continue;
    }
    const courseId = (top.expand as any)?.subject?.course;
    if (courseId && topicsByCourse.has(courseId)) {
      const stat = topicsByCourse.get(courseId)!;
      stat.total++;
      if (allCoveredTopicIds.has(top.id) || (courseId === cId && topicProgress.find((tp) => tp.topic_id === top.id)?.status === 'covered')) {
        stat.covered++;
      }
    }
  }

  // Ensure current selected course has exact calculated numbers
  if (topicsByCourse.has(cId)) {
    topicsByCourse.get(cId)!.total = totalTopics;
    topicsByCourse.get(cId)!.covered = coveredTopics;
  }

  let academyTotalTopics = 0;
  let academyCoveredTopics = 0;

  // Genuine academic courses only for academy-wide metrics and cross-class comparison
  const genuineCourses = courses.filter((c) => !isTestCourse(c));

  const crossClassComparison: CrossClassComparisonItem[] = genuineCourses.map((c) => {
    const stat = topicsByCourse.get(c.id) || { total: 0, covered: 0 };
    academyTotalTopics += stat.total;
    academyCoveredTopics += stat.covered;
    const pending = Math.max(0, stat.total - stat.covered);
    const pct = stat.total > 0 ? Number(((stat.covered / stat.total) * 100).toFixed(1)) : 0;
    return {
      courseId: c.id,
      courseName: c.name,
      courseCode: c.code,
      totalTopics: stat.total,
      coveredTopics: stat.covered,
      pendingTopics: pending,
      coveragePct: pct,
    };
  });

  const academyCoverage: AcademyCoverageSummary = {
    totalTopics: academyTotalTopics,
    coveredTopics: academyCoveredTopics,
    pendingTopics: Math.max(0, academyTotalTopics - academyCoveredTopics),
    overallCoveragePct: academyTotalTopics > 0 ? Number(((academyCoveredTopics / academyTotalTopics) * 100).toFixed(1)) : 0,
  };

  // 6. Teacher Scorecard for this course
  const teachers = await pb.collection('teachers').getFullList({ filter: 'active = true' });

  const teacherScorecard: TeacherScorecardItem[] = [];
  for (const tea of teachers) {
    if (teacherId && tea.id !== teacherId) {
      continue;
    }
    if (!isTestCourse(selectedCourse) && isTestAccount(tea.name, tea.phone)) {
      continue;
    }
    const teaEntries = courseEntries.filter((e) => e.teacher === tea.id);
    const teaTeachingRecs = validCourseTeachingRecords.filter((t) => t.teacher === tea.id && t.status === 'completed' && !t.is_voided);
    if (teaEntries.length === 0 && teaTeachingRecs.length === 0) continue;

    const coveredTopicIds = new Set<string>();
    let totalLagDays = 0;
    let lagCount = 0;
    let lastClassDate: string | null = null;
    const monthClasses = new Set<string>();

    for (const ent of teaEntries) {
      const topicObj = topics.find((t) => t.id === ent.topic);
      const isTopicCovered = topicProgress.find((tp) => tp.topic_id === ent.topic)?.status === 'covered';

      if (isTopicCovered) {
        coveredTopicIds.add(ent.topic);
        if (topicObj?.target_date && ent.class_date) {
          const tDate = new Date(topicObj.target_date.split(' ')[0]).getTime();
          const cDate = new Date(ent.class_date).getTime();
          const diffDays = Math.round((cDate - tDate) / (1000 * 60 * 60 * 24));
          totalLagDays += diffDays;
          lagCount++;
        }
      }

      if (ent.class_date) {
        if (!lastClassDate || ent.class_date > lastClassDate) {
          lastClassDate = ent.class_date;
        }
        if (ent.class_date.startsWith(currentMonthPrefix)) {
          monthClasses.add(`${ent.class_date}_${ent.subject}`);
        }
      }
    }

    for (const tr of teaTeachingRecs) {
      const topicObj = topics.find((t) => t.id === tr.topic);
      const isTopicCovered = topicProgress.find((tp) => tp.topic_id === tr.topic)?.status === 'covered';

      if (isTopicCovered) {
        coveredTopicIds.add(tr.topic);
        if (topicObj?.target_date && tr.session_date) {
          const tDate = new Date(topicObj.target_date.split(' ')[0]).getTime();
          const cDate = new Date(tr.session_date).getTime();
          const diffDays = Math.round((cDate - tDate) / (1000 * 60 * 60 * 24));
          totalLagDays += diffDays;
          lagCount++;
        }
      }

      if (tr.session_date) {
        if (!lastClassDate || tr.session_date > lastClassDate) {
          lastClassDate = tr.session_date;
        }
        if (tr.session_date.startsWith(currentMonthPrefix)) {
          monthClasses.add(`${tr.session_date}_${tr.subject}`);
        }
      }
    }

    const teaSubjects = new Set<string>();
    for (const ent of teaEntries) {
      const sName = subjectNameMap.get(ent.subject);
      if (sName) teaSubjects.add(sName);
    }
    for (const tr of teaTeachingRecs) {
      const sName = subjectNameMap.get(tr.subject);
      if (sName) teaSubjects.add(sName);
    }

    const avgLag = lagCount > 0 ? Number((totalLagDays / lagCount).toFixed(1)) : 0;

    teacherScorecard.push({
      teacher_id: tea.id,
      teacher_name: tea.name,
      topics_covered: coveredTopicIds.size,
      avg_lag_days: avgLag,
      last_class_logged: lastClassDate,
      classes_logged_this_month: monthClasses.size,
      subject_names: Array.from(teaSubjects).join(', '),
    });
  }

  teacherScorecard.sort((a, b) => b.topics_covered - a.topics_covered);

  // 7. Cumulative Planned vs Actual Timeline
  const allDatesSet = new Set<string>();
  topicProgress.forEach((t) => {
    if (t.target_date) allDatesSet.add(t.target_date);
    if (t.first_date_taught && t.status === 'covered') allDatesSet.add(t.first_date_taught);
  });
  allDatesSet.add(today);

  const sortedDates = Array.from(allDatesSet).sort();
  let plannedAcc = 0;
  let actualAcc = 0;
  const timelineData: TimelineDataPoint[] = [];

  sortedDates.forEach((d) => {
    const plannedOnDate = topicProgress.filter((t) => t.target_date === d).length;
    const actualOnDate = topicProgress.filter(
      (t) => t.first_date_taught === d && t.status === 'covered'
    ).length;
    plannedAcc += plannedOnDate;
    actualAcc += actualOnDate;

    timelineData.push({
      date: d,
      plannedCumulative: plannedAcc,
      actualCumulative: actualAcc,
    });
  });

  // 8. Genuine Teaching Sessions Activity (Completely Free from Private Student Data)
  // Queries completed teaching records for this course (or academy-wide if course has few)
  const isSelectedCourseTest = isTestCourse(selectedCourse);
  const filteredTeachingRecords = allTeachingRecords.filter((tr) => {
    if (isSelectedCourseTest) return true;
    const teaObj = (tr.expand as any)?.teacher;
    const courseObj = (tr.expand as any)?.course;
    return !isTestAccount(teaObj?.name, teaObj?.phone) && !(courseObj && isTestCourse(courseObj));
  });

  const courseTeachingSessions = filteredTeachingRecords.filter(
    (tr) => tr.course === cId || (tr.expand as any)?.course?.id === cId
  );
  const recordsToUse = courseTeachingSessions.length > 0 ? courseTeachingSessions : filteredTeachingRecords;

  const teachingSessions: TeachingSessionItem[] = recordsToUse.slice(0, 15).map((tr) => {
    const teacherObj = (tr.expand as any)?.teacher;
    const courseObj = (tr.expand as any)?.course;
    const subjectObj = (tr.expand as any)?.subject;
    const topicObj = (tr.expand as any)?.topic;

    return {
      id: tr.id,
      session_date: tr.session_date,
      teacher_name: teacherObj?.name || 'Faculty Member',
      course_name: courseObj?.name || selectedCourse.name,
      subject_name: subjectObj?.name || 'Assigned Subject',
      topic_seq: topicObj?.seq_no,
      topic_name: topicObj?.name || 'Lecture Topic',
      session_type: tr.session_type || 'lecture',
      status: tr.status || 'completed',
      remarks: tr.remarks || null,
      created_at: tr.created || tr.session_date,
    };
  });

    let teacherSchedule: {
      todayDow: number;
      weekDates: Array<{ dayOfWeek: number; date: string; label: string }>;
      weeklySchedule: Array<{
        id: string;
        day_of_week: number;
        specific_date: string;
        date: string;
        course_code: string;
        batch: string;
        subject_id: string;
        subject_name: string;
        topic_id: string;
        topic_name: string;
        start_time: string;
        end_time: string;
        durationMinutes: number;
        isCompleted: boolean;
      }>;
      totalTeachingHours: number;
      teachingMinutesByDate: Record<string, number>;
    } | null = null;

    if (teacherId) {
      const todayD = new Date(`${today}T12:00:00+05:30`);
      const todayDow = todayD.getUTCDay();
      const diffToMonday = todayDow === 0 ? 6 : todayDow - 1;
      const monday = new Date(todayD);
      monday.setUTCDate(todayD.getUTCDate() - diffToMonday);

      const dayNames = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
      const weekDates = dayNames.map((label, idx) => {
        const d = new Date(monday);
        d.setUTCDate(monday.getUTCDate() + idx);
        return {
          dayOfWeek: idx + 1,
          date: d.toISOString().slice(0, 10),
          label,
        };
      });
      const dateByDow = new Map(weekDates.map((w) => [w.dayOfWeek, w.date]));

      const activeRecords = allTeachingRecords.filter(
        (tr: any) => !tr.is_voided && tr.status === 'completed'
      );

      const teachingMinutesByDate: Record<string, number> = {};
      for (const tr of activeRecords) {
        const d = String(tr.session_date || '').split(' ')[0];
        if (d) {
          teachingMinutesByDate[d] = (teachingMinutesByDate[d] || 0) + Number(tr.duration_minutes || 60);
        }
      }

      const ttRes = await pb
        .collection('timetables')
        .getFullList({
          filter: `teacher = "${teacherId}" && is_holiday = false && status != "cancelled"`,
          expand: 'course,subject,topic',
          sort: 'day_of_week,start_time',
        })
        .catch(() => [] as any[]);

      const totalMinutes = activeRecords.reduce(
        (sum: number, tr: any) => sum + Number(tr.duration_minutes || 60),
        0
      );

      teacherSchedule = {
        todayDow,
        weekDates,
        weeklySchedule: ttRes.map((t: any) => {
          const dow = Number(t.day_of_week || 1);
          const itemDate = t.specific_date || dateByDow.get(dow) || today;
          const isCompleted = activeRecords.some((tr: any) => {
            const trDate = String(tr.session_date || '').split(' ')[0];
            if (trDate !== itemDate || tr.subject !== t.subject) return false;
            if (t.topic) return tr.topic === t.topic;
            return true;
          });
          let durationMinutes = 60;
          if (t.start_time && t.end_time) {
            const [sh, sm] = String(t.start_time).split(':').map(Number);
            const [eh, em] = String(t.end_time).split(':').map(Number);
            if (!Number.isNaN(sh) && !Number.isNaN(eh)) {
              const diff = (eh * 60 + (em || 0)) - (sh * 60 + (sm || 0));
              if (diff > 0) durationMinutes = diff;
            }
          }
          return {
            id: t.id,
            day_of_week: dow,
            specific_date: t.specific_date || '',
            date: itemDate,
            course_code: (t.expand as any)?.course?.code || '',
            batch: t.batch || '',
            subject_id: t.subject || '',
            subject_name: (t.expand as any)?.subject?.name || 'Subject',
            topic_id: t.topic || '',
            topic_name: (t.expand as any)?.topic?.name || '',
            start_time: t.start_time || '',
            end_time: t.end_time || '',
            durationMinutes,
            isCompleted,
          };
        }),
        totalTeachingHours: Number((totalMinutes / 60).toFixed(1)),
        teachingMinutesByDate,
      };
    }

    return {
      courses,
      selectedCourse,
      overviewMetrics,
      pacingMetrics,
      crossClassComparison,
      academyCoverage,
      subjectProgress,
      topicProgress,
      teacherScorecard,
      timelineData,
      teachingSessions,
      teacherSchedule,
      today,
    };
  } catch (err) {
    console.error('[Dashboard] Fatal error computing dashboard metrics:', err);
    return null;
  }
}
