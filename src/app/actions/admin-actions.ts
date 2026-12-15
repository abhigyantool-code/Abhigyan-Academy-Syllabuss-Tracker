'use server';

import { getPbClient } from '@/lib/pb';
import { requireAccess } from '@/lib/auth-guard';
import { logAudit } from '@/lib/audit';
import { getTodayIST, getTodayBoundsIST } from '@/lib/date-utils';
import { revalidatePath } from 'next/cache';
import { parseCsv } from '@/lib/csv-parser';
import { hashPin, generateTemporaryPin } from '@/lib/pin-hash';
import { validateNewPinStrength } from '@/lib/rate-limit';
import { invalidateSubmitFormDataCache } from '@/lib/submit-data';
import { friendlyWriteError } from '@/lib/pb-errors';

const SENSITIVE_AUDIT_KEYS = new Set([
  'pin',
  'pin_hash',
  'password',
  'newpin',
  'currentpin',
]);

function stripSensitiveFields(value: unknown, depth = 0): any {
  if (value === null || value === undefined) return value;
  if (depth > 8) return '[TRUNCATED]';
  if (Array.isArray(value)) {
    return value.map((item) => stripSensitiveFields(item, depth + 1));
  }
  if (typeof value === 'object') {
    const out: Record<string, any> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_AUDIT_KEYS.has(k.toLowerCase())) {
        continue;
      }
      out[k] = stripSensitiveFields(v, depth + 1);
    }
    return out;
  }
  return value;
}

// -------------------------------------------------------------
// 1. Courses & Settings Actions
// -------------------------------------------------------------

export async function createCourseAction(formData: {
  name: string;
  code: string;
  sort_order: number;
  confirmation_threshold?: number;
  daily_entry_cap?: number;
  code_ttl_minutes?: number;
  require_class_code?: boolean;
}) {
  const access = await requireAccess('admin');
  if (!access.allowed) return { success: false as const, error: 'Unauthorized.' };

  const pb = await getPbClient();

  let newCourse: any;
  try {
    newCourse = await pb.collection('courses').create({
      name: formData.name.trim(),
      code: formData.code.trim().toUpperCase(),
      sort_order: formData.sort_order || 1,
      active: true,
    });
  } catch (err: any) {
    return {
      success: false as const,
      error: friendlyWriteError(err, 'Could not create the course. Please try again.'),
    };
  }

  try {
    await pb.collection('course_settings').create({
      course: newCourse.id,
      confirmation_threshold: formData.confirmation_threshold || 5,
      daily_entry_cap: formData.daily_entry_cap || 6,
      code_ttl_minutes: formData.code_ttl_minutes || 60,
      require_class_code: formData.require_class_code ?? false,
    });
  } catch (err: any) {
    try {
      await pb.collection('courses').delete(newCourse.id);
    } catch (cleanupErr) {
      console.error('Failed to cleanup orphaned course:', cleanupErr);
    }
    return {
      success: false as const,
      error: friendlyWriteError(err, 'Failed to create course settings. Course creation reverted.'),
    };
  }

  await logAudit({
    action: 'CREATE_COURSE',
    entity: 'courses',
    entityId: newCourse.id,
    after: newCourse,
  });

  revalidatePath('/admin');
  revalidatePath('/dashboard');
  invalidateSubmitFormDataCache();
  revalidatePath('/submit');
  return { success: true as const, course: newCourse };
}

export async function updateCourseAction(
  id: string,
  formData: {
    name: string;
    code: string;
    sort_order: number;
    active: boolean;
  }
) {
  const access = await requireAccess('admin');
  if (!access.allowed) return { success: false as const, error: 'Unauthorized.' };

  const pb = await getPbClient();

  const before = await pb.collection('courses').getOne(id).catch(() => null);
  let updatedCourse: any;
  try {
    updatedCourse = await pb.collection('courses').update(id, {
      name: formData.name.trim(),
      code: formData.code.trim().toUpperCase(),
      sort_order: formData.sort_order,
      active: formData.active,
    });
  } catch (err: any) {
    return {
      success: false as const,
      error: friendlyWriteError(err, 'Could not update the course. Please try again.'),
    };
  }

  await logAudit({
    action: 'UPDATE_COURSE',
    entity: 'courses',
    entityId: id,
    before,
    after: updatedCourse,
  });

  revalidatePath('/admin');
  revalidatePath('/dashboard');
  invalidateSubmitFormDataCache();
  revalidatePath('/submit');
  return { success: true as const, course: updatedCourse };
}

export async function toggleCourseActiveAction(id: string, active: boolean) {
  const access = await requireAccess('admin');
  if (!access.allowed) return { success: false as const, error: 'Unauthorized.' };

  const pb = await getPbClient();
  try {
    await pb.collection('courses').update(id, { active });
  } catch (err: any) {
    return {
      success: false as const,
      error: friendlyWriteError(err, 'Could not update course status. Please try again.'),
    };
  }

  await logAudit({
    action: active ? 'ACTIVATE_COURSE' : 'DEACTIVATE_COURSE',
    entity: 'courses',
    entityId: id,
    after: { active },
  });

  revalidatePath('/admin');
  revalidatePath('/dashboard');
  invalidateSubmitFormDataCache();
  revalidatePath('/submit');
  return { success: true as const };
}

export async function updateCourseSettingsAction(
  courseId: string,
  settings: {
    confirmation_threshold: number;
    daily_entry_cap: number;
    code_ttl_minutes: number;
    require_class_code: boolean;
  }
) {
  const access = await requireAccess('admin');
  if (!access.allowed) return { success: false as const, error: 'Unauthorized.' };

  const pb = await getPbClient();

  let existingSetting: any = null;
  try {
    existingSetting = await pb.collection('course_settings').getFirstListItem(`course = "${courseId}"`);
  } catch {}

  let updatedSetting: any;
  try {
    if (existingSetting) {
      updatedSetting = await pb.collection('course_settings').update(existingSetting.id, {
        confirmation_threshold: settings.confirmation_threshold,
        daily_entry_cap: settings.daily_entry_cap,
        code_ttl_minutes: settings.code_ttl_minutes,
        require_class_code: settings.require_class_code,
      });
    } else {
      updatedSetting = await pb.collection('course_settings').create({
        course: courseId,
        confirmation_threshold: settings.confirmation_threshold,
        daily_entry_cap: settings.daily_entry_cap,
        code_ttl_minutes: settings.code_ttl_minutes,
        require_class_code: settings.require_class_code,
      });
    }
  } catch (err: any) {
    return {
      success: false as const,
      error: friendlyWriteError(err, 'Could not update course settings. Please try again.'),
    };
  }

  await logAudit({
    action: 'UPDATE_COURSE_SETTINGS',
    entity: 'course_settings',
    entityId: courseId,
    before: existingSetting,
    after: updatedSetting,
  });

  revalidatePath('/admin');
  revalidatePath('/dashboard');
  invalidateSubmitFormDataCache();
  revalidatePath('/submit');
  return { success: true as const, settings: updatedSetting };
}

// -------------------------------------------------------------
// 2. Curriculum (Subjects & Topics) Actions
// -------------------------------------------------------------

export async function createSubjectAction(courseId: string, name: string, sortOrder = 1) {
  const access = await requireAccess('admin');
  if (!access.allowed) return { success: false as const, error: 'Unauthorized.' };

  const pb = await getPbClient();

  let subject: any;
  try {
    subject = await pb.collection('subjects').create({
      course: courseId,
      name: name.trim(),
      sort_order: sortOrder,
    });
  } catch (err: any) {
    return {
      success: false as const,
      error: friendlyWriteError(err, 'Could not create the subject. Please try again.'),
    };
  }

  await logAudit({
    action: 'CREATE_SUBJECT',
    entity: 'subjects',
    entityId: subject.id,
    after: subject,
  });

  revalidatePath('/admin');
  revalidatePath('/dashboard');
  invalidateSubmitFormDataCache();
  revalidatePath('/submit');
  return { success: true as const, subject };
}

export async function updateSubjectAction(id: string, name: string, sortOrder: number) {
  const access = await requireAccess('admin');
  if (!access.allowed) return { success: false as const, error: 'Unauthorized.' };

  const pb = await getPbClient();
  const before = await pb.collection('subjects').getOne(id).catch(() => null);
  let updatedSubject: any;
  try {
    updatedSubject = await pb.collection('subjects').update(id, {
      name: name.trim(),
      sort_order: sortOrder,
    });
  } catch (err: any) {
    return {
      success: false as const,
      error: friendlyWriteError(err, 'Could not update the subject. Please try again.'),
    };
  }

  await logAudit({
    action: 'UPDATE_SUBJECT',
    entity: 'subjects',
    entityId: id,
    before,
    after: updatedSubject,
  });

  revalidatePath('/admin');
  revalidatePath('/dashboard');
  invalidateSubmitFormDataCache();
  revalidatePath('/submit');
  return { success: true as const, subject: updatedSubject };
}

export async function deleteSubjectAction(id: string) {
  const access = await requireAccess('admin');
  if (!access.allowed) return { success: false as const, error: 'Unauthorized.' };

  const pb = await getPbClient();
  const before = await pb.collection('subjects').getOne(id).catch(() => null);
  try {
    await pb.collection('subjects').delete(id);
  } catch (err: any) {
    return {
      success: false as const,
      error: friendlyWriteError(err, 'Could not delete the subject. Remove dependent records first.'),
    };
  }

  await logAudit({
    action: 'DELETE_SUBJECT',
    entity: 'subjects',
    entityId: id,
    before,
  });

  revalidatePath('/admin');
  revalidatePath('/dashboard');
  invalidateSubmitFormDataCache();
  revalidatePath('/submit');
  return { success: true as const };
}

export async function createTopicAction(
  subjectId: string,
  name: string,
  seqNo: number,
  targetDate?: string | null,
  notes?: string | null
) {
  const access = await requireAccess('admin');
  if (!access.allowed) return { success: false as const, error: 'Unauthorized.' };

  const pb = await getPbClient();

  let topic: any;
  try {
    topic = await pb.collection('topics').create({
      subject: subjectId,
      name: name.trim(),
      seq_no: seqNo,
      target_date: targetDate ? `${targetDate} 00:00:00.000Z` : null,
      notes: notes ? notes.trim() : null,
    });
  } catch (err: any) {
    return {
      success: false as const,
      error: friendlyWriteError(err, 'Could not create the topic. Please try again.'),
    };
  }

  await logAudit({
    action: 'CREATE_TOPIC',
    entity: 'topics',
    entityId: topic.id,
    after: topic,
  });

  revalidatePath('/admin');
  revalidatePath('/dashboard');
  invalidateSubmitFormDataCache();
  revalidatePath('/submit');
  return { success: true as const, topic };
}

export async function updateTopicAction(
  id: string,
  name: string,
  seqNo: number,
  targetDate?: string | null,
  notes?: string | null
) {
  const access = await requireAccess('admin');
  if (!access.allowed) return { success: false as const, error: 'Unauthorized.' };

  const pb = await getPbClient();

  const before = await pb.collection('topics').getOne(id).catch(() => null);
  let updatedTopic: any;
  try {
    updatedTopic = await pb.collection('topics').update(id, {
      name: name.trim(),
      seq_no: seqNo,
      target_date: targetDate ? `${targetDate} 00:00:00.000Z` : null,
      notes: notes ? notes.trim() : null,
    });
  } catch (err: any) {
    return {
      success: false as const,
      error: friendlyWriteError(err, 'Could not update the topic. Please try again.'),
    };
  }

  await logAudit({
    action: 'UPDATE_TOPIC',
    entity: 'topics',
    entityId: id,
    before,
    after: updatedTopic,
  });

  revalidatePath('/admin');
  revalidatePath('/dashboard');
  invalidateSubmitFormDataCache();
  revalidatePath('/submit');
  return { success: true as const, topic: updatedTopic };
}

export async function deleteTopicAction(id: string) {
  const access = await requireAccess('admin');
  if (!access.allowed) return { success: false as const, error: 'Unauthorized.' };

  const pb = await getPbClient();
  const before = await pb.collection('topics').getOne(id).catch(() => null);
  try {
    await pb.collection('topics').delete(id);
  } catch (err: any) {
    return {
      success: false as const,
      error: friendlyWriteError(err, 'Could not delete the topic. Remove dependent records first.'),
    };
  }

  await logAudit({
    action: 'DELETE_TOPIC',
    entity: 'topics',
    entityId: id,
    before,
  });

  revalidatePath('/admin');
  revalidatePath('/dashboard');
  invalidateSubmitFormDataCache();
  revalidatePath('/submit');
  return { success: true as const };
}

export async function reorderTopicsAction(subjectId: string, orderedTopicIds: string[]) {
  const access = await requireAccess('admin');
  if (!access.allowed) return { success: false as const, error: 'Unauthorized.' };

  const pb = await getPbClient();
  try {
    for (let i = 0; i < orderedTopicIds.length; i++) {
      await pb.collection('topics').update(orderedTopicIds[i], {
        seq_no: i + 1,
      });
    }
  } catch (err: any) {
    return {
      success: false as const,
      error: friendlyWriteError(err, 'Failed to reorder topics. Please try again.'),
    };
  }

  await logAudit({
    action: 'REORDER_TOPICS',
    entity: 'topics',
    entityId: subjectId,
    after: { count: orderedTopicIds.length },
  });

  revalidatePath('/admin');
  revalidatePath('/dashboard');
  invalidateSubmitFormDataCache();
  revalidatePath('/submit');
  return { success: true as const };
}

export async function copySyllabusAction(sourceCourseId: string, targetCourseId: string) {
  const access = await requireAccess('admin');
  if (!access.allowed) return { success: false as const, error: 'Unauthorized.' };

  if (sourceCourseId === targetCourseId) {
    return { success: false as const, error: 'Source and target courses must be different.' };
  }

  const pb = await getPbClient();
  let sourceSubjects: any[] = [];
  try {
    sourceSubjects = await pb.collection('subjects').getFullList({
      filter: `course = "${sourceCourseId}"`,
      sort: 'sort_order',
    });
  } catch (err: any) {
    return {
      success: false as const,
      error: friendlyWriteError(err, 'Failed to read source curriculum.'),
    };
  }

  let copiedSubjects = 0;
  let copiedTopics = 0;

  const createdSubIds: string[] = [];
  const createdTopIds: string[] = [];

  try {
    for (const sub of sourceSubjects) {
      const newSub = await pb.collection('subjects').create({
        course: targetCourseId,
        name: sub.name,
        sort_order: sub.sort_order,
      });
      createdSubIds.push(newSub.id);
      copiedSubjects++;

      const sourceTopics = await pb.collection('topics').getFullList({
        filter: `subject = "${sub.id}"`,
        sort: 'seq_no',
      });

      for (const top of sourceTopics) {
        const newTop = await pb.collection('topics').create({
          subject: newSub.id,
          name: top.name,
          seq_no: top.seq_no,
          target_date: top.target_date,
          notes: top.notes,
        });
        createdTopIds.push(newTop.id);
        copiedTopics++;
      }
    }
  } catch (err: any) {
    for (const topId of createdTopIds) {
      try {
        await pb.collection('topics').delete(topId);
      } catch {}
    }
    for (const subId of createdSubIds) {
      try {
        await pb.collection('subjects').delete(subId);
      } catch {}
    }
    return {
      success: false as const,
      error: friendlyWriteError(
        err,
        `Curriculum clone failed. Reverted partial imports (${copiedSubjects} subjects, ${copiedTopics} topics).`
      ),
    };
  }

  await logAudit({
    action: 'CLONE_SYLLABUS',
    entity: 'curriculum',
    entityId: targetCourseId,
    after: { sourceCourseId, targetCourseId, copiedSubjects, copiedTopics },
  });

  revalidatePath('/admin');
  revalidatePath('/dashboard');
  invalidateSubmitFormDataCache();
  revalidatePath('/submit');
  return { success: true as const, copiedSubjects, copiedTopics };
}

export async function bulkImportTopicsCsvAction(courseId: string, csvContent: string) {
  const access = await requireAccess('admin');
  if (!access.allowed) {
    return { success: false as const, error: 'Unauthorized.', count: 0, errors: [] as string[] };
  }

  const pb = await getPbClient();

  const rows = parseCsv(csvContent);
  if (rows.length < 2) {
    return {
      success: false as const,
      error: 'CSV must contain a header and at least one data row.',
      count: 0,
      errors: [] as string[],
    };
  }

  let existingSubs: any[] = [];
  try {
    existingSubs = await pb.collection('subjects').getFullList({
      filter: `course = "${courseId}"`,
    });
  } catch (err: any) {
    return {
      success: false as const,
      error: friendlyWriteError(err, 'Failed to read existing subjects.'),
      count: 0,
      errors: [] as string[],
    };
  }

  const subjectMap = new Map<string, string>();
  existingSubs.forEach((s) => subjectMap.set(s.name.toLowerCase(), s.id));

  let maxSort = existingSubs.length;
  let importedCount = 0;
  const errors: string[] = [];

  for (let i = 1; i < rows.length; i++) {
    const parts = rows[i];
    if (!parts || parts.length < 2) continue;

    const subName = parts[0]?.trim();
    const topicName = parts[1]?.trim();
    const targetDate = parts[2] && parts[2].trim().match(/^\d{4}-\d{2}-\d{2}$/) ? parts[2].trim() : null;
    const notes = parts[3]?.trim() || null;

    if (!subName || !topicName) continue;

    try {
      let subId = subjectMap.get(subName.toLowerCase());
      if (!subId) {
        maxSort++;
        const newSub = await pb.collection('subjects').create({
          course: courseId,
          name: subName,
          sort_order: maxSort,
        });
        subId = newSub.id;
        subjectMap.set(subName.toLowerCase(), subId);
      }

      const currentTopics = await pb.collection('topics').getList(1, 1, {
        filter: `subject = "${subId}"`,
        sort: '-seq_no',
      });
      const nextSeq = (currentTopics.items[0]?.seq_no || 0) + 1;

      await pb.collection('topics').create({
        subject: subId,
        name: topicName,
        seq_no: nextSeq,
        target_date: targetDate ? `${targetDate} 00:00:00.000Z` : null,
        notes,
      });
      importedCount++;
    } catch (err: any) {
      errors.push(`Row ${i + 1} (${subName} - ${topicName}): ${friendlyWriteError(err, 'Import failed')}`);
    }
  }

  await logAudit({
    action: 'BULK_IMPORT_TOPICS_CSV',
    entity: 'topics',
    entityId: courseId,
    after: { importedCount, errorsCount: errors.length },
  });

  revalidatePath('/admin');
  revalidatePath('/dashboard');
  invalidateSubmitFormDataCache();
  revalidatePath('/submit');
  return { success: true as const, count: importedCount, errors };
}

// -------------------------------------------------------------
// 3. Faculty Actions
// -------------------------------------------------------------

export async function createTeacherAction(name: string, phone?: string | null, customPin?: string) {
  const access = await requireAccess('admin');
  if (!access.allowed) {
    return {
      success: false as const,
      error: 'Unauthorized.',
      teacher: undefined as any,
      temporaryPin: undefined as string | undefined,
    };
  }

  const pb = await getPbClient();

  let pinToUse = customPin?.trim();
  if (pinToUse) {
    const validation = validateNewPinStrength(pinToUse);
    if (!validation.valid) {
      return {
        success: false as const,
        error: validation.error || 'PIN must be exactly 4 numeric digits.',
        teacher: undefined as any,
        temporaryPin: undefined as string | undefined,
      };
    }
  } else {
    pinToUse = generateTemporaryPin();
  }

  const pinHash = await hashPin(pinToUse);
  let teacher: any;
  try {
    teacher = await pb.collection('teachers').create({
      name: name.trim(),
      phone: phone ? phone.trim() : null,
      active: true,
      pin: '',
      pin_hash: pinHash,
    });
  } catch (err: any) {
    return {
      success: false as const,
      error: friendlyWriteError(err, 'Could not create the faculty member. Please try again.'),
      teacher: undefined as any,
      temporaryPin: undefined as string | undefined,
    };
  }

  await logAudit({
    action: 'CREATE_TEACHER',
    entity: 'teachers',
    entityId: teacher.id,
    after: stripSensitiveFields(teacher),
  });

  revalidatePath('/admin');
  revalidatePath('/dashboard');
  invalidateSubmitFormDataCache();
  revalidatePath('/submit');
  return { success: true as const, teacher: stripSensitiveFields(teacher), temporaryPin: pinToUse, error: undefined as string | undefined };
}

export async function updateTeacherAction(id: string, name: string, phone: string | null, active: boolean) {
  const access = await requireAccess('admin');
  if (!access.allowed) return { success: false as const, error: 'Unauthorized.' };

  const pb = await getPbClient();

  const before = await pb.collection('teachers').getOne(id).catch(() => null);
  let updatedTeacher: any;
  try {
    updatedTeacher = await pb.collection('teachers').update(id, {
      name: name.trim(),
      phone: phone ? phone.trim() : null,
      active,
    });
  } catch (err: any) {
    return {
      success: false as const,
      error: friendlyWriteError(err, 'Could not update the faculty member. Please try again.'),
    };
  }

  await logAudit({
    action: 'UPDATE_TEACHER',
    entity: 'teachers',
    entityId: id,
    before: stripSensitiveFields(before),
    after: stripSensitiveFields(updatedTeacher),
  });

  revalidatePath('/admin');
  revalidatePath('/dashboard');
  invalidateSubmitFormDataCache();
  revalidatePath('/submit');
  return { success: true as const, teacher: stripSensitiveFields(updatedTeacher) };
}

export async function assignTeacherSubjectsAction(teacherId: string, subjectIds: string[]) {
  const access = await requireAccess('admin');
  if (!access.allowed) return { success: false as const, error: 'Unauthorized.' };

  const pb = await getPbClient();

  let existing: any[] = [];
  try {
    existing = await pb.collection('teacher_subjects').getFullList({
      filter: `teacher = "${teacherId}"`,
    });
  } catch (err: any) {
    return {
      success: false as const,
      error: friendlyWriteError(err, 'Could not fetch existing subject assignments.'),
    };
  }

  const existingSubjectMap = new Map(existing.map((item) => [item.subject, item.id]));
  const targetSubjectSet = new Set(subjectIds);

  const toCreate = subjectIds.filter((sId) => !existingSubjectMap.has(sId));
  const toDelete = existing.filter((item) => !targetSubjectSet.has(item.subject));

  const createdIds: string[] = [];
  try {
    for (const sId of toCreate) {
      const created = await pb.collection('teacher_subjects').create({
        teacher: teacherId,
        subject: sId,
      });
      createdIds.push(created.id);
    }
  } catch (err: any) {
    for (const id of createdIds) {
      try {
        await pb.collection('teacher_subjects').delete(id);
      } catch {}
    }
    return {
      success: false as const,
      error: friendlyWriteError(err, 'Failed to assign subjects. Existing assignments preserved.'),
    };
  }

  for (const item of toDelete) {
    try {
      await pb.collection('teacher_subjects').delete(item.id);
    } catch (delErr) {
      console.warn(`Failed to delete obsolete teacher_subject assignment ${item.id}:`, delErr);
    }
  }

  await logAudit({
    action: 'ASSIGN_TEACHER_SUBJECTS',
    entity: 'teacher_subjects',
    entityId: teacherId,
    after: { subjectIds },
  });

  revalidatePath('/admin');
  revalidatePath('/dashboard');
  invalidateSubmitFormDataCache();
  revalidatePath('/submit');
  return { success: true as const };
}

// -------------------------------------------------------------
// 4. Students & Enrollments Actions
// -------------------------------------------------------------

export async function createStudentAction(
  rollNo: string,
  name: string,
  courseIds: string[] = [],
  customPin?: string,
  batch = 'General'
) {
  const access = await requireAccess('admin');
  if (!access.allowed) {
    return {
      success: false as const,
      error: 'Unauthorized.',
      student: undefined as any,
      temporaryPin: undefined as string | undefined,
    };
  }

  const pb = await getPbClient();

  let pinToUse = customPin?.trim();
  if (pinToUse) {
    const validation = validateNewPinStrength(pinToUse);
    if (!validation.valid) {
      return {
        success: false as const,
        error: validation.error || 'PIN must be exactly 4 numeric digits.',
        student: undefined as any,
        temporaryPin: undefined as string | undefined,
      };
    }
  } else {
    pinToUse = generateTemporaryPin();
  }

  const pinHash = await hashPin(pinToUse);
  let student: any;
  try {
    student = await pb.collection('students').create({
      roll_no: rollNo.trim().toUpperCase(),
      name: name.trim(),
      active: true,
      pin: '',
      pin_hash: pinHash,
    });
  } catch (err: any) {
    return {
      success: false as const,
      error: friendlyWriteError(err, 'Could not create the student. Please try again.'),
      student: undefined as any,
      temporaryPin: undefined as string | undefined,
    };
  }

  const createdEnrollmentIds: string[] = [];
  const effectiveBatch = batch.trim() || 'General';
  try {
    for (const cId of courseIds) {
      const en = await pb.collection('enrollments').create({
        student: student.id,
        course: cId,
        batch: effectiveBatch,
      });
      createdEnrollmentIds.push(en.id);
    }
  } catch (err: any) {
    for (const enId of createdEnrollmentIds) {
      try {
        await pb.collection('enrollments').delete(enId);
      } catch {}
    }
    try {
      await pb.collection('students').delete(student.id);
    } catch {}
    return {
      success: false as const,
      error: friendlyWriteError(err, 'Failed to enroll student. Student creation reverted.'),
      student: undefined as any,
      temporaryPin: undefined as string | undefined,
    };
  }

  await logAudit({
    action: 'CREATE_STUDENT',
    entity: 'students',
    entityId: student.id,
    after: {
      student: stripSensitiveFields(student),
      enrolledCourses: courseIds,
      batch: effectiveBatch,
    },
  });

  revalidatePath('/admin');
  revalidatePath('/dashboard');
  invalidateSubmitFormDataCache();
  revalidatePath('/submit');
  return {
    success: true as const,
    student: stripSensitiveFields(student),
    temporaryPin: pinToUse,
    error: undefined as string | undefined,
  };
}

export async function updateStudentAction(
  id: string,
  rollNo: string,
  name: string,
  active: boolean,
  courseIds: string[] = [],
  enrollmentBatches?: Record<string, string>
) {
  const access = await requireAccess('admin');
  if (!access.allowed) return { success: false as const, error: 'Unauthorized.' };

  const pb = await getPbClient();

  const before = await pb.collection('students').getOne(id).catch(() => null);
  let updatedStudent: any;
  try {
    updatedStudent = await pb.collection('students').update(id, {
      roll_no: rollNo.trim().toUpperCase(),
      name: name.trim(),
      active,
    });
  } catch (err: any) {
    return {
      success: false as const,
      error: friendlyWriteError(err, 'Could not update the student. Please try again.'),
    };
  }

  // Reconcile enrollments & batches
  let existingEnrollments: any[] = [];
  try {
    existingEnrollments = await pb.collection('enrollments').getFullList({
      filter: `student = "${id}"`,
    });
  } catch (err: any) {
    return {
      success: false as const,
      error: friendlyWriteError(err, 'Failed to read existing student enrollments.'),
    };
  }

  const existingCourseMap = new Map(existingEnrollments.map((en) => [en.course, en]));
  const targetCourseSet = new Set(courseIds);

  const toAdd = courseIds.filter((cId) => !existingCourseMap.has(cId));
  const toKeep = existingEnrollments.filter((en) => targetCourseSet.has(en.course));
  const toRemove = existingEnrollments.filter((en) => !targetCourseSet.has(en.course));

  const createdEnrollmentIds: string[] = [];
  try {
    for (const cId of toAdd) {
      const nextBatch = (enrollmentBatches?.[cId] ?? 'General').trim() || 'General';
      const en = await pb.collection('enrollments').create({
        student: id,
        course: cId,
        batch: nextBatch,
      });
      createdEnrollmentIds.push(en.id);
    }

    if (enrollmentBatches) {
      for (const en of toKeep) {
        if (Object.prototype.hasOwnProperty.call(enrollmentBatches, en.course)) {
          const nextBatch = (enrollmentBatches[en.course] ?? '').trim();
          if (nextBatch !== String(en.batch || '').trim()) {
            await pb.collection('enrollments').update(en.id, { batch: nextBatch });
          }
        }
      }
    }
  } catch (err: any) {
    for (const enId of createdEnrollmentIds) {
      try {
        await pb.collection('enrollments').delete(enId);
      } catch {}
    }
    return {
      success: false as const,
      error: friendlyWriteError(err, 'Failed to update student enrollments. Changes reverted.'),
    };
  }

  for (const en of toRemove) {
    try {
      await pb.collection('enrollments').delete(en.id);
    } catch (delErr) {
      console.warn(`Failed to delete obsolete enrollment ${en.id}:`, delErr);
    }
  }

  await logAudit({
    action: 'UPDATE_STUDENT',
    entity: 'students',
    entityId: id,
    before: stripSensitiveFields(before),
    after: {
      student: stripSensitiveFields(updatedStudent),
      courseIds,
      ...(enrollmentBatches ? { enrollmentBatches } : {}),
    },
  });

  revalidatePath('/admin');
  revalidatePath('/dashboard');
  revalidatePath('/student');
  invalidateSubmitFormDataCache();
  revalidatePath('/submit');
  return { success: true as const };
}

export async function updateEnrollmentBatchAction(enrollmentId: string, batch: string) {
  const access = await requireAccess('admin');
  if (!access.allowed) return { success: false as const, error: 'Unauthorized.' };

  const pb = await getPbClient();
  const before = await pb.collection('enrollments').getOne(enrollmentId).catch(() => null);
  if (!before) {
    return { success: false as const, error: 'Enrollment record not found.' };
  }

  let updated: any;
  try {
    updated = await pb.collection('enrollments').update(enrollmentId, {
      batch: batch.trim(),
    });
  } catch (err: any) {
    return {
      success: false as const,
      error: friendlyWriteError(err, 'Could not update enrollment batch.'),
    };
  }

  await logAudit({
    action: 'UPDATE_ENROLLMENT_BATCH',
    entity: 'enrollments',
    entityId: enrollmentId,
    before: { batch: before.batch || '' },
    after: { batch: updated.batch || '' },
  });

  revalidatePath('/admin');
  revalidatePath('/dashboard');
  revalidatePath('/student');
  return { success: true as const, enrollment: updated };
}

export async function bulkImportStudentsCsvAction(csvContent: string, defaultCourseId?: string) {
  const access = await requireAccess('admin');
  if (!access.allowed) {
    return {
      success: false as const,
      error: 'Unauthorized.',
      count: 0,
      errors: [] as string[],
      generatedPins: [] as Array<{ rollNo: string; name: string; temporaryPin: string }>,
    };
  }

  const pb = await getPbClient();

  const rows = parseCsv(csvContent);
  if (rows.length < 2) {
    return {
      success: false as const,
      error: 'CSV must contain a header and at least one data row.',
      count: 0,
      errors: [] as string[],
      generatedPins: [] as Array<{ rollNo: string; name: string; temporaryPin: string }>,
    };
  }

  let courses: any[] = [];
  try {
    courses = await pb.collection('courses').getFullList();
  } catch (err: any) {
    return {
      success: false as const,
      error: friendlyWriteError(err, 'Could not fetch courses for CSV import.'),
      count: 0,
      errors: [] as string[],
      generatedPins: [] as Array<{ rollNo: string; name: string; temporaryPin: string }>,
    };
  }

  const courseCodeMap = new Map<string, string>();
  courses.forEach((c) => courseCodeMap.set(c.code.toUpperCase(), c.id));

  let imported = 0;
  const errors: string[] = [];
  const generatedPins: Array<{ rollNo: string; name: string; temporaryPin: string }> = [];

  for (let i = 1; i < rows.length; i++) {
    const parts = rows[i];
    if (!parts || parts.length < 2) continue;

    const rollNo = parts[0]?.trim().toUpperCase();
    const name = parts[1]?.trim();
    const courseCode = parts[2] ? parts[2].trim().toUpperCase() : null;
    const customPin = parts[3]?.trim();

    if (!rollNo || !name) continue;

    const targetCourseId = (courseCode ? courseCodeMap.get(courseCode) : null) || defaultCourseId;

    try {
      let pinToUse = customPin;
      if (pinToUse) {
        const validation = validateNewPinStrength(pinToUse);
        if (!validation.valid) {
          errors.push(`Row ${i + 1} (${rollNo} - ${name}): PIN must be exactly 4 numeric digits.`);
          continue;
        }
      } else {
        pinToUse = generateTemporaryPin();
      }
      const pinHash = await hashPin(pinToUse);

      const student = await pb.collection('students').create({
        roll_no: rollNo,
        name,
        active: true,
        pin: '',
        pin_hash: pinHash,
      });
      imported++;
      generatedPins.push({ rollNo, name, temporaryPin: pinToUse });

      if (targetCourseId) {
        await pb.collection('enrollments').create({
          student: student.id,
          course: targetCourseId,
          batch: 'General',
        });
      }
    } catch (err: any) {
      errors.push(`Row ${i + 1} (${rollNo} - ${name}): ${friendlyWriteError(err, 'Import failed')}`);
    }
  }

  await logAudit({
    action: 'BULK_IMPORT_STUDENTS_CSV',
    entity: 'students',
    after: { importedCount: imported, errorsCount: errors.length },
  });

  revalidatePath('/admin');
  revalidatePath('/dashboard');
  invalidateSubmitFormDataCache();
  revalidatePath('/submit');
  return { success: true as const, count: imported, errors, generatedPins };
}

// -------------------------------------------------------------
// 5. Class Codes Actions
// -------------------------------------------------------------

function generateRandomCode(prefix: string): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let rand = '';
  for (let i = 0; i < 4; i++) {
    rand += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return `${prefix.substring(0, 3).toUpperCase()}-${rand}`;
}

export async function generateClassCodeAction(
  courseId: string,
  dateStr: string = getTodayIST(),
  codeCustom?: string,
  ttlMinutes = 1440
) {
  await requireAccess('admin');
  const pb = await getPbClient();

  const course = await pb.collection('courses').getOne(courseId);
  const codePrefix = course?.code || 'ABG';
  const finalCode = (codeCustom && codeCustom.trim().toUpperCase()) || generateRandomCode(codePrefix);

  const { validFrom, validUntil } = getTodayBoundsIST(ttlMinutes);

  const classCode = await pb.collection('class_codes').create({
    course: courseId,
    batch: 'Main',
    class_date: dateStr,
    code: finalCode,
    valid_from: validFrom,
    valid_until: validUntil,
  });

  await logAudit({
    action: 'GENERATE_CLASS_CODE',
    entity: 'class_codes',
    entityId: classCode.id,
    after: classCode,
  });

  revalidatePath('/admin');
  invalidateSubmitFormDataCache();
  revalidatePath('/submit');
  return { success: true, classCode };
}

export async function autoGenerateDailyCodesAction() {
  await requireAccess('admin');
  const pb = await getPbClient();

  const today = getTodayIST();
  const courses = await pb.collection('courses').getFullList({ filter: 'active = true' });
  const generated: any[] = [];

  for (const c of courses) {
    const code = generateRandomCode(c.code);
    const { validFrom, validUntil } = getTodayBoundsIST(1440);
    const classCode = await pb.collection('class_codes').create({
      course: c.id,
      batch: 'AutoDaily',
      class_date: today,
      code,
      valid_from: validFrom,
      valid_until: validUntil,
    });
    generated.push(classCode);
  }

  await logAudit({
    action: 'AUTO_GENERATE_DAILY_CODES',
    entity: 'class_codes',
    after: { count: generated.length, date: today },
  });

  revalidatePath('/admin');
  invalidateSubmitFormDataCache();
  revalidatePath('/submit');
  return { success: true, count: generated.length };
}

// -------------------------------------------------------------
// 6. PIN Management Actions
// -------------------------------------------------------------

export async function resetStudentPinAction(studentId: string, newPin?: string) {
  const access = await requireAccess('admin');
  if (!access.allowed) return { success: false as const, error: 'Unauthorized.' };

  let pinToUse = newPin?.trim();
  if (pinToUse) {
    const validation = validateNewPinStrength(pinToUse);
    if (!validation.valid) {
      return {
        success: false as const,
        error: validation.error || 'PIN must be exactly 4 numeric digits.',
      };
    }
  } else {
    pinToUse = generateTemporaryPin();
  }

  const pb = await getPbClient();
  const before = await pb.collection('students').getOne(studentId).catch(() => null);
  if (!before) return { success: false as const, error: 'Student not found.' };

  try {
    const pinHash = await hashPin(pinToUse);
    await pb.collection('students').update(studentId, {
      pin: '',
      pin_hash: pinHash,
    });
  } catch (err: any) {
    return {
      success: false as const,
      error: friendlyWriteError(err, 'Could not reset student PIN. Please try again.'),
    };
  }

  await logAudit({
    action: 'RESET_STUDENT_PIN',
    entity: 'students',
    entityId: studentId,
    before: { status: 'pin_reset_requested' },
    after: { status: 'pin_updated' },
  });

  revalidatePath('/admin');
  return { success: true as const, temporaryPin: pinToUse };
}

export async function resetTeacherPinAction(teacherId: string, newPin?: string) {
  const access = await requireAccess('admin');
  if (!access.allowed) return { success: false as const, error: 'Unauthorized.' };

  let pinToUse = newPin?.trim();
  if (pinToUse) {
    const validation = validateNewPinStrength(pinToUse);
    if (!validation.valid) {
      return {
        success: false as const,
        error: validation.error || 'PIN must be exactly 4 numeric digits.',
      };
    }
  } else {
    pinToUse = generateTemporaryPin();
  }

  const pb = await getPbClient();
  const before = await pb.collection('teachers').getOne(teacherId).catch(() => null);
  if (!before) return { success: false as const, error: 'Teacher not found.' };

  try {
    const pinHash = await hashPin(pinToUse);
    await pb.collection('teachers').update(teacherId, {
      pin: '',
      pin_hash: pinHash,
    });
  } catch (err: any) {
    return {
      success: false as const,
      error: friendlyWriteError(err, 'Could not reset faculty PIN. Please try again.'),
    };
  }

  await logAudit({
    action: 'RESET_TEACHER_PIN',
    entity: 'teachers',
    entityId: teacherId,
    before: { status: 'pin_reset_requested' },
    after: { status: 'pin_updated' },
  });

  revalidatePath('/admin');
  return { success: true as const, temporaryPin: pinToUse };
}

// -------------------------------------------------------------
// 7. Review Queue Actions
// -------------------------------------------------------------

export async function clearFlaggedEntry(entryId: string) {
  const access = await requireAccess('admin');
  if (!access.allowed) return { success: false as const, error: 'Unauthorized.' };

  const pb = await getPbClient();
  const before = await pb.collection('entries').getOne(entryId).catch(() => null);
  let updatedEntry: any;
  try {
    updatedEntry = await pb.collection('entries').update(entryId, {
      review_status: 'CLEARED',
      status: 'covered',
    });
  } catch (err: any) {
    return {
      success: false as const,
      error: friendlyWriteError(err, 'Could not clear the flagged entry.'),
    };
  }

  await logAudit({
    action: 'CLEAR_FLAGGED_ENTRY',
    entity: 'entries',
    entityId: entryId,
    before,
    after: updatedEntry,
  });

  revalidatePath('/admin');
  revalidatePath('/dashboard');
  return { success: true as const, entry: updatedEntry };
}

export async function confirmViolation(entryId: string) {
  const access = await requireAccess('admin');
  if (!access.allowed) return { success: false as const, error: 'Unauthorized.' };

  const pb = await getPbClient();
  const before = await pb.collection('entries').getOne(entryId).catch(() => null);
  let updatedEntry: any;
  try {
    updatedEntry = await pb.collection('entries').update(entryId, {
      review_status: 'VIOLATION',
    });
  } catch (err: any) {
    return {
      success: false as const,
      error: friendlyWriteError(err, 'Could not confirm violation on this entry.'),
    };
  }

  await logAudit({
    action: 'CONFIRM_VIOLATION',
    entity: 'entries',
    entityId: entryId,
    before,
    after: updatedEntry,
  });

  revalidatePath('/admin');
  revalidatePath('/dashboard');
  return { success: true as const, entry: updatedEntry };
}

export async function reviewEntryAction(entryId: string, reviewStatus: 'approved' | 'rejected' | 'CLEARED' | 'VIOLATION') {
  if (reviewStatus === 'approved' || reviewStatus === 'CLEARED') {
    return clearFlaggedEntry(entryId);
  } else {
    return confirmViolation(entryId);
  }
}

// Aliases matching requirements
export const resetStudentPin = resetStudentPinAction;
export const resetTeacherPin = resetTeacherPinAction;

// -------------------------------------------------------------
// 8. Teaching Records Actions (BUG-035)
// -------------------------------------------------------------

export async function voidTeachingRecordAction(recordId: string, voidReason: string) {
  const access = await requireAccess(['admin', 'faculty']);
  if (!access.allowed || !access.user) {
    throw new Error('Unauthorized. Admin or faculty credentials required.');
  }

  if (!recordId || typeof recordId !== 'string') {
    throw new Error('Valid teaching record ID is required.');
  }

  const trimmedReason = (voidReason || '').trim();
  if (trimmedReason.length < 10) {
    throw new Error('Void reason must be at least 10 characters long.');
  }

  const pb = await getPbClient();
  let existingRecord: any;
  try {
    existingRecord = await pb.collection('teaching_records').getOne(recordId);
  } catch (err: any) {
    throw new Error(friendlyWriteError(err, 'Teaching record not found.'));
  }
  if (!existingRecord) {
    throw new Error('Teaching record not found.');
  }

  if (existingRecord.is_voided) {
    throw new Error('This teaching record has already been voided.');
  }

  if (access.user.role === 'faculty' && access.user.teacherId) {
    if (existingRecord.teacher !== access.user.teacherId) {
      throw new Error('Faculty members may only void their own teaching records.');
    }
  }

  const nowIso = new Date().toISOString();
  let updated: any;
  try {
    updated = await pb.collection('teaching_records').update(recordId, {
      is_voided: true,
      voided_at: nowIso,
      voided_by: access.user.label || access.user.id,
      void_reason: trimmedReason,
    });
  } catch (err: any) {
    throw new Error(friendlyWriteError(err, 'Failed to void teaching record.'));
  }

  await logAudit({
    actorLabel:
      access.user.role === 'faculty'
        ? `Teacher: ${access.user.label || access.user.id}`
        : `Admin: ${access.user.label || 'Academy Director'}`,
    action: 'VOID_TEACHING_RECORD',
    entity: 'teaching_records',
    entityId: recordId,
    before: { is_voided: false },
    after: { is_voided: true, voided_at: nowIso, void_reason: trimmedReason },
  });

  revalidatePath('/teacher');
  revalidatePath('/dashboard');
  revalidatePath('/admin');
  return { success: true, record: updated };
}

/**
 * Deletes ONLY bot-owned test records (entries and teaching_records created by BOT accounts).
 * Strictly guards genuine student and teacher records: NEVER touches any record from genuine accounts.
 */
export async function purgeBotTestRecordsAction() {
  await requireAccess('admin');
  const pb = await getPbClient();

  const [botStudents, botTeachers] = await Promise.all([
    pb.collection('students').getFullList({
      filter: 'roll_no ~ "BOT" || name ~ "ZZ_TEST"',
    }),
    pb.collection('teachers').getFullList({
      filter: 'name ~ "ZZ_TEST" || phone ~ "BOT"',
    }),
  ]);

  const botStudentIds = new Set(botStudents.map((s) => s.id));
  const botTeacherIds = new Set(botTeachers.map((t) => t.id));

  const allEntries = await pb.collection('entries').getFullList();
  const botEntries = allEntries.filter(
    (e) => botStudentIds.has(e.student) || botTeacherIds.has(e.teacher)
  );

  let deletedEntriesCount = 0;
  for (const ent of botEntries) {
    await pb.collection('entries').delete(ent.id);
    deletedEntriesCount++;
  }

  const allTeachingRecords = await pb.collection('teaching_records').getFullList();
  const botTRs = allTeachingRecords.filter((tr) => botTeacherIds.has(tr.teacher));

  let deletedTRCount = 0;
  for (const tr of botTRs) {
    await pb.collection('teaching_records').delete(tr.id);
    deletedTRCount++;
  }

  await logAudit({
    action: 'PURGE_BOT_TEST_RECORDS',
    entity: 'test_automation',
    after: { deletedEntriesCount, deletedTRCount },
  });

  revalidatePath('/admin');
  revalidatePath('/dashboard');
  revalidatePath('/teacher');
  revalidatePath('/student');

  return { success: true, deletedEntriesCount, deletedTRCount };
}

// ============================================================================
// PART 2: WEEKLY CALENDAR, HOMEWORK, AND SALARY MANAGEMENT ACTIONS
// ============================================================================

export async function createTimetableEntryAction(input: {
  courseId: string;
  batch?: string;
  teacherId?: string;
  subjectId?: string;
  topicId?: string;
  dayOfWeek: number;
  specificDate?: string;
  startTime?: string;
  endTime?: string;
  isHoliday?: boolean;
  status?: 'scheduled' | 'cancelled' | 'rescheduled';
  notes?: string;
}) {
  const access = await requireAccess('admin');
  if (!access.allowed) return { success: false as const, error: 'Unauthorized.' };

  if (!input.isHoliday && !input.subjectId) {
    return {
      success: false as const,
      error: 'Select a subject for this class. A scheduled class must have a subject.',
    };
  }
  if (!input.isHoliday && !input.teacherId) {
    return {
      success: false as const,
      error: 'Select a teacher for this class. A scheduled class must have a teacher.',
    };
  }
  if (!input.specificDate) {
    return { success: false as const, error: 'Select a date for this class.' };
  }

  const pb = await getPbClient();
  let created: any;
  try {
    created = await pb.collection('timetables').create({
      course: input.courseId,
      batch: input.batch || '',
      teacher: input.teacherId || '',
      subject: input.subjectId || '',
      topic: input.topicId || '',
      day_of_week: input.dayOfWeek,
      specific_date: input.specificDate || '',
      start_time: input.startTime || '',
      end_time: input.endTime || '',
      is_holiday: Boolean(input.isHoliday),
      status: input.status || 'scheduled',
      notes: input.notes || '',
    });
  } catch (err: any) {
    return {
      success: false as const,
      error: friendlyWriteError(err, 'Could not create the timetable entry. Please try again.'),
    };
  }

  await logAudit({
    actorLabel: 'Admin: Academy Director',
    action: 'CREATE_TIMETABLE',
    entity: 'timetables',
    entityId: created.id,
    after: input,
  });

  revalidatePath('/admin');
  revalidatePath('/student');
  revalidatePath('/teacher');
  revalidatePath('/dashboard');
  return { success: true as const, id: created.id };
}

export async function updateTimetableStatusAction(
  id: string,
  status: 'scheduled' | 'cancelled' | 'rescheduled',
  notes?: string
) {
  const access = await requireAccess('admin');
  if (!access.allowed) return { success: false as const, error: 'Unauthorized.' };

  const pb = await getPbClient();
  try {
    await pb.collection('timetables').update(id, {
      status,
      ...(notes !== undefined ? { notes } : {}),
    });
  } catch (err: any) {
    return {
      success: false as const,
      error: friendlyWriteError(err, 'Could not update timetable status.'),
    };
  }

  await logAudit({
    actorLabel: 'Admin: Academy Director',
    action: 'UPDATE_TIMETABLE_STATUS',
    entity: 'timetables',
    entityId: id,
    after: { status, notes },
  });

  revalidatePath('/admin');
  revalidatePath('/student');
  revalidatePath('/teacher');
  revalidatePath('/dashboard');
  return { success: true as const };
}

export async function deleteTimetableEntryAction(id: string) {
  const access = await requireAccess('admin');
  if (!access.allowed) return { success: false as const, error: 'Unauthorized.' };

  const pb = await getPbClient();
  try {
    await pb.collection('timetables').delete(id);
  } catch (err: any) {
    return {
      success: false as const,
      error: friendlyWriteError(err, 'Could not delete timetable entry.'),
    };
  }

  await logAudit({
    actorLabel: 'Admin: Academy Director',
    action: 'DELETE_TIMETABLE',
    entity: 'timetables',
    entityId: id,
  });

  revalidatePath('/admin');
  revalidatePath('/student');
  revalidatePath('/teacher');
  revalidatePath('/dashboard');
  return { success: true as const };
}

export async function updateHomeworkStatusAction(
  entryId: string,
  homeworkStatus: 'Done' | 'Pending' | 'Not Assigned'
) {
  const access = await requireAccess('admin');
  if (!access.allowed) return { success: false as const, error: 'Unauthorized. Admin access required.' };

  const pb = await getPbClient();
  try {
    const existing = await pb.collection('entries').getOne(entryId);
    const prevHistory = Array.isArray(existing.homework_history) ? existing.homework_history : [];
    const nextHistory = [
      ...prevHistory,
      {
        status: homeworkStatus,
        updatedBy: access.user?.label || 'Academy Director',
        updatedAt: new Date().toISOString(),
      },
    ];

    await pb.collection('entries').update(entryId, {
      homework_status: homeworkStatus,
      homework_history: nextHistory,
    });

    await logAudit({
      actorLabel: 'Admin: Academy Director',
      action: 'UPDATE_HOMEWORK_STATUS',
      entity: 'entries',
      entityId: entryId,
      before: { homework_status: existing.homework_status || 'Not Assigned' },
      after: { homework_status: homeworkStatus },
    });
  } catch (err: any) {
    return {
      success: false as const,
      error: friendlyWriteError(err, 'Could not update homework status.'),
    };
  }

  revalidatePath('/admin');
  return { success: true as const };
}

export async function createStaffAction(input: {
  name: string;
  role: 'teacher' | 'staff';
  teacherId?: string;
  phone?: string;
  salaryType: 'hourly' | 'per_day' | 'fixed_monthly' | 'per_class';
  baseRate: number;
  unpaidDeductionRate?: number | null;
  retentionStartMonth?: string;
  payrollMode?: 'manual' | 'automatic';
}) {
  const access = await requireAccess('admin');
  if (!access.allowed) return { success: false as const, error: 'Unauthorized.' };

  const pb = await getPbClient();
  const payload: Record<string, any> = {
    name: input.name.trim(),
    role: input.role,
    teacher: input.role === 'teacher' ? input.teacherId || '' : '',
    phone: input.phone || '',
    salary_type: input.salaryType,
    base_rate: Number(input.baseRate),
    active: true,
    payroll_mode: input.payrollMode || 'manual',
    retention_start_month: input.retentionStartMonth?.trim() || '',
  };
  if (input.unpaidDeductionRate !== undefined && input.unpaidDeductionRate !== null && !Number.isNaN(Number(input.unpaidDeductionRate))) {
    payload.unpaid_deduction_rate = Number(input.unpaidDeductionRate);
  }

  let created: any;
  try {
    created = await pb.collection('staff').create(payload);
  } catch (err: any) {
    return {
      success: false as const,
      error: friendlyWriteError(err, 'Could not add employee to payroll.'),
    };
  }

  await logAudit({
    actorLabel: 'Admin: Academy Director',
    action: 'CREATE_STAFF',
    entity: 'staff',
    entityId: created.id,
    after: payload,
  });

  revalidatePath('/admin');
  return { success: true as const, id: created.id };
}

export async function recordEmployeeAttendanceAction(input: {
  staffId: string;
  attendanceDate: string;
  status: 'present' | 'absent' | 'half_day';
  hoursWorked?: number;
  notes?: string;
}) {
  const access = await requireAccess('admin');
  if (!access.allowed) return { success: false as const, error: 'Unauthorized.' };

  const pb = await getPbClient();
  const existingAtt = await pb
    .collection('employee_attendance')
    .getFullList({
      filter: `staff = "${input.staffId}" && attendance_date = "${input.attendanceDate}"`,
    })
    .catch(() => [] as any[]);
  if (existingAtt.length > 0) {
    return {
      success: false as const,
      error: `Attendance for this employee on ${input.attendanceDate} is already recorded.`,
    };
  }

  let created: any;
  try {
    created = await pb.collection('employee_attendance').create({
      staff: input.staffId,
      attendance_date: input.attendanceDate,
      status: input.status,
      hours_worked: Number(input.hoursWorked || 0),
      notes: input.notes || '',
    });
  } catch (err: any) {
    return {
      success: false as const,
      error: friendlyWriteError(err, 'Could not record employee attendance.'),
    };
  }

  await logAudit({
    actorLabel: 'Admin: Academy Director',
    action: 'RECORD_EMPLOYEE_ATTENDANCE',
    entity: 'employee_attendance',
    entityId: created.id,
    after: input,
  });

  revalidatePath('/admin');
  return { success: true as const, id: created.id };
}

export async function addSalaryAdjustmentAction(input: {
  staffId: string;
  month: string;
  type: 'bonus' | 'deduction' | 'incentive';
  amount: number;
  reason: string;
}) {
  const access = await requireAccess('admin');
  if (!access.allowed) return { success: false as const, error: 'Unauthorized.' };

  const pb = await getPbClient();
  let created: any;
  try {
    created = await pb.collection('salary_adjustments').create({
      staff: input.staffId,
      month: input.month,
      type: input.type,
      amount: Number(input.amount),
      reason: input.reason.trim(),
    });
  } catch (err: any) {
    return {
      success: false as const,
      error: friendlyWriteError(err, 'Could not save salary adjustment.'),
    };
  }

  await logAudit({
    actorLabel: 'Admin: Academy Director',
    action: 'ADD_SALARY_ADJUSTMENT',
    entity: 'salary_adjustments',
    entityId: created.id,
    after: input,
  });

  revalidatePath('/admin');
  return { success: true as const, id: created.id };
}

export async function updateStaffAction(input: {
  id: string;
  name: string;
  role: 'teacher' | 'staff';
  teacherId?: string;
  phone?: string;
  salaryType: 'hourly' | 'per_day' | 'fixed_monthly' | 'per_class';
  baseRate: number;
  active: boolean;
  unpaidDeductionRate?: number | null;
  retentionStartMonth?: string;
  payrollMode?: 'manual' | 'automatic';
}) {
  const access = await requireAccess('admin');
  if (!access.allowed) return { success: false as const, error: 'Unauthorized.' };

  const pb = await getPbClient();
  const payload: Record<string, any> = {
    name: input.name.trim(),
    role: input.role,
    teacher: input.role === 'teacher' ? input.teacherId || '' : '',
    phone: input.phone || '',
    salary_type: input.salaryType,
    base_rate: Number(input.baseRate),
    active: Boolean(input.active),
  };

  if (input.payrollMode !== undefined) {
    payload.payroll_mode = input.payrollMode;
  }
  if (input.retentionStartMonth !== undefined) {
    payload.retention_start_month = input.retentionStartMonth.trim();
  }
  if (input.unpaidDeductionRate !== undefined) {
    payload.unpaid_deduction_rate =
      input.unpaidDeductionRate === null || Number.isNaN(Number(input.unpaidDeductionRate))
        ? null
        : Number(input.unpaidDeductionRate);
  }

  try {
    await pb.collection('staff').update(input.id, payload);
  } catch (err: any) {
    return {
      success: false as const,
      error: friendlyWriteError(err, 'Could not update employee details.'),
    };
  }

  await logAudit({
    actorLabel: 'Admin: Academy Director',
    action: 'UPDATE_STAFF',
    entity: 'staff',
    entityId: input.id,
    after: payload,
  });

  revalidatePath('/admin');
  return { success: true as const };
}

export async function toggleStaffActiveAction(id: string, active: boolean) {
  const access = await requireAccess('admin');
  if (!access.allowed) return { success: false as const, error: 'Unauthorized.' };

  const pb = await getPbClient();
  try {
    await pb.collection('staff').update(id, { active: Boolean(active) });
  } catch (err: any) {
    return {
      success: false as const,
      error: friendlyWriteError(err, 'Could not update employee active status.'),
    };
  }

  await logAudit({
    actorLabel: 'Admin: Academy Director',
    action: active ? 'REACTIVATE_STAFF' : 'DEACTIVATE_STAFF',
    entity: 'staff',
    entityId: id,
    after: { active },
  });

  revalidatePath('/admin');
  return { success: true as const };
}

export async function deleteStaffAction(id: string) {
  const access = await requireAccess('admin');
  if (!access.allowed) return { success: false as const, error: 'Unauthorized.' };

  const pb = await getPbClient();
  try {
    const [attList, adjList] = await Promise.all([
      pb.collection('employee_attendance').getFullList({ filter: `staff = "${id}"` }).catch(() => []),
      pb.collection('salary_adjustments').getFullList({ filter: `staff = "${id}"` }).catch(() => []),
    ]);
    for (const a of attList) await pb.collection('employee_attendance').delete(a.id).catch(() => {});
    for (const j of adjList) await pb.collection('salary_adjustments').delete(j.id).catch(() => {});
    await pb.collection('staff').delete(id);
  } catch (err: any) {
    return {
      success: false as const,
      error: friendlyWriteError(err, 'Could not delete employee record.'),
    };
  }

  await logAudit({
    actorLabel: 'Admin: Academy Director',
    action: 'DELETE_STAFF_PERMANENT',
    entity: 'staff',
    entityId: id,
  });

  revalidatePath('/admin');
  return { success: true as const };
}

export async function savePayrollSnapshotAction(input: {
  staffId: string;
  month: string;
  payrollMode: 'manual' | 'automatic';
  manualPayableUnits: number;
  payableUnits: number;
  baseEarnings: number;
  attendanceDeduction: number;
  bonuses: number;
  deductions: number;
  current80Payout: number;
  current20Retained: number;
  previousRetentionReleased: number;
  netPayable: number;
  status: 'draft' | 'reviewed' | 'finalised' | 'paid';
  paidDate?: string;
  notes?: string;
}) {
  const access = await requireAccess('admin');
  if (!access.allowed) return { success: false as const, error: 'Unauthorized.' };

  const pb = await getPbClient();
  const existing = await pb
    .collection('payroll_snapshots')
    .getFullList({ filter: `staff = "${input.staffId}" && month = "${input.month}"` })
    .catch(() => []);

  const payload = {
    staff: input.staffId,
    month: input.month,
    payroll_mode: input.payrollMode,
    manual_payable_units: input.manualPayableUnits,
    payable_units: input.payableUnits,
    base_earnings: input.baseEarnings,
    attendance_deduction: input.attendanceDeduction,
    bonuses: input.bonuses,
    deductions: input.deductions,
    current_80_payout: input.current80Payout,
    current_20_retained: input.current20Retained,
    previous_retention_released: input.previousRetentionReleased,
    net_payable: input.netPayable,
    status: input.status,
    paid_date: input.status === 'paid' ? input.paidDate || getTodayIST() : input.paidDate || '',
    notes: input.notes || '',
  };

  try {
    if (existing.length > 0) {
      await pb.collection('payroll_snapshots').update(existing[0].id, payload);
    } else {
      await pb.collection('payroll_snapshots').create(payload);
    }
  } catch (err: any) {
    return {
      success: false as const,
      error: friendlyWriteError(err, 'Could not save payroll snapshot.'),
    };
  }

  await logAudit({
    actorLabel: 'Admin: Academy Director',
    action: `PAYROLL_SNAPSHOT_${input.status.toUpperCase()}`,
    entity: 'payroll_snapshots',
    entityId: `${input.staffId}:${input.month}`,
    after: payload,
  });

  revalidatePath('/admin');
  return { success: true as const };
}

/**
 * Administrative record status transition for payroll snapshots (`draft | reviewed | finalised | paid`).
 * Records workflow state only; NEVER executes any monetary disbursement.
 */
export async function updatePayrollSnapshotStatusAction(input: {
  staffId: string;
  month: string;
  status: 'draft' | 'reviewed' | 'finalised' | 'paid';
  paidDate?: string;
  notes?: string;
  fallbackSnapshot?: {
    payrollMode: 'manual' | 'automatic';
    manualPayableUnits: number;
    payableUnits: number;
    baseEarnings: number;
    attendanceDeduction: number;
    bonuses: number;
    deductions: number;
    current80Payout: number;
    current20Retained: number;
    previousRetentionReleased: number;
    netPayable: number;
  };
}) {
  const access = await requireAccess('admin');
  if (!access.allowed) return { success: false as const, error: 'Unauthorized.' };

  const allowedStatuses = new Set(['draft', 'reviewed', 'finalised', 'paid']);
  if (!allowedStatuses.has(input.status)) {
    return { success: false as const, error: 'Invalid payroll snapshot status.' };
  }

  const pb = await getPbClient();
  const existing = await pb
    .collection('payroll_snapshots')
    .getFullList({ filter: `staff = "${input.staffId}" && month = "${input.month}"` })
    .catch(() => []);

  const paidDateValue =
    input.status === 'paid'
      ? input.paidDate || getTodayIST()
      : existing[0]?.paid_date || '';

  try {
    if (existing.length > 0) {
      await pb.collection('payroll_snapshots').update(existing[0].id, {
        status: input.status,
        paid_date: paidDateValue,
        ...(input.notes !== undefined ? { notes: input.notes } : {}),
      });
    } else if (input.fallbackSnapshot) {
      await pb.collection('payroll_snapshots').create({
        staff: input.staffId,
        month: input.month,
        payroll_mode: input.fallbackSnapshot.payrollMode,
        manual_payable_units: input.fallbackSnapshot.manualPayableUnits,
        payable_units: input.fallbackSnapshot.payableUnits,
        base_earnings: input.fallbackSnapshot.baseEarnings,
        attendance_deduction: input.fallbackSnapshot.attendanceDeduction,
        bonuses: input.fallbackSnapshot.bonuses,
        deductions: input.fallbackSnapshot.deductions,
        current_80_payout: input.fallbackSnapshot.current80Payout,
        current_20_retained: input.fallbackSnapshot.current20Retained,
        previous_retention_released: input.fallbackSnapshot.previousRetentionReleased,
        net_payable: input.fallbackSnapshot.netPayable,
        status: input.status,
        paid_date: paidDateValue,
        notes: input.notes || '',
      });
    } else {
      return { success: false as const, error: 'Payroll snapshot does not exist yet. Save a draft first.' };
    }
  } catch (err: any) {
    return {
      success: false as const,
      error: friendlyWriteError(err, 'Could not update payroll snapshot status.'),
    };
  }

  await logAudit({
    actorLabel: 'Admin: Academy Director',
    action: `PAYROLL_SNAPSHOT_${input.status.toUpperCase()}`,
    entity: 'payroll_snapshots',
    entityId: `${input.staffId}:${input.month}`,
    before: existing[0] ? { status: existing[0].status } : null,
    after: { status: input.status, paid_date: paidDateValue, administrativeRecordOnly: true },
  });

  revalidatePath('/admin');
  return { success: true as const };
}
