'use server';

import { getPbClient } from '@/lib/pb';
import {
  createSession,
  destroyStudentSession,
  destroyTeacherSession,
  destroyAdminSession,
  destroyAllSessions,
  getSession,
  getStudentSession,
  getFacultySession,
  getAdminSession,
} from '@/lib/session';
import { logAudit } from '@/lib/audit';
import { getTodayIST } from '@/lib/date-utils';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { headers } from 'next/headers';
import {
  safeCompare,
  checkStudentPinRateLimit,
  checkTeacherPinRateLimit,
  recordPinFailure,
  recordPinSuccess,
  recordTeacherPinFailure,
  recordTeacherPinSuccess,
  releasePinAttempt,
  releaseTeacherPinAttempt,
  getClientIp,
  isIpRateLimited,
  checkAdminRateLimit,
  recordAdminFailure,
  recordAdminSuccess,
} from '@/lib/rate-limit';
import { verifyPinDual, hashPin } from '@/lib/pin-hash';
import { verifyStudent } from '@/lib/student-guard';

const timetableLocks = new Map<string, Promise<void>>();
const teacherDayLocks = new Map<string, Promise<void>>();

async function withKeyedLock<T>(
  lockMap: Map<string, Promise<void>>,
  key: string,
  fn: () => Promise<T>
): Promise<T> {
  const prev = lockMap.get(key) ?? Promise.resolve();
  let release!: () => void;
  const next = new Promise<void>((resolve) => {
    release = resolve;
  });
  const tail = prev.then(() => next, () => next);
  lockMap.set(key, tail);
  try {
    await prev.catch(() => {});
    return await fn();
  } finally {
    release();
    if (lockMap.get(key) === tail) {
      lockMap.delete(key);
    }
  }
}

function computeSlotDurationMinutes(startTime?: string, endTime?: string): number {
  if (!startTime || !endTime) return 60;
  const parseMinutes = (t: string): number | null => {
    const m = /^(\d{1,2}):(\d{2})$/.exec(t.trim());
    if (!m) return null;
    const h = Number(m[1]);
    const min = Number(m[2]);
    if (h < 0 || h > 23 || min < 0 || min > 59) return null;
    return h * 60 + min;
  };
  const s = parseMinutes(startTime);
  const e = parseMinutes(endTime);
  if (s !== null && e !== null && e > s) {
    return e - s;
  }
  return 60;
}

function isUniqueConstraintError(err: unknown, indexHint?: string): boolean {
  const e = (err || {}) as any;
  const status = e?.status ?? e?.response?.status;
  const rawText = JSON.stringify({
    message: e?.message || '',
    respMsg: e?.response?.message || '',
    data: e?.data || e?.response?.data || {},
  });
  if (indexHint && rawText.includes(indexHint)) return true;
  if (status === 400 && /UNIQUE constraint failed|validation_not_unique|must be unique/i.test(rawText)) {
    return true;
  }
  return /UNIQUE constraint failed/i.test(rawText);
}

export async function teacherLoginAction(
  teacherId: string,
  pin: string
): Promise<{ success: boolean; error?: string; mustChangePin?: boolean }> {
  let clientIp = '127.0.0.1';
  try {
    const headerList = await headers();
    clientIp = getClientIp(headerList);
  } catch {
    // In test or non-HTTP environments
  }

  // Pre-flight IP rate limit check (isolated for faculty role)
  const ipCheck = isIpRateLimited(clientIp, 'teacher');
  if (!ipCheck.allowed) {
    return { success: false, error: ipCheck.error || 'Too many requests from your network. Please wait.' };
  }

  let inFlightReserved = false;
  let resolvedTeacherId = teacherId;

  try {
    if (!teacherId || !pin) {
      return { success: false, error: 'Please select your faculty profile and enter your PIN.' };
    }
    if (!/^\d{4}$/.test(pin.trim())) {
      return { success: false, error: 'PIN must be exactly 4 numeric digits.' };
    }

    const pb = await getPbClient();

    let teacher: any;
    try {
      teacher = await pb.collection('teachers').getOne(teacherId);
    } catch {
      recordTeacherPinFailure(`unknown_teacher:${teacherId}`, clientIp);
      return { success: false, error: 'Incorrect PIN. Please try again.' };
    }

    resolvedTeacherId = teacher.id;

    if (!teacher.active) {
      return { success: false, error: 'This faculty account is deactivated. Please contact the administrator.' };
    }

    // Rate limit check before verifying PIN (Layer 1 account & Layer 2 IP protection)
    const rateCheck = checkTeacherPinRateLimit(teacher.id, clientIp);
    if (!rateCheck.allowed) {
      return { success: false, error: rateCheck.error || 'Too many failed login attempts. Account temporarily locked.' };
    }
    inFlightReserved = true;

    // Timing-safe dual verification (scrypt hash or plaintext fallback)
    const verification = await verifyPinDual(pin.trim(), teacher.pin_hash, teacher.pin);
    if (!verification.valid) {
      inFlightReserved = false;
      recordTeacherPinFailure(teacher.id, clientIp);
      return { success: false, error: 'Incorrect PIN. Please try again.' };
    }

    inFlightReserved = false;
    recordTeacherPinSuccess(teacher.id, clientIp);

    // Opportunistic hash upgrade if authenticated via plaintext
    if (verification.needsMigration) {
      try {
        const newHash = await hashPin(pin.trim());
        await pb.collection('teachers').update(teacher.id, { pin: '', pin_hash: newHash });
      } catch (err) {
        console.warn('Teacher PIN hash opportunistic migration deferred:', err);
      }
    }

    // Create session (no mandatory first-login PIN rotation)
    const mustRotatePin = false;
    await createSession({
      userId: teacher.id,
      role: 'faculty',
      name: teacher.name,
      teacherId: teacher.id,
      mustChangePin: mustRotatePin,
    });

    await logAudit({
      actorLabel: `Teacher: ${teacher.name}`,
      action: 'TEACHER_LOGIN',
      entity: 'teachers',
      entityId: teacher.id,
      after: { name: teacher.name, loggedInAt: new Date().toISOString() },
    });

    revalidatePath('/teacher');
    return { success: true, mustChangePin: mustRotatePin };
  } catch (err: any) {
    if (inFlightReserved) {
      releaseTeacherPinAttempt(resolvedTeacherId, clientIp);
    }
    console.error('teacherLoginAction error:', err);
    return { success: false, error: 'An unexpected server error occurred. Please try again or contact the administrator.' };
  }
}

export async function adminLoginAction(password: string): Promise<{ success: boolean; error?: string }> {
  try {
    if (!password) {
      return { success: false, error: 'Please enter the Director Master Password.' };
    }

    let clientIp = '127.0.0.1';
    try {
      const headerList = await headers();
      clientIp = getClientIp(headerList);
    } catch {
      // In test or non-HTTP environments
    }

    // Check admin login rate limit per IP
    const adminRateCheck = checkAdminRateLimit(clientIp);
    if (!adminRateCheck.allowed) {
      return { success: false, error: adminRateCheck.error || 'Too many failed admin login attempts. Please wait.' };
    }

    const masterPassword = process.env.ADMIN_MASTER_PASSWORD;
    if (!masterPassword) {
      console.error('FATAL: ADMIN_MASTER_PASSWORD is not configured in environment variables.');
      return { success: false, error: 'Authentication service configuration error. Please contact administrator.' };
    }

    if (!safeCompare(password.trim(), masterPassword.trim())) {
      recordAdminFailure(clientIp);
      return { success: false, error: 'Incorrect Director Master Password. Access denied.' };
    }

    recordAdminSuccess(clientIp);

    // Create admin session
    await createSession({
      userId: 'admin-director-root',
      role: 'admin',
      name: 'Academy Director',
    });

    await logAudit({
      actorLabel: 'Admin: Academy Director',
      action: 'ADMIN_LOGIN',
      entity: 'admin',
      entityId: 'admin-director-root',
      after: { loggedInAt: new Date().toISOString() },
    });

    revalidatePath('/admin');
    revalidatePath('/dashboard');
    return { success: true };
  } catch (err: any) {
    console.error('adminLoginAction error:', err);
    return { success: false, error: 'An unexpected server error occurred. Please try again or contact the administrator.' };
  }
}

export async function logoutStudentAction() {
  const session = await getStudentSession();
  if (session) {
    await logAudit({
      actorLabel: `Student: ${session.name || session.userId}`,
      action: 'LOGOUT',
      entity: 'student',
      entityId: session.userId,
    });
  }
  await destroyStudentSession();
  redirect('/student/login');
}

export async function logoutTeacherAction() {
  const session = await getFacultySession();
  if (session) {
    await logAudit({
      actorLabel: `Teacher: ${session.name || session.userId}`,
      action: 'LOGOUT',
      entity: 'faculty',
      entityId: session.userId,
    });
  }
  await destroyTeacherSession();
  redirect('/teacher/login');
}
export const logoutFacultyAction = logoutTeacherAction;

export async function logoutAdminAction() {
  const session = await getAdminSession();
  if (session) {
    await logAudit({
      actorLabel: `Admin: ${session.name || 'Academy Director'}`,
      action: 'LOGOUT',
      entity: 'admin',
      entityId: session.userId,
    });
  }
  await destroyAdminSession();
  redirect('/admin/login');
}

export async function logoutAllAction() {
  await destroyAllSessions();
  redirect('/login');
}

export async function logoutAction(roleOrFormData?: unknown) {
  let role: string | undefined;
  if (typeof roleOrFormData === 'string') {
    role = roleOrFormData;
  } else if (roleOrFormData && typeof (roleOrFormData as any).get === 'function') {
    const formRole = (roleOrFormData as any).get('role');
    if (typeof formRole === 'string') {
      role = formRole;
    }
  }

  if (role === 'student') {
    return logoutStudentAction();
  }
  if (role === 'faculty') {
    return logoutTeacherAction();
  }
  if (role === 'admin') {
    return logoutAdminAction();
  }

  // Context-aware lookup via referer header
  try {
    const headerList = await headers();
    const referer = headerList.get('referer') || '';
    if (referer.includes('/student')) {
      return logoutStudentAction();
    }
    if (referer.includes('/admin')) {
      return logoutAdminAction();
    }
    if (referer.includes('/teacher')) {
      return logoutTeacherAction();
    }
    if (referer.includes('/dashboard')) {
      const facultySess = await getFacultySession();
      if (facultySess) return logoutTeacherAction();
      const adminSess = await getAdminSession();
      if (adminSess) return logoutAdminAction();
    }
  } catch {}

  // If specific role session exists, log out without cascading to other portals.
  // Never wipe all portals when a user logs out of one portal.
  const [studentSess, facultySess, adminSess] = await Promise.all([
    getStudentSession(),
    getFacultySession(),
    getAdminSession(),
  ]);

  if (studentSess) return logoutStudentAction();
  if (facultySess) return logoutTeacherAction();
  if (adminSess) return logoutAdminAction();

  await destroyAllSessions();
  redirect('/login');
}

export async function teacherEndorseTopicAction(
  topicId: string,
  subjectId: string,
  courseId: string,
  remarks?: string,
  timetableId?: string
): Promise<{ success: boolean; alreadyRecorded?: boolean; recordId?: string }> {
  const session = await getFacultySession();
  if (!session || session.role !== 'faculty' || !session.teacherId) {
    throw new Error('Unauthorized. Please log in as faculty.');
  }

  const teacherId = session.teacherId;
  const today = getTodayIST();
  const pb = await getPbClient();

  const cleanTimetableId = typeof timetableId === 'string' ? timetableId.trim() : '';
  const cleanTopicId = typeof topicId === 'string' ? topicId.trim() : '';
  const cleanSubjectId = typeof subjectId === 'string' ? subjectId.trim() : '';
  const cleanCourseId = typeof courseId === 'string' ? courseId.trim() : '';

  let effectiveCourseId = cleanCourseId;
  let effectiveSubjectId = cleanSubjectId;
  let effectiveBatch = '';
  let effectiveTopicId = cleanTopicId;
  let sessionDate = today;
  let durationMinutes = 60;

  // 1. If timetableId is provided, authoritatively load slot and validate ownership/eligibility
  if (cleanTimetableId) {
    const slot = await pb.collection('timetables').getOne(cleanTimetableId).catch(() => null);
    if (!slot || slot.teacher !== teacherId) {
      throw new Error('Forbidden: You are not assigned to this scheduled class.');
    }
    if (slot.is_holiday || slot.status === 'cancelled') {
      throw new Error('Cannot mark a holiday or cancelled class as taught.');
    }
    if (slot.specific_date) {
      sessionDate = String(slot.specific_date).slice(0, 10);
      if (sessionDate > today) {
        throw new Error('Cannot mark a future scheduled class as taught.');
      }
    }

    if (cleanCourseId && slot.course && cleanCourseId !== slot.course) {
      throw new Error('Course mismatch for this scheduled class.');
    }
    if (cleanSubjectId && slot.subject && cleanSubjectId !== slot.subject) {
      throw new Error('Subject mismatch for this scheduled class.');
    }
    if (slot.topic && cleanTopicId && slot.topic !== cleanTopicId) {
      throw new Error('Topic mismatch for this scheduled class.');
    }

    effectiveCourseId = String(slot.course || '');
    effectiveSubjectId = String(slot.subject || '');
    effectiveBatch = String(slot.batch || '').trim();
    effectiveTopicId = String(slot.topic || cleanTopicId || '').trim();
    durationMinutes = computeSlotDurationMinutes(slot.start_time, slot.end_time);

    if (!effectiveCourseId || !effectiveSubjectId) {
      throw new Error('Scheduled class slot is missing an assigned course or subject.');
    }
  } else {
    if (!effectiveSubjectId || !effectiveCourseId || !effectiveTopicId) {
      throw new Error('Course, subject, and topic are required.');
    }
    const subjectRec = await pb.collection('subjects').getOne(effectiveSubjectId).catch(() => null);
    if (!subjectRec || subjectRec.course !== effectiveCourseId) {
      throw new Error('Subject does not belong to the specified course.');
    }
  }

  // 2. Validate optional topic belongs to effectiveSubjectId (topic-free allowed for timetable slots)
  if (effectiveTopicId) {
    const topicRec = await pb.collection('topics').getOne(effectiveTopicId).catch(() => null);
    if (!topicRec || topicRec.subject !== effectiveSubjectId) {
      throw new Error('Selected topic does not belong to this subject.');
    }
  }

  // 3. Verify this teacher is assigned to teach effectiveSubjectId
  try {
    await pb.collection('teacher_subjects').getFirstListItem(
      pb.filter('teacher = {:teacherId} && subject = {:subjectId}', {
        teacherId,
        subjectId: effectiveSubjectId,
      })
    );
  } catch {
    throw new Error('You are not assigned to teach this subject.');
  }

  const findActiveExisting = async () => {
    if (cleanTimetableId) {
      return pb.collection('teaching_records').getFullList({
        filter: pb.filter('timetable_id = {:timetableId} && is_voided = false', {
          timetableId: cleanTimetableId,
        }),
      });
    }
    return pb.collection('teaching_records').getFullList({
      filter: pb.filter('topic = {:topicId} && teacher = {:teacherId} && timetable_id = "" && is_voided = false', {
        topicId: effectiveTopicId,
        teacherId,
      }),
    });
  };

  const executeInsert = async (): Promise<{
    alreadyRecorded: boolean;
    createdRecord: any;
  }> => {
    const existingTRs = await findActiveExisting();
    if (existingTRs.length > 0) {
      return { alreadyRecorded: true, createdRecord: existingTRs[0] };
    }

    return withKeyedLock(teacherDayLocks, `${teacherId}::${sessionDate}`, async () => {
      // Re-check inside teacher-day lock for non-timetable idempotency
      const existingCheck = await findActiveExisting();
      if (existingCheck.length > 0) {
        return { alreadyRecorded: true, createdRecord: existingCheck[0] };
      }

      let lastErr: unknown;
      for (let attempt = 0; attempt < 2; attempt++) {
        const sameDay = await pb.collection('teaching_records').getFullList({
          filter: pb.filter('teacher = {:teacherId} && session_date = {:sessionDate} && is_voided = false', {
            teacherId,
            sessionDate,
          }),
          fields: 'session_number',
        });
        const used = sameDay.map((r: any) => Number(r.session_number) || 0);
        const sessionNumber = used.length ? Math.max(...used) + 1 : 1;
        const sessionId = `TR_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;

        try {
          const created = await pb.collection('teaching_records').create({
            session_id: sessionId,
            session_number: sessionNumber,
            teacher: teacherId,
            course: effectiveCourseId,
            subject: effectiveSubjectId,
            topic: effectiveTopicId,
            batch: effectiveBatch,
            session_date: sessionDate,
            session_type: 'lecture',
            status: 'completed',
            duration_minutes: durationMinutes,
            remarks: remarks ? `[Faculty Recorded] ${remarks}` : '[Recorded from Teacher Portal]',
            is_voided: false,
            version: 1,
            source: 'teacher_portal',
            timetable_id: cleanTimetableId,
          });

          if (!created || !created.id) {
            throw new Error('Failed to persist teaching record in database.');
          }
          return { alreadyRecorded: false, createdRecord: created };
        } catch (err) {
          lastErr = err;
          if (cleanTimetableId) {
            const raceExisting = await findActiveExisting().catch(() => []);
            if (raceExisting.length > 0) {
              return { alreadyRecorded: true, createdRecord: raceExisting[0] };
            }
            if (isUniqueConstraintError(err, 'idx_tr_active_timetable')) {
              return { alreadyRecorded: true, createdRecord: null };
            }
          }
          if (attempt === 0 && isUniqueConstraintError(err, 'idx_tr_active_session')) {
            continue;
          }
          throw err;
        }
      }
      throw lastErr || new Error('Failed to persist teaching record.');
    });
  };

  const result = cleanTimetableId
    ? await withKeyedLock(timetableLocks, cleanTimetableId, executeInsert)
    : await executeInsert();

  if (result.alreadyRecorded) {
    return {
      success: true,
      alreadyRecorded: true,
      recordId: result.createdRecord?.id,
    };
  }

  const createdRecord = result.createdRecord;
  if (!createdRecord || !createdRecord.id) {
    throw new Error('Failed to verify persisted teaching record ID.');
  }

  await logAudit({
    actorLabel: `Teacher: ${session.name || teacherId}`,
    action: 'TEACHER_ENDORSE_TOPIC',
    entity: cleanTimetableId ? 'teaching_records' : 'topics',
    entityId: createdRecord.id,
    after: {
      recordId: createdRecord.id,
      timetableId: cleanTimetableId || undefined,
      teacherId,
      subjectId: effectiveSubjectId,
      courseId: effectiveCourseId,
      batch: effectiveBatch,
      topicId: effectiveTopicId || undefined,
      date: sessionDate,
    },
  });

  try {
    revalidatePath('/teacher');
    revalidatePath('/student');
    revalidatePath('/admin');
    revalidatePath('/dashboard');
  } catch {
    // Safe fallback outside Next.js request context
  }

  return { success: true, alreadyRecorded: false, recordId: createdRecord.id };
}

export async function changeStudentPinAction(
  studentIdentifier: string,
  currentPin: string,
  newPin: string
): Promise<{ success: boolean; error?: string }> {
  const session = await getSession();
  if (!session || session.role !== 'admin') {
    return { success: false, error: 'PIN changes are managed by the Administrator.' };
  }
  void currentPin;
  void newPin;
  void studentIdentifier;
  return { success: false, error: 'Use the Admin Panel to reset student PINs.' };
}

export const changeStudentPin = changeStudentPinAction;

export async function updateTeacherPinAction(oldPin: string, newPin: string) {
  void oldPin;
  void newPin;
  throw new Error('PIN changes are managed by the Administrator.');
}

/**
 * Verifies student Roll Number and PIN on /submit without exposing the student roster (BUG-003).
 */
export async function verifyStudentLookupAction(
  courseId: string,
  rollNo: string,
  pin: string
): Promise<{ success: boolean; student?: { id: string; name: string; roll_no: string }; error?: string }> {
  let clientIp = '127.0.0.1';
  try {
    const headerList = await headers();
    clientIp = getClientIp(headerList);
  } catch {}

  const check = await verifyStudent(rollNo, courseId, pin, clientIp);
  if (!check.valid || !check.student) {
    return { success: false, error: check.error || 'Student authentication failed.' };
  }

  return {
    success: true,
    student: {
      id: check.student.id,
      name: check.student.name,
      roll_no: check.student.roll_no,
    },
  };
}

/**
 * Authenticates a student via Roll Number + PIN and creates a student session for /student dashboard (BUG-017).
 */
export async function studentLoginAction(
  rollNo: string,
  pin: string
): Promise<{ success: boolean; error?: string; mustChangePin?: boolean }> {
  let clientIp = '127.0.0.1';
  try {
    const headerList = await headers();
    clientIp = getClientIp(headerList);
  } catch {}

  // Pre-flight check on IP rate limit
  const ipCheck = isIpRateLimited(clientIp);
  if (!ipCheck.allowed) {
    return { success: false, error: ipCheck.error || 'Too many requests from your network. Please wait.' };
  }

  let inFlightReserved = false;
  let resolvedStudentId = '';

  try {
    if (!rollNo || !rollNo.trim()) {
      return { success: false, error: 'Please enter your Roll Number.' };
    }
    if (!pin || !pin.trim()) {
      return { success: false, error: 'Please enter your 4-digit PIN.' };
    }
    if (!/^\d{4}$/.test(pin.trim())) {
      return { success: false, error: 'PIN must be exactly 4 numeric digits.' };
    }

    const cleanRoll = rollNo.trim().toUpperCase();
    const pb = await getPbClient();

    let student: any;
    try {
      student = await pb.collection('students').getFirstListItem(
        pb.filter('roll_no = {:rollNo}', { rollNo: cleanRoll })
      );
    } catch {
      recordPinFailure(`unknown_student:${cleanRoll}`, clientIp);
      return { success: false, error: 'Invalid Roll Number or PIN.' };
    }

    resolvedStudentId = student.id;

    if (!student.active) {
      return { success: false, error: 'This student account is inactive. Please contact the academy administration.' };
    }

    const rateCheck = checkStudentPinRateLimit(student.id, clientIp);
    if (!rateCheck.allowed) {
      return { success: false, error: rateCheck.error || 'Account temporarily locked due to multiple failed PIN attempts.' };
    }

    inFlightReserved = true;

    const verification = await verifyPinDual(pin.trim(), student.pin_hash, student.pin);
    if (!verification.valid) {
      inFlightReserved = false;
      recordPinFailure(student.id, clientIp);
      return { success: false, error: 'Invalid Roll Number or PIN.' };
    }

    inFlightReserved = false;
    recordPinSuccess(student.id, clientIp);

    // Opportunistic hash upgrade if authenticated via plaintext
    if (verification.needsMigration) {
      try {
        const newHash = await hashPin(pin.trim());
        await pb.collection('students').update(student.id, { pin: '', pin_hash: newHash });
      } catch (err) {
        console.warn('Student PIN hash opportunistic migration deferred:', err);
      }
    }

    // Create student session (no mandatory first-login PIN rotation)
    const mustRotatePin = false;
    await createSession({
      userId: student.id,
      role: 'student',
      name: student.name,
      studentId: student.id,
      mustChangePin: mustRotatePin,
    });

    await logAudit({
      actorLabel: `Student: ${student.name}`,
      action: 'STUDENT_LOGIN',
      entity: 'students',
      entityId: student.id,
    });

    return { success: true, mustChangePin: mustRotatePin };
  } catch (err: any) {
    if (inFlightReserved && resolvedStudentId) {
      releasePinAttempt(resolvedStudentId, clientIp);
    }
    console.error('studentLoginAction error:', err);
    return { success: false, error: 'An unexpected authentication error occurred. Please try again.' };
  }
}
