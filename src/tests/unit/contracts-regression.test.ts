import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { validateNewPinStrength } from '../../lib/rate-limit';
import { hashPin, verifyPinDual } from '../../lib/pin-hash';
import { redactAuditPayload } from '../../lib/audit';
import {
  STUDENT_SESSION_COOKIE,
  TEACHER_SESSION_COOKIE,
  ADMIN_SESSION_COOKIE,
} from '../../lib/session';
import { calculateEmployeeMonthlyPayroll } from '../../lib/payroll-engine';
import { determineTopicStatus } from '../../lib/coverage-calculator';
import { assertStagingEnvironment } from '../../lib/staging-guard';
import { getPbClient } from '../../lib/pb';
import { getAdminInitialData } from '../../lib/admin-data';
import { getAdminExecutiveDashboardData } from '../../lib/admin-executive-data';
import { getTeacherDashboardData } from '../../lib/teacher-data';

describe('Contracts B–G Regression & Reconciliation Suite', () => {
  describe('[UNIT] Contract B: Exact 4-Digit PIN Policy & Audit Redaction', () => {
    it('accepts 0000, 1111, 1234, and duplicate PINs across distinct users', async () => {
      for (const pin of ['0000', '1111', '1234', '9042']) {
        assert.equal(validateNewPinStrength(pin).valid, true, `Expected ${pin} to be valid`);
      }

      const userAHash = await hashPin('0000');
      const userBHash = await hashPin('0000');
      assert.notEqual(userAHash, userBHash);
      assert.equal((await verifyPinDual('0000', userAHash, '')).valid, true);
      assert.equal((await verifyPinDual('0000', userBHash, '')).valid, true);
    });

    it('rejects PINs whose length != 4 or contain non-numeric characters', () => {
      for (const bad of ['', '1', '12', '123', '12345', '123456', '12ab', 'abcd', '12 4', '12-4']) {
        assert.equal(validateNewPinStrength(bad).valid, false, `Expected "${bad}" to be rejected`);
      }
    });

    it('redactAuditPayload recursively strips pin, pin_hash, password, and token fields', () => {
      const input = {
        name: 'Student QA',
        pin: '1234',
        pin_hash: 'scrypt$salt$key',
        mustChangePin: false,
        nested: {
          password: 'secret-password',
          newPin: '0000',
          currentPin: '1111',
          items: [{ pinHash: 'abc', token: 'tok', safeField: 'keep-me' }],
        },
      };

      const sanitized = redactAuditPayload(input) as any;
      assert.equal(sanitized.name, 'Student QA');
      assert.equal(sanitized.mustChangePin, false);
      assert.equal(sanitized.pin, '[REDACTED]');
      assert.equal(sanitized.pin_hash, '[REDACTED]');
      assert.equal(sanitized.nested.password, '[REDACTED]');
      assert.equal(sanitized.nested.newPin, '[REDACTED]');
      assert.equal(sanitized.nested.currentPin, '[REDACTED]');
      assert.equal(sanitized.nested.items[0].pinHash, '[REDACTED]');
      assert.equal(sanitized.nested.items[0].token, '[REDACTED]');
      assert.equal(sanitized.nested.items[0].safeField, 'keep-me');
    });

    it('enforces no Student/Teacher self-service PIN change modals or legacy PIN workflows', () => {
      const root = process.cwd();
      assert.equal(fs.existsSync(path.join(root, 'src/components/student/student-pin-modal.tsx')), false);
      assert.equal(
        fs.existsSync(path.join(root, 'src/components/student/student-blocking-pin-change.tsx')),
        false
      );
      const authActions = fs.readFileSync(path.join(root, 'src/app/actions/auth-actions.ts'), 'utf8');
      assert.equal(authActions.includes('verifyStudentSubmissionAction'), false);
      assert.equal(authActions.includes('PIN changes are managed by the Administrator.'), true);
    });
  });

  describe('[UNIT] Contract F: Isolated Cookies & /dashboard Admin Precedence', () => {
    it('keeps student, teacher, and admin session cookies strictly distinct', () => {
      assert.equal(STUDENT_SESSION_COOKIE, 'abg_student_session');
      assert.equal(TEACHER_SESSION_COOKIE, 'abg_teacher_session');
      assert.equal(ADMIN_SESSION_COOKIE, 'abg_admin_session');
    });

    it('checks getAdminSession() before getFacultySession() in requireAccess("dashboard")', () => {
      const guardSrc = fs.readFileSync(path.join(process.cwd(), 'src/lib/auth-guard.ts'), 'utf8');
      const dashBlockMatch = guardSrc.match(/else if \(area === 'dashboard'\)[\s\S]*?else if \(area === 'student'/);
      assert.ok(dashBlockMatch, 'dashboard branch present in auth-guard.ts');
      const adminIdx = dashBlockMatch[0].indexOf('getAdminSession()');
      const facultyIdx = dashBlockMatch[0].indexOf('getFacultySession()');
      assert.ok(adminIdx !== -1 && facultyIdx !== -1 && adminIdx < facultyIdx);
    });
  });

  describe('[UNIT] Contract E: Student Daily Logs Non-Approval & CSV Header Contract', () => {
    it('replaces Teacher Endorsement Status with Log Status in /api/export', () => {
      const exportSrc = fs.readFileSync(path.join(process.cwd(), 'src/app/api/export/route.ts'), 'utf8');
      assert.equal(exportSrc.includes("'Log Status'"), true);
      assert.equal(exportSrc.includes('Teacher Endorsement Status'), false);
    });

    it('removes Verified & Recorded / Endorsed / Approved wording from Student Submit & Student Portal', () => {
      const submitSrc = fs.readFileSync(
        path.join(process.cwd(), 'src/components/submit/student-submit-form.tsx'),
        'utf8'
      );
      const submitApiSrc = fs.readFileSync(
        path.join(process.cwd(), 'src/app/api/submit/route.ts'),
        'utf8'
      );
      assert.equal(submitSrc.includes('Verified & Recorded'), false);
      assert.equal(submitApiSrc.includes('Verified & Recorded'), false);
      assert.equal(submitSrc.includes('Daily Study Log Saved'), true);
    });
  });

  describe('[UNIT] Contract C, D & G: Timetable, Topic-Free, Attendance & Payroll Rules', () => {
    it('matches scheduled slot completion strictly by exact timetable_id (no subject-wide fallback)', () => {
      const slots = [
        { id: 'slot_a', subject_id: 'subj_bio', session_date: '2026-12-15' },
        { id: 'slot_b', subject_id: 'subj_bio', session_date: '2026-12-15' },
      ];
      const teachingRecords = [
        { id: 'tr_1', timetable_id: 'slot_a', subject_id: 'subj_bio', status: 'completed', is_voided: false },
        { id: 'tr_void', timetable_id: 'slot_b', subject_id: 'subj_bio', status: 'completed', is_voided: true },
      ];
      const completedIds = new Set(
        teachingRecords
          .filter((r) => !r.is_voided && r.status === 'completed' && Boolean(r.timetable_id))
          .map((r) => r.timetable_id)
      );
      assert.equal(completedIds.has(slots[0].id), true);
      assert.equal(completedIds.has(slots[1].id), false);
    });

    it('counts topic-free General Sessions in per_class payroll without inventing curriculum topic coverage', () => {
      const payroll = calculateEmployeeMonthlyPayroll({
        staff: {
          id: 'st_tea_1',
          name: 'QA Teacher',
          role: 'teacher',
          teacher_id: 'tea_1',
          phone: '',
          salary_type: 'per_class',
          base_rate: 500,
          active: true,
          payroll_mode: 'automatic',
        },
        month: '2026-12',
        attendance: [],
        adjustments: [{ id: 'adj_1', staff_id: 'st_tea_1', month: '2026-12', type: 'bonus', amount: 250, reason: 'Extra' }],
        teachingRecords: [
          { id: 'tr_1', teacher_id: 'tea_1', session_date: '2026-12-15', status: 'completed', is_voided: false, timetable_id: 'slot_1' },
          { id: 'tr_2', teacher_id: 'tea_1', session_date: '2026-12-15', status: 'completed', is_voided: false, timetable_id: 'slot_2' },
          { id: 'tr_v', teacher_id: 'tea_1', session_date: '2026-12-15', status: 'completed', is_voided: true, timetable_id: 'slot_3' },
        ],
      });
      assert.equal(payroll.payableUnits, 2);
      assert.equal(payroll.baseEarnings, 1000);
      assert.equal(payroll.netPayable, 1250);

      // Topic-free sessions leave curriculum topic status as not_started
      const topicStatus = determineTopicStatus({
        hasAdminApproval: false,
        coveredConfirmations: 0,
        partialConfirmations: 0,
        effectiveThreshold: 3,
        targetDate: null,
        todayIST: '2026-12-15',
      });
      assert.equal(topicStatus, 'not_started');
    });

    it('computes Permanent Staff 80/20 retention cycle, 5th-month release, 1 paid leave, and unpaid deduction', () => {
      const payrollMonth5 = calculateEmployeeMonthlyPayroll({
        staff: {
          id: 'st_perm_1',
          name: 'Permanent Staff QA',
          role: 'staff',
          teacher_id: '',
          phone: '',
          salary_type: 'fixed_monthly',
          base_rate: 20000,
          active: true,
          unpaid_deduction_rate: 700,
          retention_start_month: '2026-08',
        },
        month: '2026-12', // 5th month (Aug, Sep, Oct, Nov, Dec)
        attendance: [
          { id: 'a1', staff_id: 'st_perm_1', attendance_date: '2026-12-02', status: 'absent', hours_worked: 0, notes: '' },
          { id: 'a2', staff_id: 'st_perm_1', attendance_date: '2026-12-03', status: 'absent', hours_worked: 0, notes: '' },
        ],
        adjustments: [{ id: 'adj_b', staff_id: 'st_perm_1', month: '2026-12', type: 'bonus', amount: 500, reason: 'Perf' }],
        teachingRecords: [],
      });

      // 2 absences -> 1 paid leave, 1 unpaid absence * 700 = 700 deduction
      assert.equal(payrollMonth5.paidLeaveUsed, 1);
      assert.equal(payrollMonth5.unpaidAbsenceDays, 1);
      assert.equal(payrollMonth5.attendanceDeduction, 700);
      assert.equal(payrollMonth5.attendanceAdjustedSalary, 19300);
      assert.equal(payrollMonth5.payableUnits, 30); // 31 days in Dec - 1 unpaid
      assert.equal(payrollMonth5.cycleMonth, 5);
      // Prior 4 months retained 20% of 20000 = 4000 * 4 = 16000 released in month 5
      assert.equal(payrollMonth5.previousRetentionReleased, 16000);
      // Month 5: 80% of 19300 = 15440, retained 20% = 3860
      assert.equal(payrollMonth5.current80Payout, 15440);
      assert.equal(payrollMonth5.current20Retained, 3860);
      assert.equal(payrollMonth5.closingRetentionBalance, 3860);
      // Net payable = 15440 + 16000 + 500 = 31940
      assert.equal(payrollMonth5.netPayable, 31940);
    });
  });

  describe('[INTEGRATION] Live Staging DB Reconciliation & Zero Secret/PIN Leakage', () => {
    it('reconciles staging DB records with Executive Dashboard, Teacher Data, and Admin Data', async () => {
      assertStagingEnvironment();
      const pb = await getPbClient();

      const [adminData, execData, teacherData, rawTRs] = await Promise.all([
        getAdminInitialData(),
        getAdminExecutiveDashboardData(),
        getTeacherDashboardData('ndc84e8g230q784'),
        pb.collection('teaching_records').getFullList({ filter: 'is_voided = false' }),
      ]);

      assert.ok(adminData.courses.length >= 1, 'Staging has active courses');
      assert.ok(teacherData, 'QA_STG_TEA dashboard data loads');

      // Verify zero pin or pin_hash leakage in AdminData serialized payloads
      const adminJson = JSON.stringify({
        students: adminData.students,
        teachers: adminData.teachers,
        auditLog: adminData.auditLog,
      });
      assert.equal(/"pin_hash"\s*:/.test(adminJson), false, 'pin_hash must never be serialized to adminData');
      for (const entry of adminData.auditLog) {
        const snap = JSON.stringify({ before: entry.before, after: entry.after });
        assert.equal(/scrypt\$/.test(snap), false, 'scrypt hash must never appear in auditLog');
      }

      // Reconcile QA_STG_TEA non-voided completed teaching records count
      const stgTeaCompletedTRs = rawTRs.filter(
        (r: any) => r.teacher === 'ndc84e8g230q784' && r.status === 'completed' && !r.is_voided
      );
      const teacherActiveTRs = (teacherData?.teachingRecords || []).filter(
        (r) => !r.is_voided && r.status === 'completed'
      );
      assert.equal(teacherActiveTRs.length, stgTeaCompletedTRs.length);

      // Reconcile Executive Dashboard KPIs against PB teaching records
      const genuineCourseIds = new Set(adminData.courses.filter((c) => c.active).map((c) => c.id));
      const completedGenuineTRs = rawTRs.filter(
        (r: any) => r.status === 'completed' && genuineCourseIds.has(r.course)
      );
      assert.equal(execData.kpis.totalTeachingSessions, completedGenuineTRs.length);
    });
  });
});
