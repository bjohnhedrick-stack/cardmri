import {
  ACCOUNT_TYPE_META,
  type AccountType,
  type Course,
  emailToInviteId,
  type EnrollmentStatus,
  isValidInstitutionEmail,
  type RoleInvite,
  type UserProfile,
  type UserStatus,
  VALIDATION_LIMITS,
} from '../types/portal';
import { sanitizeBoundedText } from './firebase';
import { downloadCsv, parseCsv } from './exportUtils';

export interface CsvInvitePlan {
  id: string;
  email: string;
  displayName: string;
  accountType: 'staff' | 'teacher';
  department: string;
  status: 'pending' | 'claimed';
  createdBy: string;
}

export interface CsvUserPlan {
  uid: string;
  displayName: string;
  accountType: AccountType;
  department: string;
  teacherInfo?: string;
  studentInfo?: string;
  status: UserStatus;
}

export interface CsvUserPrivatePlan {
  uid: string;
  email: string;
  personalGmail?: string;
  contactNumber?: string;
}

export interface CsvCoursePlan {
  id: string;
  code: string;
  title: string;
  department: string;
  room?: string;
  schedule: string;
  teacherId: string;
  teacherName: string;
  capacity: number;
  status: 'active' | 'archived';
}

export interface CsvEnrollmentPlan {
  id: string;
  courseId: string;
  courseCode: string;
  courseTitle: string;
  studentId: string;
  studentName: string;
  studentDepartment: string;
  teacherId: string;
  grade: string;
  attendancePct: number;
  status: EnrollmentStatus;
}

export interface CsvScholarshipPlan {
  id: string;
  title: string;
  description: string;
  program: string;
  benefit: string;
  deadline: string;
  requirements: string[];
  status: 'open' | 'closed';
  createdBy: string;
  createdByName: string;
}

export interface CsvRowIssue {
  rowNumber: number;
  message: string;
}

export interface CsvImportPlan {
  totalRows: number;
  headers: string[];
  users: CsvUserPlan[];
  privateInfos: CsvUserPrivatePlan[];
  courses: CsvCoursePlan[];
  enrollments: CsvEnrollmentPlan[];
  invites: CsvInvitePlan[];
  scholarships: CsvScholarshipPlan[];
  issues: CsvRowIssue[];
  skippedNotesCount: number;
}

const VALID_ENROLLMENT_STATUSES: ReadonlySet<EnrollmentStatus> = new Set([
  'pending',
  'enrolled',
  'completed',
  'dropped',
]);

const VALID_USER_STATUSES: ReadonlySet<UserStatus> = new Set([
  'active',
  'pending',
  'suspended',
]);

function toSafeId(raw: string, maxLength = 56): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, maxLength);
  return cleaned || 'item';
}

function normalizePersonName(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/^(prof\.?|dr\.?|mr\.?|ms\.?|mrs\.?)\s+/i, '')
    .replace(/,\s*(cpa|phd|mba|mit|lpt)$/i, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function pickField(row: Record<string, string>, candidates: string[]): string {
  for (const key of candidates) {
    const val = row[key];
    if (val !== undefined && val.trim() !== '') {
      return val.trim();
    }
  }
  return '';
}

function sanitizeOptionalGmail(raw: string): string | undefined {
  const clean = sanitizeBoundedText(raw.toLowerCase(), VALIDATION_LIMITS.PERSONAL_GMAIL_MAX);
  if (!clean) return undefined;
  return /^[^@\s]+@gmail\.com$/.test(clean) ? clean : undefined;
}

function sanitizeOptionalContact(raw: string): string | undefined {
  const clean = sanitizeBoundedText(raw, VALIDATION_LIMITS.CONTACT_NUMBER_MAX);
  if (!clean) return undefined;
  return /^[0-9+\-\s()]{7,24}$/.test(clean) ? clean : undefined;
}

export function buildCsvImportPlan(
  csvText: string,
  context: {
    existingCourses: Course[];
    existingUsers: UserProfile[];
    existingInvites: RoleInvite[];
    adminUid: string;
    adminName: string;
    allowInvites: boolean;
  }
): CsvImportPlan {
  const parsed = parseCsv(csvText);
  const issues: CsvRowIssue[] = [];

  if (parsed.headers.length === 0 || parsed.rows.length === 0) {
    return {
      totalRows: 0,
      headers: parsed.headers,
      users: [],
      privateInfos: [],
      courses: [],
      enrollments: [],
      invites: [],
      scholarships: [],
      issues: [
        {
          rowNumber: 1,
          message: 'CSV file is empty or contains no data rows.',
        },
      ],
      skippedNotesCount: 0,
    };
  }

  // Lookup existing courses by normalized code
  const existingCourseByCode = new Map<string, Course>();
  for (const c of context.existingCourses) {
    existingCourseByCode.set(c.code.trim().toUpperCase(), c);
  }

  // Lookup existing users by normalized display name (used when CSV has no unique email)
  const teacherByName = new Map<string, UserProfile>();
  const studentByName = new Map<string, UserProfile>();
  for (const u of context.existingUsers) {
    if (u.accountType === 'teacher') {
      teacherByName.set(u.displayName.trim().toLowerCase(), u);
      teacherByName.set(normalizePersonName(u.displayName), u);
    } else if (u.accountType === 'student') {
      studentByName.set(u.displayName.trim().toLowerCase(), u);
      studentByName.set(normalizePersonName(u.displayName), u);
    }
  }

  const existingInviteByEmail = new Map<string, RoleInvite>();
  for (const inv of context.existingInvites) {
    existingInviteByEmail.set(inv.email.trim().toLowerCase(), inv);
  }

  const usersMap = new Map<string, CsvUserPlan>();
  const privateInfosMap = new Map<string, CsvUserPrivatePlan>();
  const coursesMap = new Map<string, CsvCoursePlan>();
  const enrollmentsMap = new Map<string, CsvEnrollmentPlan>();
  const invitesMap = new Map<string, CsvInvitePlan>();
  const scholarshipsMap = new Map<string, CsvScholarshipPlan>();
  let skippedNotesCount = 0;

  parsed.rows.forEach((row, idx) => {
    const rowNumber = idx + 2; // 1-indexed including header row

    const program = pickField(row, ['program', 'department', 'dept', 'college_program']);
    const rawCode = pickField(row, ['course_code', 'code', 'subject_code']);
    const rawTitle = pickField(row, ['course_title', 'title', 'course_name', 'subject_title']);
    const rawRoom = pickField(row, ['room', 'classroom', 'location']);
    const rawSchedule = pickField(row, ['schedule', 'class_schedule', 'time_schedule']);
    const rawCapacity = pickField(row, ['capacity', 'seats', 'max_capacity']);
    const rawCourseStatus = pickField(row, ['course_status']).toLowerCase();

    const rawRole = pickField(row, ['account_type', 'role']).toLowerCase();
    const rawGenericEmail = pickField(row, ['email']).toLowerCase();
    const rawGenericName = pickField(row, ['display_name', 'full_name', 'name']);

    const rawTeacherName =
      pickField(row, ['teacher_name', 'faculty_name', 'instructor']) ||
      (rawRole === 'teacher' ? rawGenericName : '');
    const rawTeacherEmail = (
      pickField(row, ['teacher_email', 'faculty_email']) ||
      (rawRole === 'teacher' ? rawGenericEmail : '')
    ).toLowerCase();

    const rawStudentName =
      pickField(row, ['student_name', 'learner_name']) ||
      (rawRole === 'student' ? rawGenericName : '');
    const rawStudentEmail = (
      pickField(row, ['student_email']) ||
      (rawRole === 'student' ? rawGenericEmail : '')
    ).toLowerCase();

    const rawStudentInfo = pickField(row, ['student_info', 'year_section', 'year_level']);
    const rawTeacherInfo = pickField(row, ['teacher_info', 'credentials', 'faculty_rank']);
    const rawPersonalGmail = pickField(row, ['personal_gmail', 'gmail']);
    const rawContactNumber = pickField(row, ['contact_number', 'phone', 'mobile']);

    const rawUserStatus = pickField(row, [
      'account_status',
      ...(rawCode ? [] : ['status']),
    ]).toLowerCase();
    const userStatus: UserStatus = VALID_USER_STATUSES.has(rawUserStatus as UserStatus)
      ? (rawUserStatus as UserStatus)
      : 'active';

    const rawEnrollmentStatus = pickField(row, [
      'enrollment_status',
      ...(rawCode ? ['status'] : []),
    ]).toLowerCase();
    const rawGrade = pickField(row, ['grade', 'final_grade']);
    const rawAttendance = pickField(row, ['attendance_pct', 'attendance', 'attendance_rate']);
    const rawScholarshipTitle = pickField(row, ['scholarship_title', 'scholarship']);

    const hasRatingOrAppOnly = Boolean(
      pickField(row, ['teacher_rating_overall', 'scholarship_status'])
    );
    if (hasRatingOrAppOnly) {
      skippedNotesCount++;
    }

    const personalGmail = sanitizeOptionalGmail(rawPersonalGmail);
    const contactNumber = sanitizeOptionalContact(rawContactNumber);

    // 1. Staff Invite + Profile (when account_type/role === 'staff')
    if (rawRole === 'staff' && rawGenericEmail) {
      if (!isValidInstitutionEmail(rawGenericEmail)) {
        issues.push({
          rowNumber,
          message: `Skipped staff row "${rawGenericEmail}": must be a valid @cmdi.edu.ph email.`,
        });
      } else {
        const cleanName = sanitizeBoundedText(
          rawGenericName || rawGenericEmail.split('@')[0],
          VALIDATION_LIMITS.DISPLAY_NAME_MAX
        );
        if (cleanName.length < VALIDATION_LIMITS.DISPLAY_NAME_MIN) {
          issues.push({
            rowNumber,
            message: `Skipped staff row "${rawGenericEmail}": name must be at least 2 characters.`,
          });
        } else {
          const cleanDept = sanitizeBoundedText(
            program || ACCOUNT_TYPE_META.staff.defaultDepartment,
            VALIDATION_LIMITS.DEPARTMENT_MAX
          );
          const staffUid = `csv_staff_${emailToInviteId(rawGenericEmail).slice(0, 46)}`;
          usersMap.set(staffUid, {
            uid: staffUid,
            displayName: cleanName,
            accountType: 'staff',
            department: cleanDept,
            status: userStatus,
          });
          privateInfosMap.set(staffUid, {
            uid: staffUid,
            email: rawGenericEmail,
            ...(personalGmail ? { personalGmail } : {}),
            ...(contactNumber ? { contactNumber } : {}),
          });
          if (context.allowInvites) {
            const existingInv = existingInviteByEmail.get(rawGenericEmail);
            invitesMap.set(rawGenericEmail, {
              id: emailToInviteId(rawGenericEmail),
              email: rawGenericEmail,
              displayName: cleanName,
              accountType: 'staff',
              department: cleanDept,
              status: existingInv?.status === 'claimed' ? 'claimed' : 'pending',
              createdBy: context.adminUid,
            });
          }
        }
      }
    }

    // 2. Teacher Invite + Profile
    let rowTeacherUid: string | null = null;
    if (rawTeacherEmail && context.allowInvites) {
      if (!isValidInstitutionEmail(rawTeacherEmail)) {
        issues.push({
          rowNumber,
          message: `Teacher email "${rawTeacherEmail}" is not a valid @cmdi.edu.ph email; teacher invite skipped.`,
        });
      } else {
        const existingInv = existingInviteByEmail.get(rawTeacherEmail);
        const cleanTeacherDisplay = sanitizeBoundedText(
          rawTeacherName || rawTeacherEmail.split('@')[0],
          VALIDATION_LIMITS.DISPLAY_NAME_MAX
        );
        if (cleanTeacherDisplay.length >= VALIDATION_LIMITS.DISPLAY_NAME_MIN) {
          invitesMap.set(rawTeacherEmail, {
            id: emailToInviteId(rawTeacherEmail),
            email: rawTeacherEmail,
            displayName: cleanTeacherDisplay,
            accountType: 'teacher',
            department: sanitizeBoundedText(
              program || ACCOUNT_TYPE_META.teacher.defaultDepartment,
              VALIDATION_LIMITS.DEPARTMENT_MAX
            ),
            status: existingInv?.status === 'claimed' ? 'claimed' : 'pending',
            createdBy: context.adminUid,
          });
        }
      }
    }

    // Create/Update Teacher UserProfile when row is explicitly a teacher record OR has teacher fields without student_name
    const isTeacherRosterRow =
      rawRole === 'teacher' || (Boolean(rawTeacherName || rawTeacherEmail) && !rawStudentName);
    if (isTeacherRosterRow && (rawTeacherName || rawTeacherEmail)) {
      const cleanTeacherDisplay = sanitizeBoundedText(
        rawTeacherName || rawTeacherEmail.split('@')[0],
        VALIDATION_LIMITS.DISPLAY_NAME_MAX
      );
      if (cleanTeacherDisplay.length < VALIDATION_LIMITS.DISPLAY_NAME_MIN) {
        issues.push({
          rowNumber,
          message: `Skipped teacher row: teacher name must be at least 2 characters.`,
        });
      } else {
        const existingInv = rawTeacherEmail
          ? existingInviteByEmail.get(rawTeacherEmail)
          : undefined;
        const matchedRealTeacher =
          existingInv?.status === 'claimed'
            ? teacherByName.get(cleanTeacherDisplay.toLowerCase()) ||
              teacherByName.get(normalizePersonName(cleanTeacherDisplay))
            : !rawTeacherEmail
            ? teacherByName.get(cleanTeacherDisplay.toLowerCase()) ||
              teacherByName.get(normalizePersonName(cleanTeacherDisplay))
            : undefined;

        rowTeacherUid =
          matchedRealTeacher?.uid ||
          (rawTeacherEmail && isValidInstitutionEmail(rawTeacherEmail)
            ? `csv_teacher_${emailToInviteId(rawTeacherEmail).slice(0, 44)}`
            : `csv_teacher_${toSafeId(cleanTeacherDisplay, 44)}`);

        const cleanDept = sanitizeBoundedText(
          program || ACCOUNT_TYPE_META.teacher.defaultDepartment,
          VALIDATION_LIMITS.DEPARTMENT_MAX
        );
        const cleanTeacherInfo = rawTeacherInfo
          ? sanitizeBoundedText(rawTeacherInfo, VALIDATION_LIMITS.TEACHER_INFO_MAX)
          : undefined;

        usersMap.set(rowTeacherUid, {
          uid: rowTeacherUid,
          displayName: cleanTeacherDisplay,
          accountType: 'teacher',
          department: cleanDept,
          ...(cleanTeacherInfo ? { teacherInfo: cleanTeacherInfo } : {}),
          status: userStatus,
        });

        if (rawTeacherEmail && isValidInstitutionEmail(rawTeacherEmail)) {
          privateInfosMap.set(rowTeacherUid, {
            uid: rowTeacherUid,
            email: rawTeacherEmail,
            ...(personalGmail ? { personalGmail } : {}),
            ...(contactNumber ? { contactNumber } : {}),
          });
        }
      }
    }

    // 3. Student Profile (when row represents a student or has student_name)
    let rowStudentUid: string | null = null;
    let cleanStudentName = '';
    if (rawStudentName || (rawRole === 'student' && rawStudentEmail)) {
      cleanStudentName = sanitizeBoundedText(
        rawStudentName || rawStudentEmail.split('@')[0],
        VALIDATION_LIMITS.DISPLAY_NAME_MAX
      );
      if (cleanStudentName.length < VALIDATION_LIMITS.DISPLAY_NAME_MIN) {
        issues.push({
          rowNumber,
          message: `Skipped student row: student name must be at least 2 characters.`,
        });
      } else {
        const matchedRealStudent = !rawStudentEmail
          ? studentByName.get(cleanStudentName.toLowerCase()) ||
            studentByName.get(normalizePersonName(cleanStudentName))
          : undefined;

        rowStudentUid =
          matchedRealStudent?.uid ||
          (rawStudentEmail && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(rawStudentEmail)
            ? `csv_student_${emailToInviteId(rawStudentEmail).slice(0, 44)}`
            : `csv_student_${toSafeId(cleanStudentName, 44)}`);

        const cleanStudentDept = sanitizeBoundedText(
          program || ACCOUNT_TYPE_META.student.defaultDepartment,
          VALIDATION_LIMITS.DEPARTMENT_MAX
        );
        const cleanStudentInfo = rawStudentInfo
          ? sanitizeBoundedText(rawStudentInfo, VALIDATION_LIMITS.STUDENT_INFO_MAX)
          : undefined;

        // Only populate Student UserProfile if explicit student email or student roster row
        if (rawRole === 'student' || (rawStudentEmail && isValidInstitutionEmail(rawStudentEmail))) {
          usersMap.set(rowStudentUid, {
            uid: rowStudentUid,
            displayName: cleanStudentName,
            accountType: 'student',
            department: cleanStudentDept,
            ...(cleanStudentInfo ? { studentInfo: cleanStudentInfo } : {}),
            status: userStatus,
          });
          if (rawStudentEmail && isValidInstitutionEmail(rawStudentEmail)) {
            privateInfosMap.set(rowStudentUid, {
              uid: rowStudentUid,
              email: rawStudentEmail,
              ...(personalGmail ? { personalGmail } : {}),
              ...(contactNumber ? { contactNumber } : {}),
            });
          } else if (rawStudentEmail && !isValidInstitutionEmail(rawStudentEmail)) {
            issues.push({
              rowNumber,
              message: `Student email "${rawStudentEmail}" is not @cmdi.edu.ph; private email omitted.`,
            });
          }
        }
      }
    }

    // 4. Scholarship catalog creation
    if (rawScholarshipTitle.length >= VALIDATION_LIMITS.SCHOLARSHIP_TITLE_MIN) {
      const schTitle = sanitizeBoundedText(
        rawScholarshipTitle,
        VALIDATION_LIMITS.SCHOLARSHIP_TITLE_MAX
      );
      const schId = `sch_${toSafeId(schTitle, 64)}`;
      if (!scholarshipsMap.has(schId)) {
        scholarshipsMap.set(schId, {
          id: schId,
          title: schTitle,
          description: sanitizeBoundedText(
            `Institutional scholarship grant imported for ${program || 'CMDI College Programs'}.`,
            VALIDATION_LIMITS.SCHOLARSHIP_DESC_MAX
          ),
          program: sanitizeBoundedText(
            program || 'All College Programs',
            VALIDATION_LIMITS.SCHOLARSHIP_PROGRAM_MAX
          ),
          benefit: 'Tuition & Academic Support Grant',
          deadline: '2026-12-31',
          requirements: ['Official Grade Slip / Enrollment Form'],
          status: 'open',
          createdBy: context.adminUid,
          createdByName: sanitizeBoundedText(
            context.adminName,
            VALIDATION_LIMITS.DISPLAY_NAME_MAX
          ),
        });
      }
    }

    // 5. Course & Enrollment resolution (only when course fields are present)
    const hasAnyCourseField = Boolean(rawCode || rawTitle);
    if (!hasAnyCourseField) {
      const handledDirectoryRow =
        Boolean(rowTeacherUid) || Boolean(rowStudentUid) || Boolean(rawScholarshipTitle) || rawRole === 'staff';
      if (!handledDirectoryRow) {
        issues.push({
          rowNumber,
          message: 'Row skipped: missing course, student, teacher, or account fields.',
        });
      }
      return;
    }

    const cleanCode = sanitizeBoundedText(
      rawCode.toUpperCase(),
      VALIDATION_LIMITS.COURSE_CODE_MAX
    );
    const cleanTitle = sanitizeBoundedText(rawTitle, VALIDATION_LIMITS.COURSE_TITLE_MAX);

    if (cleanCode.length < VALIDATION_LIMITS.COURSE_CODE_MIN) {
      issues.push({
        rowNumber,
        message: `Course skipped: course code "${rawCode}" must be at least 2 characters.`,
      });
      return;
    }
    if (cleanTitle.length < VALIDATION_LIMITS.COURSE_TITLE_MIN) {
      issues.push({
        rowNumber,
        message: `Course skipped for ${cleanCode}: course title must be at least 2 characters.`,
      });
      return;
    }

    const existingCourse = existingCourseByCode.get(cleanCode);
    const courseId = existingCourse
      ? existingCourse.id
      : `course_${toSafeId(cleanCode, 48)}`;

    const cleanTeacherName = sanitizeBoundedText(
      rawTeacherName || existingCourse?.teacherName || 'CMDI Faculty',
      VALIDATION_LIMITS.DISPLAY_NAME_MAX
    );
    const matchedTeacher =
      teacherByName.get(cleanTeacherName.toLowerCase()) ||
      teacherByName.get(normalizePersonName(cleanTeacherName));

    const resolvedTeacherId =
      rowTeacherUid ||
      matchedTeacher?.uid ||
      (existingCourse &&
      (existingCourse.teacherName.trim().toLowerCase() === cleanTeacherName.toLowerCase() ||
        normalizePersonName(existingCourse.teacherName) === normalizePersonName(cleanTeacherName))
        ? existingCourse.teacherId
        : rawTeacherEmail && isValidInstitutionEmail(rawTeacherEmail)
        ? `csv_teacher_${emailToInviteId(rawTeacherEmail).slice(0, 44)}`
        : `csv_teacher_${toSafeId(cleanTeacherName, 44)}`);

    const cleanDept = sanitizeBoundedText(
      program || existingCourse?.department || 'General Education',
      VALIDATION_LIMITS.COURSE_DEPT_MAX
    );
    const cleanRoom = rawRoom
      ? sanitizeBoundedText(rawRoom, VALIDATION_LIMITS.COURSE_ROOM_MAX)
      : existingCourse?.room;
    const cleanSchedule = sanitizeBoundedText(
      rawSchedule || existingCourse?.schedule || 'TBA',
      VALIDATION_LIMITS.COURSE_SCHEDULE_MAX
    );
    const parsedCap = Number.parseInt(rawCapacity, 10);
    const cleanCapacity = Number.isFinite(parsedCap)
      ? Math.max(
          VALIDATION_LIMITS.COURSE_CAPACITY_MIN,
          Math.min(VALIDATION_LIMITS.COURSE_CAPACITY_MAX, parsedCap)
        )
      : existingCourse?.capacity || 40;
    const courseStatus: 'active' | 'archived' =
      rawCourseStatus === 'archived' ? 'archived' : existingCourse?.status || 'active';

    const coursePlan: CsvCoursePlan = {
      id: courseId,
      code: cleanCode,
      title: cleanTitle,
      department: cleanDept,
      ...(cleanRoom ? { room: cleanRoom } : {}),
      schedule: cleanSchedule,
      teacherId: resolvedTeacherId,
      teacherName: cleanTeacherName,
      capacity: cleanCapacity,
      status: courseStatus,
    };

    const canonicalCourse = coursesMap.get(courseId) || coursePlan;
    coursesMap.set(courseId, canonicalCourse);

    // 6. Enrollment row (if valid student on this row)
    if (rowStudentUid && cleanStudentName.length >= VALIDATION_LIMITS.DISPLAY_NAME_MIN) {
      let enrollmentStatus: EnrollmentStatus = 'enrolled';
      if (rawEnrollmentStatus) {
        if (VALID_ENROLLMENT_STATUSES.has(rawEnrollmentStatus as EnrollmentStatus)) {
          enrollmentStatus = rawEnrollmentStatus as EnrollmentStatus;
        } else {
          issues.push({
            rowNumber,
            message: `Unknown enrollment status "${rawEnrollmentStatus}" for ${cleanStudentName} in ${cleanCode}; defaulted to "enrolled".`,
          });
        }
      }

      const cleanGrade = sanitizeBoundedText(
        rawGrade || 'In Progress',
        VALIDATION_LIMITS.GRADE_MAX
      );

      let attendancePct = 100;
      if (rawAttendance) {
        const numeric = Number.parseFloat(rawAttendance.replace(/%$/, ''));
        if (Number.isFinite(numeric)) {
          attendancePct = Math.max(0, Math.min(100, Math.round(numeric)));
        } else {
          issues.push({
            rowNumber,
            message: `Invalid attendance "${rawAttendance}" for ${cleanStudentName}; defaulted to 100%.`,
          });
        }
      }

      const enrollmentId = `${courseId}_${rowStudentUid}`.slice(0, VALIDATION_LIMITS.ID_MAX);

      enrollmentsMap.set(enrollmentId, {
        id: enrollmentId,
        courseId,
        courseCode: canonicalCourse.code,
        courseTitle: canonicalCourse.title,
        studentId: rowStudentUid,
        studentName: cleanStudentName,
        studentDepartment: sanitizeBoundedText(
          program || canonicalCourse.department,
          VALIDATION_LIMITS.DEPARTMENT_MAX
        ),
        teacherId: canonicalCourse.teacherId,
        grade: cleanGrade,
        attendancePct,
        status: enrollmentStatus,
      });
    }
  });

  return {
    totalRows: parsed.rows.length,
    headers: parsed.headers,
    users: Array.from(usersMap.values()),
    privateInfos: Array.from(privateInfosMap.values()),
    courses: Array.from(coursesMap.values()),
    enrollments: Array.from(enrollmentsMap.values()),
    invites: Array.from(invitesMap.values()),
    scholarships: Array.from(scholarshipsMap.values()),
    issues,
    skippedNotesCount,
  };
}

export function downloadSampleAdminCsv(): void {
  const headers = [
    'record_id',
    'record_type',
    'program',
    'course_code',
    'course_title',
    'room',
    'schedule',
    'teacher_name',
    'teacher_email',
    'student_name',
    'student_email',
    'enrollment_status',
    'grade',
    'attendance_pct',
    'scholarship_title',
  ];

  const rows = [
    [
      'course_is201_dsa_student_bsis_01',
      'enrollment_record',
      'BSIS - BS in Information Systems',
      'IS201',
      'Data Structures and Algorithms',
      'Building 2 - Room 4',
      'Mon, Wed · 8:00 AM - 9:30 AM',
      'Prof. Marco Villanueva',
      'marco.villanueva@cmdi.edu.ph',
      'Jaiven Burgos',
      'jaivenburgos@cmdi.edu.ph',
      'enrolled',
      'A',
      95,
      '',
    ],
    [
      'course_acc102_finacc_student_bsa_02',
      'enrollment_record',
      'BSA - BS in Accountancy',
      'ACC102',
      'Intermediate Financial Accounting I',
      'Building 1 - Room 2',
      'Mon, Wed, Fri · 1:00 PM - 2:00 PM',
      'Prof. Clarissa Mendoza, CPA',
      'clarissa.mendoza@cmdi.edu.ph',
      'Camille Bautista',
      'camille.bautista@cmdi.edu.ph',
      'enrolled',
      'B+',
      92,
      'CARD-MRI Academic Excellence Grant',
    ],
  ];

  downloadCsv('CMDI_Campus_Portal_Import_Template.csv', headers, rows);
}
