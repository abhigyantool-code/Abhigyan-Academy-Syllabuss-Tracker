import { getPbClient } from './pb';
import { getTodayIST } from './date-utils';

const SENSITIVE_AUDIT_KEYS = new Set([
  'pin',
  'pin_hash',
  'password',
  'newpin',
  'currentpin',
]);

function sanitizeAuditPayload(value: unknown, depth = 0): any {
  if (value === null || value === undefined) return value;
  if (depth > 8) return '[TRUNCATED]';
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeAuditPayload(item, depth + 1));
  }
  if (typeof value === 'object') {
    const out: Record<string, any> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_AUDIT_KEYS.has(k.toLowerCase())) {
        continue;
      }
      out[k] = sanitizeAuditPayload(v, depth + 1);
    }
    return out;
  }
  return value;
}

export async function getAdminInitialData() {
  const today = getTodayIST();

  try {
    const pb = await getPbClient();

    // 1. Courses with Settings
    const [courses, courseSettings] = await Promise.all([
      pb.collection('courses').getFullList({ sort: 'sort_order' }).catch((err) => {
        console.error('[AdminData] Failed to fetch courses:', err);
        return [] as any[];
      }),
      pb.collection('course_settings').getFullList().catch((err) => {
        console.error('[AdminData] Failed to fetch course_settings:', err);
        return [] as any[];
      }),
    ]);

    const settingsMap = new Map(courseSettings.map((s) => [s.course, s]));
    const coursesData = courses.map((c) => {
      const s = settingsMap.get(c.id);
      return {
        id: c.id,
        name: c.name,
        code: c.code,
        sort_order: c.sort_order || 0,
        active: c.active,
        created_at: c.created,
        confirmation_threshold: s?.confirmation_threshold || 5,
        daily_entry_cap: s?.daily_entry_cap || 6,
        code_ttl_minutes: s?.code_ttl_minutes || 60,
        require_class_code: s?.require_class_code ?? false,
      };
    }).sort(
      (a, b) =>
        (b.session_date || '').localeCompare(a.session_date || '') ||
        (b.created_at || '').localeCompare(a.created_at || '')
    );

    const courseMap = new Map(courses.map((c) => [c.id, c]));

    // 2. Subjects with Courses & Topics Count
    const [subjects, topics] = await Promise.all([
      pb.collection('subjects').getFullList({ sort: 'sort_order', expand: 'course' }).catch((err) => {
        console.error('[AdminData] Failed to fetch subjects:', err);
        return [] as any[];
      }),
      pb.collection('topics').getFullList({ sort: 'seq_no' }).catch((err) => {
        console.error('[AdminData] Failed to fetch topics:', err);
        return [] as any[];
      }),
    ]);

    const subjectTopicCountMap = new Map<string, number>();
    for (const t of topics) {
      subjectTopicCountMap.set(t.subject, (subjectTopicCountMap.get(t.subject) || 0) + 1);
    }

    const subjectsData = subjects.map((s) => {
      const course = (s.expand as any)?.course || courseMap.get(s.course);
      return {
        id: s.id,
        course_id: s.course,
        name: s.name,
        sort_order: s.sort_order || 0,
        course_name: course?.name || 'Unknown',
        course_code: course?.code || '',
        topics_count: subjectTopicCountMap.get(s.id) || 0,
      };
    }).sort(
      (a, b) =>
        (b.session_date || '').localeCompare(a.session_date || '') ||
        (b.created_at || '').localeCompare(a.created_at || '')
    );

    const subjectMap = new Map(subjects.map((s) => [s.id, s]));

    // 3. Topics Data
    const topicsData = topics.map((t) => {
      const sub = subjectMap.get(t.subject);
      const course = sub ? courseMap.get(sub.course) : null;
      return {
        id: t.id,
        subject_id: t.subject,
        name: t.name,
        seq_no: t.seq_no,
        target_date: t.target_date ? t.target_date.split(' ')[0] : null,
        notes: t.notes || null,
        subject_name: sub?.name || 'Unknown',
        course_id: sub?.course || '',
        course_code: course?.code || '',
      };
    }).sort(
      (a, b) =>
        (b.session_date || '').localeCompare(a.session_date || '') ||
        (b.created_at || '').localeCompare(a.created_at || '')
    );

    // 4. Teachers with Assigned Subjects
    const [teachers, teacherSubjects] = await Promise.all([
      pb.collection('teachers').getFullList({ sort: 'name' }).catch((err) => {
        console.error('[AdminData] Failed to fetch teachers:', err);
        return [] as any[];
      }),
      pb.collection('teacher_subjects').getFullList().catch((err) => {
        console.error('[AdminData] Failed to fetch teacher_subjects:', err);
        return [] as any[];
      }),
    ]);

    const teacherAssignedSubjectIds = new Map<string, string[]>();
    for (const ts of teacherSubjects) {
      if (!teacherAssignedSubjectIds.has(ts.teacher)) {
        teacherAssignedSubjectIds.set(ts.teacher, []);
      }
      teacherAssignedSubjectIds.get(ts.teacher)!.push(ts.subject);
    }

    const teachersData = teachers.map((tea) => {
      const assignedIds = teacherAssignedSubjectIds.get(tea.id) || [];
      const bySubName = new Map<string, string[]>();
      for (const sId of assignedIds) {
        const sub = subjectMap.get(sId);
        if (!sub) continue;
        const cCode = courseMap.get(sub.course)?.code;
        if (!bySubName.has(sub.name)) {
          bySubName.set(sub.name, []);
        }
        if (cCode && !bySubName.get(sub.name)!.includes(cCode)) {
          bySubName.get(sub.name)!.push(cCode);
        }
      }
      const assignedNames = Array.from(bySubName.entries()).map(([subName, codes]) =>
        codes.length > 0 ? `${subName} (${codes.join(', ')})` : subName
      );
      return {
        id: tea.id,
        name: tea.name,
        phone: tea.phone || null,
        active: tea.active,
        created_at: tea.created,
        assigned_subject_ids: assignedIds,
        assigned_subject_names: assignedNames.length > 0 ? assignedNames.join(', ') : 'None',
      };
    }).sort(
      (a, b) =>
        (b.session_date || '').localeCompare(a.session_date || '') ||
        (b.created_at || '').localeCompare(a.created_at || '')
    );

    // 5. Students with Enrolled Courses & Batches
    const [students, enrollments] = await Promise.all([
      pb.collection('students').getFullList({ sort: 'roll_no' }).catch((err) => {
        console.error('[AdminData] Failed to fetch students:', err);
        return [] as any[];
      }),
      pb.collection('enrollments').getFullList().catch((err) => {
        console.error('[AdminData] Failed to fetch enrollments:', err);
        return [] as any[];
      }),
    ]);

    const studentEnrollmentsMap = new Map<
      string,
      Array<{
        id: string;
        course: string;
        course_code: string;
        course_name: string;
        batch: string;
        active: boolean;
        created: string;
      }>
    >();
    for (const en of enrollments) {
      if (!studentEnrollmentsMap.has(en.student)) {
        studentEnrollmentsMap.set(en.student, []);
      }
      const c = courseMap.get(en.course);
      studentEnrollmentsMap.get(en.student)!.push({
        id: en.id,
        course: en.course,
        course_code: c?.code || '',
        course_name: c?.name || '',
        batch: en.batch || '',
        active: en.active !== false,
        created: en.created || '',
      });
    }

    const studentsData = students.map((stu) => {
      const stuEnrollments = studentEnrollmentsMap.get(stu.id) || [];
      const courseIds = stuEnrollments.map((en) => en.course);
      const courseCodes = stuEnrollments
        .map((en) => {
          const code = courseMap.get(en.course)?.code;
          if (!code) return null;
          return en.batch ? `${code} (${en.batch})` : code;
        })
        .filter(Boolean);
      return {
        id: stu.id,
        roll_no: stu.roll_no,
        name: stu.name,
        active: stu.active,
        created_at: stu.created,
        parent_phone: stu.parent_phone || '',
        enrolled_course_ids: courseIds,
        enrolled_course_codes: courseCodes.length > 0 ? courseCodes.join(', ') : 'None',
        enrollments: stuEnrollments,
      };
    }).sort(
      (a, b) =>
        (b.session_date || '').localeCompare(a.session_date || '') ||
        (b.created_at || '').localeCompare(a.created_at || '')
    );

    // 6. Active Class Codes
    const nowMs = Date.now();
    const classCodes = await pb
      .collection('class_codes')
      .getList(1, 30, {
        sort: '-created',
        expand: 'course',
      })
      .catch((err) => {
        console.error('[AdminData] Failed to fetch class_codes:', err);
        return { items: [] as any[] };
      });

    const classCodesData = classCodes.items.map((cc) => {
      const course = (cc.expand as any)?.course || courseMap.get(cc.course);
      const fromMs = cc.valid_from ? new Date(cc.valid_from.replace(' ', 'T')).getTime() : 0;
      const untilMs = cc.valid_until ? new Date(cc.valid_until.replace(' ', 'T')).getTime() : 0;
      const isActive = fromMs <= nowMs && untilMs >= nowMs;
      return {
        id: cc.id,
        course_id: cc.course,
        course_name: course?.name || 'Unknown',
        course_code: course?.code || '',
        batch: cc.batch || null,
        class_date: cc.class_date,
        code: cc.code,
        valid_from: cc.valid_from,
        valid_until: cc.valid_until,
        created_at: cc.created,
        is_active_now: isActive,
      };
    }).sort(
      (a, b) =>
        (b.session_date || '').localeCompare(a.session_date || '') ||
        (b.created_at || '').localeCompare(a.created_at || '')
    );

    // 7. Review Queue (Flagged Entries with review_status in pending/flagged)
    const reviewQueue = await pb
      .collection('entries')
      .getFullList({
        filter: 'review_status = "pending" || review_status = "FLAGGED" || review_status = "flagged"',
        sort: '-created',
        expand: 'student,teacher,subject,topic,course',
      })
      .catch((err) => {
        console.error('[AdminData] Failed to fetch reviewQueue:', err);
        return [] as any[];
      });

    const reviewQueueData = reviewQueue.map((e) => {
      const student = (e.expand as any)?.student;
      const teacher = (e.expand as any)?.teacher;
      const subject = (e.expand as any)?.subject;
      const topic = (e.expand as any)?.topic;
      const course = (e.expand as any)?.course;

      return {
        id: e.id,
        class_date: e.class_date,
        status: e.status,
        remarks: e.remarks || null,
        flags: Array.isArray(e.flags) ? e.flags : [],
        review_status: e.review_status,
        device_id: e.device_id,
        created_at: e.created,
        student_name: student?.name || 'Unknown',
        roll_no: student?.roll_no || '',
        teacher_name: teacher?.name || 'Unknown',
        subject_name: subject?.name || 'Unknown',
        topic_name: topic?.name || 'General Session (No Topic)',
        seq_no: topic?.seq_no || 0,
        course_name: course?.name || 'Unknown',
        course_code: course?.code || '',
      };
    }).sort(
      (a, b) =>
        (b.session_date || '').localeCompare(a.session_date || '') ||
        (b.created_at || '').localeCompare(a.created_at || '')
    );

    // 8. Audit Log & Full Teaching Records
    const [auditLogs, teachingRecordsRes] = await Promise.all([
      pb
        .collection('audit_log')
        .getList(1, 50, {
          sort: '-created',
        })
        .catch((err) => {
          console.error('[AdminData] Failed to fetch audit_log:', err);
          return { items: [] as any[] };
        }),
      pb
        .collection('teaching_records')
        .getFullList({
          sort: '-session_date',
          expand: 'teacher,subject,topic,course',
        })
        .catch((err) => {
          console.error('[AdminData] Failed to fetch teaching records:', err);
          return [] as any[];
        }),
    ]);

    const auditLogData = auditLogs.items.map((a) => ({
      id: a.id,
      actor_label: a.actor_label,
      action: a.action,
      entity: a.entity,
      entity_id: a.entity_id || null,
      before: sanitizeAuditPayload(a.before ?? null),
      after: sanitizeAuditPayload(a.after ?? null),
      created_at: a.created,
    }));

    const teachingRecordsData = teachingRecordsRes.map((tr) => {
      const teacher = (tr.expand as any)?.teacher;
      const subject = (tr.expand as any)?.subject;
      const topic = (tr.expand as any)?.topic;
      const course = (tr.expand as any)?.course;
      const trMatch = typeof tr.session_id === 'string' ? tr.session_id.match(/^TR_(\d+)_/) : null;
      const derivedCreated = tr.created || (trMatch ? new Date(Number(trMatch[1])).toISOString() : '');
      return {
        id: tr.id,
        session_date: tr.session_date ? String(tr.session_date).split(' ')[0] : '',
        status: tr.status || 'completed',
        remarks: tr.remarks || null,
        is_voided: Boolean(tr.is_voided),
        voided_by: tr.voided_by || null,
        void_reason: tr.void_reason || null,
        created_at: derivedCreated,
        teacher_id: tr.teacher,
        teacher_name: teacher?.name || 'Unknown Faculty',
        subject_id: tr.subject || '',
        subject_name: subject?.name || 'Unknown Subject',
        topic_id: tr.topic || '',
        topic_name: topic?.name || 'General Session (No Topic)',
        topic_seq: topic?.seq_no || 0,
        course_id: tr.course || '',
        course_code: course?.code || '',
        timetable_id: tr.timetable_id || '',
        batch: tr.batch || '',
        duration_minutes: Number(tr.duration_minutes) || 60,
      };
    }).sort(
      (a, b) =>
        (b.session_date || '').localeCompare(a.session_date || '') ||
        (b.created_at || '').localeCompare(a.created_at || '')
    );

    // 9. All Student Daily Logs (for Student Daily Logs & Reports)
    const allEntriesRes = await pb
      .collection('entries')
      .getFullList({
        sort: '-class_date,-created',
        expand: 'student,teacher,subject,topic,course',
      })
      .catch((err) => {
        console.error('[AdminData] Failed to fetch all student entries:', err);
        return [] as any[];
      });

    const allEntriesData = allEntriesRes.map((e) => {
      const student = (e.expand as any)?.student;
      const teacher = (e.expand as any)?.teacher;
      const subject = (e.expand as any)?.subject;
      const topic = (e.expand as any)?.topic;
      const course = (e.expand as any)?.course;

      return {
        id: e.id,
        class_date: e.class_date ? String(e.class_date).split(' ')[0] : '',
        status: e.status || 'covered',
        remarks: e.remarks || null,
        review_status: e.review_status || 'auto',
        homework_status: e.homework_status || 'Not Assigned',
        student_id: e.student,
        student_name: student?.name || 'Unknown Student',
        student_roll: student?.roll_no || '',
        teacher_id: e.teacher,
        teacher_name: teacher?.name || 'Unknown Faculty',
        subject_id: e.subject,
        subject_name: subject?.name || 'Unknown Subject',
        topic_id: e.topic,
        topic_name: topic?.name || 'General Session (No Topic)',
        topic_seq: topic?.seq_no || 0,
        course_id: e.course,
        course_code: course?.code || '',
        course_name: course?.name || 'Unknown Course',
        created_at: e.created,
      };
    }).sort(
      (a, b) =>
        (b.session_date || '').localeCompare(a.session_date || '') ||
        (b.created_at || '').localeCompare(a.created_at || '')
    );

    // 10. Part 2 Collections: Timetables, Staff, Employee Attendance, Salary Adjustments, Snapshots
    const [timetablesRes, staffRes, empAttendanceRes, salaryAdjRes, snapshotsRes] = await Promise.all([
      pb.collection('timetables').getFullList({ expand: 'course,teacher,subject,topic' }).catch(() => [] as any[]),
      pb.collection('staff').getFullList({ sort: 'name' }).catch(() => [] as any[]),
      pb.collection('employee_attendance').getFullList({ sort: '-attendance_date' }).catch(() => [] as any[]),
      pb.collection('salary_adjustments').getFullList({ sort: '-month' }).catch(() => [] as any[]),
      pb.collection('payroll_snapshots').getFullList({ sort: '-month' }).catch(() => [] as any[]),
    ]);

    const timetablesData = timetablesRes.map((t) => ({
      id: t.id,
      course_id: t.course,
      course_code: (t.expand as any)?.course?.code || '',
      course_name: (t.expand as any)?.course?.name || '',
      batch: t.batch || '',
      teacher_id: t.teacher || '',
      teacher_name: (t.expand as any)?.teacher?.name || '',
      subject_id: t.subject || '',
      subject_name: (t.expand as any)?.subject?.name || '',
      topic_id: t.topic || '',
      topic_name: (t.expand as any)?.topic?.name || '',
      day_of_week: Number(t.day_of_week || 1),
      specific_date: t.specific_date || '',
      start_time: t.start_time || '',
      end_time: t.end_time || '',
      is_holiday: Boolean(t.is_holiday),
      status: t.status || 'scheduled',
      notes: t.notes || '',
    }));

    const staffData = staffRes.map((s) => ({
      id: s.id,
      name: s.name,
      role: s.role || 'staff',
      teacher_id: s.teacher || '',
      phone: s.phone || '',
      salary_type: s.salary_type || 'fixed_monthly',
      base_rate: Number(s.base_rate || 0),
      active: Boolean(s.active),
      unpaid_deduction_rate:
        s.unpaid_deduction_rate !== undefined && s.unpaid_deduction_rate !== null
          ? Number(s.unpaid_deduction_rate)
          : undefined,
      retention_start_month: s.retention_start_month || undefined,
      payroll_mode: (s.payroll_mode as 'manual' | 'automatic') || 'manual',
    }));

    const payrollSnapshotsData = snapshotsRes.map((snap) => ({
      id: snap.id,
      staff_id: snap.staff,
      month: snap.month,
      payroll_mode: (snap.payroll_mode as 'manual' | 'automatic') || 'manual',
      manual_payable_units: Number(snap.manual_payable_units || 0),
      payable_units: Number(snap.payable_units || 0),
      base_earnings: Number(snap.base_earnings || 0),
      attendance_deduction: Number(snap.attendance_deduction || 0),
      bonuses: Number(snap.bonuses || 0),
      deductions: Number(snap.deductions || 0),
      current_80_payout: Number(snap.current_80_payout || 0),
      current_20_retained: Number(snap.current_20_retained || 0),
      previous_retention_released: Number(snap.previous_retention_released || 0),
      net_payable: Number(snap.net_payable || 0),
      status: (snap.status as 'draft' | 'reviewed' | 'finalised' | 'paid') || 'draft',
      paid_date: snap.paid_date || '',
      notes: snap.notes || '',
    }));

    const empAttendanceData = empAttendanceRes.map((a) => ({
      id: a.id,
      staff_id: a.staff,
      attendance_date: a.attendance_date,
      status: a.status || 'present',
      hours_worked: Number(a.hours_worked || 0),
      notes: a.notes || '',
    }));

    const salaryAdjustmentsData = salaryAdjRes.map((adj) => ({
      id: adj.id,
      staff_id: adj.staff,
      month: adj.month,
      type: adj.type || 'bonus',
      amount: Number(adj.amount || 0),
      reason: adj.reason || '',
    }));

    return {
      today,
      courses: coursesData,
      subjects: subjectsData,
      topics: topicsData,
      teachers: teachersData,
      students: studentsData,
      classCodes: classCodesData,
      reviewQueue: reviewQueueData,
      auditLog: auditLogData,
      teachingRecords: teachingRecordsData,
      allEntries: allEntriesData,
      timetables: timetablesData,
      staff: staffData,
      employeeAttendance: empAttendanceData,
      salaryAdjustments: salaryAdjustmentsData,
      payrollSnapshots: payrollSnapshotsData,
    };
  } catch (err) {
    console.error('[AdminData] Fatal error loading admin initial data (degraded gracefully):', err);
    return {
      today,
      courses: [],
      subjects: [],
      topics: [],
      teachers: [],
      students: [],
      classCodes: [],
      reviewQueue: [],
      auditLog: [],
      teachingRecords: [],
      allEntries: [],
      timetables: [],
      staff: [],
      employeeAttendance: [],
      salaryAdjustments: [],
      payrollSnapshots: [],
    };
  }
}
