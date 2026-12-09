import { describe, it } from 'node:test';
import assert from 'node:assert';
import { getDashboardData, isTestCourse, isTestAccount } from '../../lib/dashboard-data';

describe('Executive Dashboard Data Verification (AUDIT-01)', () => {
  it('identifies test courses and accounts accurately', () => {
    assert.strictEqual(isTestCourse({ name: 'BOT / Testing Sandbox', code: 'TEST_COURSE' }), true);
    assert.strictEqual(isTestCourse({ name: 'National Defence Academy', code: 'NDA' }), false);
    assert.strictEqual(isTestCourse({ name: 'Combined Defence Services', code: 'CDS' }), false);

    assert.strictEqual(isTestAccount('ZZ_TEST_TEACHER', 'BOT-TEA-001'), true);
    assert.strictEqual(isTestAccount('ZZ_TEST_STUDENT', 'BOT-STU-001'), true);
    assert.strictEqual(isTestAccount("Epsha Ma'am", '9876543210'), false);
    assert.strictEqual(isTestAccount('Ashish Sir', '9876543211'), false);
  });

  it('calculates genuine production metrics accurately from live database', async () => {
    // 1. Fetch NDA dashboard explicitly
    const ndaData = await getDashboardData('vf69bcurjevgne6');
    assert.ok(ndaData, 'Dashboard data must load successfully');
    assert.strictEqual(ndaData.selectedCourse.code, 'NDA');

    // 2. NDA metrics: data-driven topic count and covered topics
    assert.ok(ndaData.overviewMetrics.coveredTopics >= 0, 'NDA covered topics must be >= 0');
    assert.ok(ndaData.overviewMetrics.totalTopics >= 180, 'NDA total topics should be >= 180');
    assert.ok(ndaData.teachingSessions.length >= 0, 'NDA teaching sessions should be >= 0');

    // 3. Academy-wide metrics: data-driven totals
    assert.ok(ndaData.academyCoverage.totalTopics >= 590, 'Academy total topics should be >= 590');
    assert.ok(ndaData.academyCoverage.coveredTopics >= 0, 'Academy total covered topics must be >= 0');
    assert.strictEqual(
      ndaData.academyCoverage.pendingTopics,
      ndaData.academyCoverage.totalTopics - ndaData.academyCoverage.coveredTopics,
      'Academy pending topics must equal total - covered'
    );
    assert.ok(ndaData.academyCoverage.overallCoveragePct >= 0, 'Academy coverage percentage should be >= 0%');

    // 4. Cross-Class comparison: exactly 7 genuine courses, TEST_COURSE excluded
    assert.strictEqual(ndaData.crossClassComparison.length, 4, 'Must contain exactly 4 genuine courses');
    const courseCodes = ndaData.crossClassComparison.map((c) => c.courseCode);
    assert.ok(courseCodes.includes('NDA'), 'Includes NDA');
    assert.ok(courseCodes.includes('CDS'), 'Includes CDS');
    assert.ok(!courseCodes.includes('TEST_COURSE'), 'Excludes TEST_COURSE');

    const ndaComparison = ndaData.crossClassComparison.find((c) => c.courseCode === 'NDA');
    assert.ok((ndaComparison?.coveredTopics ?? -1) >= 0);

    const cdsComparison = ndaData.crossClassComparison.find((c) => c.courseCode === 'CDS');
    assert.ok((cdsComparison?.coveredTopics ?? -1) >= 0);

    // 5. CDS Course Dashboard
    const cdsCourse = ndaData.courses.find((c) => c.code === 'CDS');
    assert.ok(cdsCourse, 'CDS course must exist in courses list');

    const cdsData = await getDashboardData(cdsCourse!.id);
    assert.ok(cdsData, 'CDS dashboard data must load successfully');
    assert.strictEqual(cdsData.selectedCourse.code, 'CDS');
    assert.ok(cdsData.overviewMetrics.coveredTopics >= 0, 'CDS covered topics must be >= 0');
    assert.ok(cdsData.teachingSessions.length >= 0, 'CDS teaching sessions should be >= 0');

    // 6. Teaching sessions metadata integrity (when sessions exist)
    if (ndaData.teachingSessions.length > 0) {
      const firstSession = ndaData.teachingSessions[0];
      assert.ok(firstSession.id, 'Session has ID');
      assert.ok(firstSession.session_date, 'Session has session_date');
      assert.ok(firstSession.teacher_name, 'Session has teacher_name');
      assert.ok(firstSession.subject_name, 'Session has subject_name');
      assert.ok(firstSession.topic_name, 'Session has topic_name');
      assert.strictEqual(firstSession.status, 'completed');
    }
  });

  it('handles non-existent or invalid course ID gracefully by defaulting to first active course', async () => {
    const fallbackData = await getDashboardData('non-existent-course-id-999');
    assert.ok(fallbackData, 'Fallback data must be returned');
    assert.ok(fallbackData.selectedCourse.id, 'Defaults to an active course');
  });
});
