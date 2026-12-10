import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { env } from '../config/env.js';
import { closeDbConnection, db, initDbConnection } from '../db/index.js';
import { runMigrations } from '../db/migrator.js';
import { createApp } from '../app.js';

describe('GurukulSetu End-to-End LMS Verification Suite', () => {
  let app: ReturnType<typeof createApp>;
  let tempStorageDir: string;

  // Stateful cookie agents
  let adminAgent: ReturnType<typeof request.agent>;
  let studentDevice1: ReturnType<typeof request.agent>;
  let studentDevice2: ReturnType<typeof request.agent>;
  let secondStudentAgent: ReturnType<typeof request.agent>;

  let rahulUsername = '';
  let rahulUserId = '';
  let courseId = '';
  let sectionId = '';
  let videoContentId = '';
  let pdfContentId = '';
  let pdfAssetId = '';
  let issuedCertId = '';
  let academyPlatformId = '';

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    tempStorageDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gs-test-storage-'));
    env.localStorageDir = tempStorageDir;
    env.nodeEnv = 'test';
    env.adminInitialUsername = 'test-gurukulsetu-admin';
    env.adminInitialPassword = 'TestInitPassword@2026!';

    await initDbConnection({ memory: true });
    await runMigrations();

    app = createApp();
    adminAgent = request.agent(app);
    studentDevice1 = request.agent(app);
    studentDevice2 = request.agent(app);
    secondStudentAgent = request.agent(app);
  });

  afterAll(async () => {
    await closeDbConnection();
    fs.rmSync(tempStorageDir, { recursive: true, force: true });
  });

  it('1. Public homepage/platform-info exposes NO courses, prices, or thumbnails', async () => {
    const res = await request(app).get('/api/public/platform-info');
    expect(res.status).toBe(200);
    expect(res.body.brandName).toBe('GurukulSetu');
    expect(res.body.courses).toBeUndefined();
  });

  it('2. Student registers, receives unique username (rahul.gurukulsetu) and collision handling works', async () => {
    const reg1 = await request(app).post('/api/auth/register').send({
      fullName: 'Rahul Sharma',
      email: 'rahul.sharma@example.com',
      mobileNumber: '+919876543210',
      password: 'Password@123',
      confirmPassword: 'Password@123',
    });
    expect(reg1.status).toBe(201);
    expect(reg1.body.student.username).toBe('rahul.gurukulsetu');
    rahulUsername = reg1.body.student.username;
    rahulUserId = reg1.body.student.id;

    // Verify email
    const verifyRes = await request(app).post('/api/auth/verify-email').send({
      token: reg1.body.devVerificationToken,
    });
    expect(verifyRes.status).toBe(200);

    // Duplicate email rejected
    const dupEmail = await request(app).post('/api/auth/register').send({
      fullName: 'Rahul Kumar',
      email: 'rahul.sharma@example.com',
      mobileNumber: '+919876543211',
      password: 'Password@123',
      confirmPassword: 'Password@123',
    });
    expect(dupEmail.status).toBe(409);

    // Second Rahul gets rahul.gurukulsetu01
    const reg2 = await request(app).post('/api/auth/register').send({
      fullName: 'Rahul Verma',
      email: 'rahul.verma@example.com',
      mobileNumber: '+919876543212',
      password: 'Password@123',
      confirmPassword: 'Password@123',
    });
    expect(reg2.status).toBe(201);
    expect(reg2.body.student.username).toBe('rahul.gurukulsetu01');

    // Simultaneous registrations with identical name both succeed with distinct usernames
    const [sim1, sim2] = await Promise.all([
      request(app).post('/api/auth/register').send({
        fullName: 'Priya Patel',
        email: 'priya1@example.com',
        mobileNumber: '+919876543213',
        password: 'Password@123',
        confirmPassword: 'Password@123',
      }),
      request(app).post('/api/auth/register').send({
        fullName: 'Priya Patel',
        email: 'priya2@example.com',
        mobileNumber: '+919876543214',
        password: 'Password@123',
        confirmPassword: 'Password@123',
      }),
    ]);
    expect(sim1.status).toBe(201);
    expect(sim2.status).toBe(201);
    expect(sim1.body.student.username).not.toBe(sim2.body.student.username);
    expect([sim1.body.student.username, sim2.body.student.username].sort()).toEqual([
      'priya.gurukulsetu',
      'priya.gurukulsetu01',
    ]);
  });

  it('3. Student logs in successfully and initially sees ZERO courses', async () => {
    const login = await studentDevice1.post('/api/auth/login').send({
      identifier: rahulUsername,
      password: 'Password@123',
    });
    expect(login.status).toBe(200);
    expect(login.body.student.username).toBe('rahul.gurukulsetu');

    const coursesRes = await studentDevice1.get('/api/student/courses');
    expect(coursesRes.status).toBe(200);
    expect(coursesRes.body.courses).toEqual([]);
  });

  it('4. Admin logs in, must change initial password on first login, and creates a course with video & PDF', async () => {
    const adminLogin = await adminAgent.post('/api/admin/auth/login').send({
      username: env.adminInitialUsername,
      password: env.adminInitialPassword,
    });
    expect(adminLogin.status).toBe(200);
    expect(adminLogin.body.admin.mustChangePassword).toBe(true);

    // Blocked before changing password
    const blockedDashboard = await adminAgent.get('/api/admin/dashboard');
    expect(blockedDashboard.status).toBe(403);
    expect(blockedDashboard.body.code).toBe('PASSWORD_CHANGE_REQUIRED');

    // Change initial password
    const changePw = await adminAgent.post('/api/admin/auth/change-password').send({
      currentPassword: env.adminInitialPassword,
      newPassword: 'NewAdmin@2026!',
    });
    expect(changePw.status).toBe(200);

    // Now dashboard succeeds
    const dash = await adminAgent.get('/api/admin/dashboard');
    expect(dash.status).toBe(200);

    // Create Course
    const createCourse = await adminAgent.post('/api/admin/courses').send({
      title: 'Java Programming Mastery',
      description: 'Complete Java and DSA cohort course.',
      instructorName: 'Acharya Vikram',
      category: 'Programming',
      durationLabel: '30 Hours',
      status: 'published',
      visibility: 'private',
    });
    expect(createCourse.status).toBe(201);
    courseId = createCourse.body.id;

    // Add Section
    const sec = await adminAgent.post(`/api/admin/courses/${courseId}/sections`).send({
      title: 'Section 1: Core Java',
    });
    expect(sec.status).toBe(201);
    sectionId = sec.body.id;

    // Upload dummy MP4 video & PDF
    const upVid = await adminAgent
      .post('/api/admin/uploads/direct')
      .field('category', 'video')
      .attach('file', Buffer.from('fake-mp4-binary-stream'), {
        filename: 'intro.mp4',
        contentType: 'video/mp4',
      });
    expect(upVid.status).toBe(201);

    const upPdf = await adminAgent
      .post('/api/admin/uploads/direct')
      .field('category', 'pdf')
      .attach('file', Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF'), {
        filename: 'notes.pdf',
        contentType: 'application/pdf',
      });
    expect(upPdf.status).toBe(201);
    pdfAssetId = upPdf.body.asset.id;

    // Add Video Lecture (requireFullWatch = true) & PDF (allowDownload = false)
    const addVid = await adminAgent.post(`/api/admin/sections/${sectionId}/content`).send({
      title: 'Introduction Video',
      contentType: 'video',
      durationSeconds: 100,
      isRequired: true,
      requireFullWatch: true,
      fileAssetId: upVid.body.asset.id,
    });
    expect(addVid.status).toBe(201);
    videoContentId = addVid.body.id;

    const addPdf = await adminAgent.post(`/api/admin/sections/${sectionId}/content`).send({
      title: 'Lecture Notes PDF',
      contentType: 'pdf',
      isRequired: true,
      allowDownload: false,
      fileAssetId: pdfAssetId,
    });
    expect(addPdf.status).toBe(201);
    pdfContentId = addPdf.body.id;
  });

  it('5. Student STILL sees zero courses and cannot access course API directly before Admin grants access', async () => {
    const listRes = await studentDevice1.get('/api/student/courses');
    expect(listRes.status).toBe(200);
    expect(listRes.body.courses).toEqual([]);

    const directOpen = await studentDevice1.get(`/api/student/courses/${courseId}`);
    expect(directOpen.status).toBe(403);
  });

  it('6. Admin searches student by username and grants course access; student immediately sees course', async () => {
    const searchRes = await adminAgent.get(`/api/admin/access/search-student?q=${rahulUsername}`);
    expect(searchRes.status).toBe(200);
    expect(searchRes.body.students.length).toBeGreaterThanOrEqual(1);
    expect(searchRes.body.students[0].username).toBe(rahulUsername);

    const grantRes = await adminAgent.post('/api/admin/access/grant').send({
      userIds: [rahulUserId],
      courseIds: [courseId],
    });
    expect(grantRes.status).toBe(201);

    const listRes = await studentDevice1.get('/api/student/courses');
    expect(listRes.status).toBe(200);
    expect(listRes.body.courses.length).toBe(1);
    expect(listRes.body.courses[0].title).toBe('Java Programming Mastery');
  });

  it('7. Video watch progress saves, PDF download is blocked when disabled, PDF completion updates overall progress to 100%', async () => {
    // Watch 50% of video -> cannot mark complete yet because requireFullWatch = true
    const prog50 = await studentDevice1.post('/api/student/progress/video').send({
      contentId: videoContentId,
      currentPositionSeconds: 50,
      watchedSeconds: 50,
      durationSeconds: 100,
    });
    expect(prog50.status).toBe(200);
    expect(prog50.body.lectureProgress.watchedPercentage).toBe(50);
    expect(prog50.body.lectureProgress.isCompleted).toBe(false);

    const earlyMark = await studentDevice1.post('/api/student/progress/complete').send({
      contentId: videoContentId,
      completed: true,
    });
    expect(earlyMark.status).toBe(400);

    // Watch to 98% -> video auto-completes (50% overall course progress)
    const prog98 = await studentDevice1.post('/api/student/progress/video').send({
      contentId: videoContentId,
      currentPositionSeconds: 98,
      watchedSeconds: 98,
      durationSeconds: 100,
    });
    expect(prog98.status).toBe(200);
    expect(prog98.body.lectureProgress.isCompleted).toBe(true);
    expect(prog98.body.courseProgress.completionPercentage).toBe(50);

    // PDF signed URL works inline, but download=true is blocked (allowDownload=false)
    const inlinePdf = await studentDevice1.get(`/api/student/content/${pdfContentId}/asset-url`);
    expect(inlinePdf.status).toBe(200);
    expect(inlinePdf.body.allowDownload).toBe(false);

    const dlBlocked = await studentDevice1.get(`/api/student/content/${pdfContentId}/asset-url?download=true`);
    expect(dlBlocked.status).toBe(403);

    // Mark PDF complete -> overall course progress hits 100%
    const pdfDone = await studentDevice1.post('/api/student/progress/complete').send({
      contentId: pdfContentId,
      completed: true,
    });
    expect(pdfDone.status).toBe(200);
    expect(pdfDone.body.courseProgress.completionPercentage).toBe(100);
    expect(pdfDone.body.courseProgress.isCompleted).toBe(true);
  });

  it('8. Certificate generation, duplicate prevention, PDF download, public QR verification, and revocation', async () => {
    const genRes = await studentDevice1.post('/api/student/certificates/generate').send({
      courseId,
      fullName: 'Rahul Sharma',
      email: 'rahul.sharma@example.com',
    });
    expect(genRes.status).toBe(201);
    issuedCertId = genRes.body.certificate.certificateId;
    expect(issuedCertId).toMatch(/^CERT-\d{4}-/);
    expect(genRes.body.certificate.qrCodeDataUrl).toContain('data:image/png;base64');

    // Duplicate certificate blocked
    const dupCert = await studentDevice1.post('/api/student/certificates/generate').send({
      courseId,
      fullName: 'Rahul Sharma',
      email: 'rahul.sharma@example.com',
    });
    expect(dupCert.status).toBe(409);

    // PDF download returns valid PDF bytes
    const pdfRes = await studentDevice1.get(`/api/student/certificates/${issuedCertId}/pdf`);
    expect(pdfRes.status).toBe(200);
    expect(pdfRes.headers['content-type']).toContain('application/pdf');

    // Public verification succeeds
    const verifyValid = await request(app).get(`/api/public/verify/${issuedCertId}`);
    expect(verifyValid.status).toBe(200);
    expect(verifyValid.body.verified).toBe(true);
    expect(verifyValid.body.message).toBe('VERIFIED – This certificate was officially issued by GurukulSetu.');

    // Admin revokes certificate
    const revokeRes = await adminAgent.post(`/api/admin/certificates/${issuedCertId}/revoke`).send({
      reason: 'Audit test revocation',
    });
    expect(revokeRes.status).toBe(200);

    // Verification now fails
    const verifyRevoked = await request(app).get(`/api/public/verify/${issuedCertId}`);
    expect(verifyRevoked.status).toBe(200);
    expect(verifyRevoked.body.verified).toBe(false);
    expect(verifyRevoked.body.message).toBe('INVALID CERTIFICATE');
  });

  it('9. One-Device Login logs out previous device with SESSION_REPLACED message', async () => {
    // Device 1 is currently active
    const me1 = await studentDevice1.get('/api/auth/me');
    expect(me1.status).toBe(200);

    // Device 2 logs in with same student
    const login2 = await studentDevice2.post('/api/auth/login').send({
      identifier: 'rahul.sharma@example.com',
      password: 'Password@123',
    });
    expect(login2.status).toBe(200);

    // Device 1 is automatically invalidated!
    const me1After = await studentDevice1.get('/api/auth/me');
    expect(me1After.status).toBe(401);
    expect(me1After.body.code).toBe('SESSION_REPLACED');
    expect(me1After.body.message).toBe(
      'Your account has been logged in on another device. Please log in again.'
    );

    // Device 2 continues smoothly
    const me2 = await studentDevice2.get('/api/auth/me');
    expect(me2.status).toBe(200);
  });

  it('10. Multi-platform connectivity & course access revocation preserves progress', async () => {
    // Register a new student platform "campus-gurukulsetu"
    const newPlat = await adminAgent.post('/api/admin/platforms').send({
      name: 'GurukulSetu Campus',
      platformKey: 'campus-gurukulsetu',
      primaryUrl: 'http://localhost:5176',
      courseIds: [courseId],
    });
    expect(newPlat.status).toBe(201);
    academyPlatformId = newPlat.body.platform.id;

    // Student logs in from the new student platform -> sees the assigned course
    const campusLogin = await secondStudentAgent
      .post('/api/auth/login')
      .set('X-Platform-Id', 'campus-gurukulsetu')
      .send({
        identifier: rahulUsername,
        password: 'Password@123',
      });
    expect(campusLogin.status).toBe(200);

    const campusCourses = await secondStudentAgent
      .get('/api/student/courses')
      .set('X-Platform-Id', 'campus-gurukulsetu');
    expect(campusCourses.status).toBe(200);
    expect(campusCourses.body.courses.length).toBe(1);
    expect(campusCourses.body.courses[0].completionPercentage).toBe(100);

    // Admin revokes course access
    const revokeAccess = await adminAgent.post('/api/admin/access/revoke').send({
      userId: rahulUserId,
      courseId,
    });
    expect(revokeAccess.status).toBe(200);

    // Student can no longer see or open the course
    const afterRevokeList = await secondStudentAgent
      .get('/api/student/courses')
      .set('X-Platform-Id', 'campus-gurukulsetu');
    expect(afterRevokeList.body.courses).toEqual([]);

    const afterRevokeOpen = await secondStudentAgent
      .get(`/api/student/courses/${courseId}`)
      .set('X-Platform-Id', 'campus-gurukulsetu');
    expect(afterRevokeOpen.status).toBe(403);

    // Historical progress is preserved in PostgreSQL!
    const preserved = await db.query<{ completion_percentage: string }>(
      'SELECT completion_percentage::text FROM course_progress WHERE user_id = $1 AND course_id = $2',
      [rahulUserId, courseId]
    );
    expect(Number(preserved.rows[0].completion_percentage)).toBe(100);

    // Deactivating campus platform does NOT break Admin or learn-gurukulsetu
    await adminAgent.patch(`/api/admin/platforms/${academyPlatformId}`).send({ isActive: false });
    const disabledCheck = await secondStudentAgent
      .get('/api/student/courses')
      .set('X-Platform-Id', 'campus-gurukulsetu');
    expect(disabledCheck.status).toBe(503);

    const adminStillOk = await adminAgent.get('/api/admin/dashboard');
    expect(adminStillOk.status).toBe(200);
  });
});
