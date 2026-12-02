import {
  ACCOUNT_TYPE_META,
  type AccountType,
  ADMIN_ACCOUNT_CONFIG,
  type Announcement,
  type AnnouncementTarget,
  type AttendanceRecord,
  type AttendanceStatus,
  BOOTSTRAPPED_ADMIN_EMAIL,
  computeAttendancePct,
  type Course,
  type CourseStatus,
  emailToInviteId,
  type Enrollment,
  type EnrollmentStatus,
  isValidInstitutionEmail,
  REQUIRED_EMAIL_DOMAIN,
  type RoleInvite,
  type Scholarship,
  type ScholarshipApplication,
  type ScholarshipApplicationStatus,
  type ScholarshipRequirementSubmission,
  type ScholarshipStatus,
  type StaffTask,
  type TaskCategory,
  type TaskPriority,
  type TaskStatus,
  type TeacherRating,
  type TeacherRatingHighlight,
  type UserPrivateInfo,
  type UserProfile,
  type UserStatus,
  VALIDATION_LIMITS,
} from '../types/portal';

const DEMO_STORE_KEY = 'cmdi_portal_workspace_v1';
const LEGACY_DEMO_STORE_KEY = 'cmdi_demo_workspace_v3';

interface DemoCredentialRecord {
  uid: string;
  email: string;
  passcode: string;
}

export interface DemoStoreState {
  credentials: DemoCredentialRecord[];
  users: UserProfile[];
  privateDetails?: Record<string, { personalGmail?: string; contactNumber?: string }>;
  invites: RoleInvite[];
  courses: Course[];
  enrollments: Enrollment[];
  attendanceRecords: AttendanceRecord[];
  tasks: StaffTask[];
  announcements: Announcement[];
  scholarships: Scholarship[];
  scholarshipApplications: ScholarshipApplication[];
  teacherRatings: TeacherRating[];
}

function createInitialDemoState(): DemoStoreState {
  const adminUid = 'admin_cmdi_root';

  return {
    credentials: [
      {
        uid: adminUid,
        email: ADMIN_ACCOUNT_CONFIG.email,
        passcode: ADMIN_ACCOUNT_CONFIG.defaultPasscode,
      },
    ],
    users: [
      {
        uid: adminUid,
        displayName: ADMIN_ACCOUNT_CONFIG.displayName,
        accountType: 'admin',
        department: ADMIN_ACCOUNT_CONFIG.department,
        status: 'active',
      },
    ],
    privateDetails: {},
    invites: [],
    courses: [],
    enrollments: [],
    attendanceRecords: [],
    tasks: [],
    announcements: [],
    scholarships: [],
    scholarshipApplications: [],
    teacherRatings: [],
  };
}

let cachedState: DemoStoreState | null = null;
const listeners = new Set<() => void>();

function loadState(): DemoStoreState {
  if (cachedState) return cachedState;
  try {
    localStorage.removeItem(LEGACY_DEMO_STORE_KEY);
    const raw = localStorage.getItem(DEMO_STORE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as DemoStoreState;
      if (parsed && Array.isArray(parsed.users) && Array.isArray(parsed.credentials)) {
        if (!Array.isArray(parsed.attendanceRecords)) {
          parsed.attendanceRecords = [];
        }
        if (!parsed.privateDetails) {
          parsed.privateDetails = {};
        }
        if (!Array.isArray(parsed.scholarships)) {
          parsed.scholarships = [];
        }
        if (!Array.isArray(parsed.scholarshipApplications)) {
          parsed.scholarshipApplications = [];
        }
        if (!Array.isArray(parsed.teacherRatings)) {
          parsed.teacherRatings = [];
        }
        const hasAdmin = parsed.credentials.some(
          (c) => c.email.toLowerCase() === ADMIN_ACCOUNT_CONFIG.email.toLowerCase()
        );
        if (!hasAdmin) {
          const seed = createInitialDemoState();
          parsed.credentials = [...seed.credentials, ...parsed.credentials];
          if (!parsed.users.some((u) => u.uid === 'admin_cmdi_root')) {
            parsed.users = [...seed.users, ...parsed.users];
          }
        }
        cachedState = parsed;
        return cachedState;
      }
    }
  } catch {
    // Fallback to initial seeded state
  }
  cachedState = createInitialDemoState();
  saveState(cachedState);
  return cachedState;
}

function saveState(next: DemoStoreState) {
  cachedState = next;
  try {
    localStorage.setItem(DEMO_STORE_KEY, JSON.stringify(next));
  } catch {
    // Ignore quota errors
  }
  listeners.forEach((fn) => fn());
}

export function getDemoStoreSnapshot(): DemoStoreState {
  return loadState();
}

export function subscribeDemoStore(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getAdminSession(): {
  profile: UserProfile;
  privateInfo: UserPrivateInfo;
} {
  const state = loadState();
  const targetEmail = ADMIN_ACCOUNT_CONFIG.email.toLowerCase();
  const cred = state.credentials.find((c) => c.email.toLowerCase() === targetEmail);
  const profile =
    (cred ? state.users.find((u) => u.uid === cred.uid) : undefined) ||
    state.users.find((u) => u.accountType === 'admin');

  if (profile) {
    const extraPrivate = state.privateDetails?.[profile.uid];
    return {
      profile,
      privateInfo: {
        uid: profile.uid,
        email: cred?.email || targetEmail,
        ...(extraPrivate?.personalGmail ? { personalGmail: extraPrivate.personalGmail } : {}),
        ...(extraPrivate?.contactNumber ? { contactNumber: extraPrivate.contactNumber } : {}),
      },
    };
  }

  const fallbackUid = 'admin_cmdi_root';
  const fallbackProfile: UserProfile = {
    uid: fallbackUid,
    displayName: ADMIN_ACCOUNT_CONFIG.displayName,
    accountType: 'admin',
    department: ADMIN_ACCOUNT_CONFIG.department,
    status: 'active',
  };
  saveState({
    ...state,
    credentials: [
      ...state.credentials,
      {
        uid: fallbackUid,
        email: targetEmail,
        passcode: ADMIN_ACCOUNT_CONFIG.defaultPasscode,
      },
    ],
    users: [...state.users, fallbackProfile],
  });
  return {
    profile: fallbackProfile,
    privateInfo: { uid: fallbackUid, email: targetEmail },
  };
}

export function getDemoSessionByUid(
  uid: string
): { profile: UserProfile; privateInfo: UserPrivateInfo } | null {
  const state = loadState();
  const profile = state.users.find((u) => u.uid === uid);
  if (!profile) return null;
  const cred = state.credentials.find((c) => c.uid === uid);
  const extraPrivate = state.privateDetails?.[uid];
  return {
    profile,
    privateInfo: {
      uid,
      email: cred?.email || `${profile.uid}@cmdi.edu.ph`,
      ...(extraPrivate?.personalGmail ? { personalGmail: extraPrivate.personalGmail } : {}),
      ...(extraPrivate?.contactNumber ? { contactNumber: extraPrivate.contactNumber } : {}),
    },
  };
}

export function authenticateDemoCredentials(
  email: string,
  password: string
): {
  matchedAccount: boolean;
  validPassword: boolean;
  session?: { profile: UserProfile; privateInfo: UserPrivateInfo };
} {
  const state = loadState();
  const cleanEmail = email.trim().toLowerCase();
  const cred = state.credentials.find((c) => c.email.toLowerCase() === cleanEmail);
  if (!cred) {
    return { matchedAccount: false, validPassword: false };
  }
  if (cred.passcode !== password) {
    return { matchedAccount: true, validPassword: false };
  }
  const profile = state.users.find((u) => u.uid === cred.uid);
  if (!profile) {
    return { matchedAccount: false, validPassword: false };
  }
  const extraPrivate = state.privateDetails?.[profile.uid];
  return {
    matchedAccount: true,
    validPassword: true,
    session: {
      profile,
      privateInfo: {
        uid: profile.uid,
        email: cred.email,
        ...(extraPrivate?.personalGmail ? { personalGmail: extraPrivate.personalGmail } : {}),
        ...(extraPrivate?.contactNumber ? { contactNumber: extraPrivate.contactNumber } : {}),
      },
    },
  };
}

export const demoStoreActions = {
  createStaffOrTeacher(payload: {
    displayName: string;
    email: string;
    password: string;
    accountType: 'staff' | 'teacher';
    department: string;
    createdBy: string;
  }): { ok: boolean; error?: string } {
    const state = loadState();
    const cleanEmail = payload.email.trim().toLowerCase();
    if (state.credentials.some((c) => c.email.toLowerCase() === cleanEmail)) {
      return { ok: false, error: `An account for ${cleanEmail} already exists.` };
    }
    const uid = `demo_${payload.accountType}_${Date.now()}`;
    const inviteId = emailToInviteId(cleanEmail);
    const nextUser: UserProfile = {
      uid,
      displayName: payload.displayName,
      accountType: payload.accountType,
      department:
        payload.department || ACCOUNT_TYPE_META[payload.accountType].defaultDepartment,
      status: 'active',
    };
    const nextInvite: RoleInvite = {
      id: inviteId,
      email: cleanEmail,
      displayName: payload.displayName,
      accountType: payload.accountType,
      department: nextUser.department,
      status: 'claimed',
      createdBy: payload.createdBy,
    };
    saveState({
      ...state,
      credentials: [
        ...state.credentials,
        { uid, email: cleanEmail, passcode: payload.password },
      ],
      users: [...state.users, nextUser],
      invites: [...state.invites.filter((i) => i.id !== inviteId), nextInvite],
    });
    return { ok: true };
  },

  signUpStudent(payload: {
    displayName: string;
    email: string;
    password: string;
  }): {
    ok: boolean;
    error?: string;
    session?: { profile: UserProfile; privateInfo: UserPrivateInfo };
  } {
    const state = loadState();
    const cleanEmail = payload.email
      .trim()
      .toLowerCase()
      .slice(0, VALIDATION_LIMITS.EMAIL_MAX);
    if (!isValidInstitutionEmail(cleanEmail)) {
      return {
        ok: false,
        error: `All accounts must use a valid ${REQUIRED_EMAIL_DOMAIN} email address.`,
      };
    }
    if (cleanEmail === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()) {
      return {
        ok: false,
        error: 'This email is reserved for the Administrator account.',
      };
    }
    if (state.credentials.some((c) => c.email.toLowerCase() === cleanEmail)) {
      return {
        ok: false,
        error: `An account with this ${REQUIRED_EMAIL_DOMAIN} email already exists. Switch to Log In to sign in.`,
      };
    }

    const cleanName = payload.displayName
      .trim()
      .slice(0, VALIDATION_LIMITS.DISPLAY_NAME_MAX);
    if (cleanName.length < VALIDATION_LIMITS.DISPLAY_NAME_MIN) {
      return {
        ok: false,
        error: `Full name must be at least ${VALIDATION_LIMITS.DISPLAY_NAME_MIN} characters.`,
      };
    }
    if (!payload.password || payload.password.length < 6) {
      return {
        ok: false,
        error: 'Password must be at least 6 characters long.',
      };
    }

    const uid = `demo_student_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const profile: UserProfile = {
      uid,
      displayName: cleanName,
      accountType: 'student',
      department: ACCOUNT_TYPE_META.student.defaultDepartment,
      status: 'active',
    };
    const privateInfo: UserPrivateInfo = {
      uid,
      email: cleanEmail,
    };

    saveState({
      ...state,
      credentials: [
        ...state.credentials,
        { uid, email: cleanEmail, passcode: payload.password },
      ],
      users: [...state.users, profile],
    });

    return {
      ok: true,
      session: { profile, privateInfo },
    };
  },

  deleteInvite(inviteId: string) {
    const state = loadState();
    saveState({
      ...state,
      invites: state.invites.filter((i) => i.id !== inviteId),
    });
  },

  updateUserRole(uid: string, accountType: AccountType) {
    const state = loadState();
    saveState({
      ...state,
      users: state.users.map((u) => (u.uid === uid ? { ...u, accountType } : u)),
    });
  },

  updateUserStatus(uid: string, status: UserStatus) {
    const state = loadState();
    saveState({
      ...state,
      users: state.users.map((u) => (u.uid === uid ? { ...u, status } : u)),
    });
  },

  updateOwnProfile(
    uid: string,
    payload: {
      displayName: string;
      department?: string;
      teacherInfo?: string;
      studentInfo?: string;
      photoDataUrl?: string;
      personalGmail?: string;
      contactNumber?: string;
    }
  ) {
    const state = loadState();
    const nextPrivateDetails = { ...(state.privateDetails || {}) };
    if (
      payload.personalGmail !== undefined ||
      payload.contactNumber !== undefined
    ) {
      nextPrivateDetails[uid] = {
        ...nextPrivateDetails[uid],
        ...(payload.personalGmail !== undefined
          ? { personalGmail: payload.personalGmail }
          : {}),
        ...(payload.contactNumber !== undefined
          ? { contactNumber: payload.contactNumber }
          : {}),
      };
    }

    const updatedPrivate = nextPrivateDetails[uid];

    saveState({
      ...state,
      privateDetails: nextPrivateDetails,
      users: state.users.map((u) =>
        u.uid === uid
          ? {
              ...u,
              displayName: payload.displayName,
              ...(payload.department !== undefined
                ? { department: payload.department }
                : {}),
              ...(payload.teacherInfo !== undefined
                ? { teacherInfo: payload.teacherInfo }
                : {}),
              ...(payload.studentInfo !== undefined
                ? { studentInfo: payload.studentInfo }
                : {}),
              ...(payload.photoDataUrl !== undefined
                ? { photoDataUrl: payload.photoDataUrl }
                : {}),
            }
          : u
      ),
      courses: state.courses.map((c) =>
        c.teacherId === uid
          ? {
              ...c,
              teacherName: payload.displayName,
              ...(payload.teacherInfo !== undefined
                ? { teacherInfo: payload.teacherInfo }
                : {}),
              ...(payload.photoDataUrl !== undefined
                ? { teacherPhoto: payload.photoDataUrl }
                : {}),
              ...(updatedPrivate?.personalGmail !== undefined
                ? { teacherGmail: updatedPrivate.personalGmail }
                : {}),
              ...(updatedPrivate?.contactNumber !== undefined
                ? { teacherContact: updatedPrivate.contactNumber }
                : {}),
            }
          : c
      ),
      enrollments: state.enrollments.map((e) =>
        e.studentId === uid
          ? {
              ...e,
              studentName: payload.displayName,
              ...(payload.department !== undefined
                ? { studentDepartment: payload.department }
                : {}),
              ...(payload.studentInfo !== undefined
                ? { studentInfo: payload.studentInfo }
                : {}),
              ...(payload.photoDataUrl !== undefined
                ? { studentPhoto: payload.photoDataUrl }
                : {}),
              ...(updatedPrivate?.personalGmail !== undefined
                ? { studentGmail: updatedPrivate.personalGmail }
                : {}),
              ...(updatedPrivate?.contactNumber !== undefined
                ? { studentContact: updatedPrivate.contactNumber }
                : {}),
            }
          : e
      ),
      attendanceRecords: state.attendanceRecords.map((r) =>
        r.studentId === uid ? { ...r, studentName: payload.displayName } : r
      ),
    });
  },

  createAnnouncement(payload: {
    id: string;
    title: string;
    body: string;
    targetRole: AnnouncementTarget;
    authorId: string;
    authorName: string;
    authorRole: AccountType;
  }) {
    const state = loadState();
    const nextNotice: Announcement = { ...payload };
    saveState({
      ...state,
      announcements: [nextNotice, ...state.announcements],
    });
  },

  deleteAnnouncement(id: string) {
    const state = loadState();
    saveState({
      ...state,
      announcements: state.announcements.filter((a) => a.id !== id),
    });
  },

  createTask(payload: {
    id: string;
    title: string;
    category: TaskCategory;
    priority: TaskPriority;
    assigneeId: string;
    assigneeName: string;
    createdBy: string;
    dueDate: string;
  }) {
    const state = loadState();
    const nextTask: StaffTask = {
      ...payload,
      status: 'open',
    };
    saveState({
      ...state,
      tasks: [nextTask, ...state.tasks],
    });
  },

  updateTaskStatus(taskId: string, status: TaskStatus) {
    const state = loadState();
    saveState({
      ...state,
      tasks: state.tasks.map((t) => (t.id === taskId ? { ...t, status } : t)),
    });
  },

  deleteTask(taskId: string) {
    const state = loadState();
    saveState({
      ...state,
      tasks: state.tasks.filter((t) => t.id !== taskId),
    });
  },

  createCourse(payload: {
    id: string;
    code: string;
    title: string;
    department: string;
    room?: string;
    schedule: string;
    teacherId: string;
    teacherName: string;
    capacity: number;
  }) {
    const state = loadState();
    const nextCourse: Course = {
      ...payload,
      status: 'active',
    };
    saveState({
      ...state,
      courses: [nextCourse, ...state.courses],
    });
  },

  updateCourse(
    courseId: string,
    updates: {
      code: string;
      title: string;
      department: string;
      room?: string;
      schedule: string;
      teacherId?: string;
      teacherName?: string;
      capacity: number;
    }
  ) {
    const state = loadState();
    saveState({
      ...state,
      courses: state.courses.map((c) =>
        c.id === courseId ? { ...c, ...updates } : c
      ),
      enrollments: state.enrollments.map((e) =>
        e.courseId === courseId
          ? {
              ...e,
              courseCode: updates.code,
              courseTitle: updates.title,
              ...(updates.teacherId ? { teacherId: updates.teacherId } : {}),
            }
          : e
      ),
      attendanceRecords: state.attendanceRecords.map((r) =>
        r.courseId === courseId
          ? {
              ...r,
              courseCode: updates.code,
              courseTitle: updates.title,
              ...(updates.teacherId ? { teacherId: updates.teacherId } : {}),
            }
          : r
      ),
    });
  },

  toggleCourseStatus(courseId: string) {
    const state = loadState();
    saveState({
      ...state,
      courses: state.courses.map((c) =>
        c.id === courseId
          ? { ...c, status: (c.status === 'active' ? 'archived' : 'active') as CourseStatus }
          : c
      ),
    });
  },

  deleteCourse(courseId: string) {
    const state = loadState();
    saveState({
      ...state,
      courses: state.courses.filter((c) => c.id !== courseId),
      enrollments: state.enrollments.filter((e) => e.courseId !== courseId),
    });
  },

  setCourseAssignments(course: Course, selectedStudents: UserProfile[]) {
    const state = loadState();
    const selectedIds = new Set(selectedStudents.map((s) => s.uid));

    // Keep enrollments for other courses, plus updated enrollments for selected students in this course
    const otherEnrollments = state.enrollments.filter(
      (e) => e.courseId !== course.id
    );
    const existingForCourse = new Map<string, Enrollment>(
      state.enrollments
        .filter((e) => e.courseId === course.id)
        .map((e) => [e.studentId, e])
    );

    const updatedForCourse: Enrollment[] = [];
    for (const student of selectedStudents) {
      if (!selectedIds.has(student.uid)) continue;
      const existing = existingForCourse.get(student.uid);
      const sPriv = state.privateDetails?.[student.uid];
      const studentMeta = {
        studentDepartment: student.department,
        ...(student.studentInfo !== undefined
          ? { studentInfo: student.studentInfo }
          : {}),
        ...(student.photoDataUrl !== undefined
          ? { studentPhoto: student.photoDataUrl }
          : {}),
        ...(sPriv?.personalGmail !== undefined
          ? { studentGmail: sPriv.personalGmail }
          : {}),
        ...(sPriv?.contactNumber !== undefined
          ? { studentContact: sPriv.contactNumber }
          : {}),
      };
      if (existing) {
        updatedForCourse.push({
          ...existing,
          courseCode: course.code,
          courseTitle: course.title,
          teacherId: course.teacherId,
          studentName: student.displayName,
          ...studentMeta,
          status:
            existing.status === 'dropped' || existing.status === 'pending'
              ? 'enrolled'
              : existing.status,
        });
      } else {
        updatedForCourse.push({
          id: `${course.id}_${student.uid}`,
          courseId: course.id,
          courseCode: course.code,
          courseTitle: course.title,
          studentId: student.uid,
          studentName: student.displayName,
          ...studentMeta,
          teacherId: course.teacherId,
          grade: 'In Progress',
          attendancePct: 100,
          status: 'enrolled',
        });
      }
    }

    saveState({
      ...state,
      enrollments: [...updatedForCourse, ...otherEnrollments],
    });
  },

  updateEnrollment(
    enrollmentId: string,
    updates: { grade?: string; attendancePct?: number; status?: EnrollmentStatus }
  ) {
    const state = loadState();
    saveState({
      ...state,
      enrollments: state.enrollments.map((e) =>
        e.id === enrollmentId ? { ...e, ...updates } : e
      ),
    });
  },

  recordSubjectAttendance(payload: {
    course: Course;
    enrollment: Enrollment;
    date: string;
    status: AttendanceStatus;
  }) {
    const state = loadState();
    const recordId = `${payload.course.id}_${payload.date}_${payload.enrollment.studentId}`;
    const existingIdx = state.attendanceRecords.findIndex((r) => r.id === recordId);
    const nextRecord: AttendanceRecord = {
      id: recordId,
      courseId: payload.course.id,
      courseCode: payload.course.code,
      courseTitle: payload.course.title,
      studentId: payload.enrollment.studentId,
      studentName: payload.enrollment.studentName,
      teacherId: payload.course.teacherId,
      date: payload.date,
      status: payload.status,
    };

    const nextRecords =
      existingIdx >= 0
        ? state.attendanceRecords.map((r, i) => (i === existingIdx ? nextRecord : r))
        : [nextRecord, ...state.attendanceRecords];

    const studentCourseRecords = nextRecords.filter(
      (r) =>
        r.courseId === payload.course.id &&
        r.studentId === payload.enrollment.studentId
    );
    const nextPct = computeAttendancePct(studentCourseRecords);

    saveState({
      ...state,
      attendanceRecords: nextRecords,
      enrollments: state.enrollments.map((e) =>
        e.id === payload.enrollment.id ? { ...e, attendancePct: nextPct } : e
      ),
    });
  },

  requestEnrollment(course: Course, student: UserProfile) {
    const state = loadState();
    const enrollmentId = `${course.id}_${student.uid}`;
    const sPriv = state.privateDetails?.[student.uid];
    const studentMeta = {
      studentDepartment: student.department,
      ...(student.studentInfo !== undefined
        ? { studentInfo: student.studentInfo }
        : {}),
      ...(student.photoDataUrl !== undefined
        ? { studentPhoto: student.photoDataUrl }
        : {}),
      ...(sPriv?.personalGmail !== undefined
        ? { studentGmail: sPriv.personalGmail }
        : {}),
      ...(sPriv?.contactNumber !== undefined
        ? { studentContact: sPriv.contactNumber }
        : {}),
    };
    const existing = state.enrollments.find((e) => e.id === enrollmentId);
    if (existing) {
      if (existing.status === 'dropped') {
        saveState({
          ...state,
          enrollments: state.enrollments.map((e) =>
            e.id === enrollmentId ? { ...e, ...studentMeta, status: 'pending' } : e
          ),
        });
      }
      return;
    }
    const nextEnrollment: Enrollment = {
      id: enrollmentId,
      courseId: course.id,
      courseCode: course.code,
      courseTitle: course.title,
      studentId: student.uid,
      studentName: student.displayName,
      ...studentMeta,
      teacherId: course.teacherId,
      grade: 'In Progress',
      attendancePct: 100,
      status: 'pending',
    };
    saveState({
      ...state,
      enrollments: [nextEnrollment, ...state.enrollments],
    });
  },

  acceptEnrollment(enrollmentId: string) {
    const state = loadState();
    saveState({
      ...state,
      enrollments: state.enrollments.map((e) =>
        e.id === enrollmentId ? { ...e, status: 'enrolled' } : e
      ),
    });
  },

  cancelEnrollmentRequest(enrollmentId: string) {
    const state = loadState();
    saveState({
      ...state,
      enrollments: state.enrollments.filter((e) => e.id !== enrollmentId),
    });
  },

  dropCourse(enrollmentId: string) {
    const state = loadState();
    saveState({
      ...state,
      enrollments: state.enrollments.map((e) =>
        e.id === enrollmentId ? { ...e, status: 'dropped' } : e
      ),
    });
  },

  createScholarship(payload: {
    id: string;
    title: string;
    description: string;
    program: string;
    benefit: string;
    deadline: string;
    requirements: string[];
    status: ScholarshipStatus;
    createdBy: string;
    createdByName: string;
  }) {
    const state = loadState();
    const nextScholarship: Scholarship = { ...payload };
    saveState({
      ...state,
      scholarships: [nextScholarship, ...state.scholarships],
    });
  },

  updateScholarship(
    scholarshipId: string,
    updates: {
      title: string;
      description: string;
      program: string;
      benefit: string;
      deadline: string;
      requirements: string[];
      status: ScholarshipStatus;
    }
  ) {
    const state = loadState();
    saveState({
      ...state,
      scholarships: state.scholarships.map((s) =>
        s.id === scholarshipId ? { ...s, ...updates } : s
      ),
      scholarshipApplications: state.scholarshipApplications.map((a) =>
        a.scholarshipId === scholarshipId
          ? { ...a, scholarshipTitle: updates.title }
          : a
      ),
    });
  },

  deleteScholarship(scholarshipId: string) {
    const state = loadState();
    saveState({
      ...state,
      scholarships: state.scholarships.filter((s) => s.id !== scholarshipId),
      scholarshipApplications: state.scholarshipApplications.filter(
        (a) => a.scholarshipId !== scholarshipId
      ),
    });
  },

  submitScholarshipApplication(payload: {
    scholarship: Scholarship;
    student: UserProfile;
    studentGmail?: string;
    studentContact?: string;
    submittedRequirements: ScholarshipRequirementSubmission[];
    notes?: string;
  }) {
    const state = loadState();
    const applicationId = `${payload.scholarship.id}_${payload.student.uid}`;
    const existing = state.scholarshipApplications.find((a) => a.id === applicationId);
    const nextApp: ScholarshipApplication = {
      id: applicationId,
      scholarshipId: payload.scholarship.id,
      scholarshipTitle: payload.scholarship.title,
      staffId: payload.scholarship.createdBy,
      studentId: payload.student.uid,
      studentName: payload.student.displayName,
      studentDepartment: payload.student.department,
      ...(payload.studentGmail ? { studentGmail: payload.studentGmail } : {}),
      ...(payload.studentContact ? { studentContact: payload.studentContact } : {}),
      submittedRequirements: payload.submittedRequirements,
      ...(payload.notes ? { notes: payload.notes } : {}),
      ...(existing?.reviewNote ? { reviewNote: existing.reviewNote } : {}),
      ...(existing?.reviewedBy ? { reviewedBy: existing.reviewedBy } : {}),
      status: 'submitted',
    };
    saveState({
      ...state,
      scholarshipApplications: existing
        ? state.scholarshipApplications.map((a) =>
            a.id === applicationId ? nextApp : a
          )
        : [nextApp, ...state.scholarshipApplications],
    });
  },

  reviewScholarshipApplication(
    applicationId: string,
    updates: {
      status: ScholarshipApplicationStatus;
      reviewNote?: string;
      reviewedBy: string;
    }
  ) {
    const state = loadState();
    saveState({
      ...state,
      scholarshipApplications: state.scholarshipApplications.map((a) =>
        a.id === applicationId
          ? {
              ...a,
              status: updates.status,
              reviewedBy: updates.reviewedBy,
              ...(updates.reviewNote !== undefined
                ? { reviewNote: updates.reviewNote }
                : {}),
            }
          : a
      ),
    });
  },

  deleteScholarshipApplication(applicationId: string) {
    const state = loadState();
    saveState({
      ...state,
      scholarshipApplications: state.scholarshipApplications.filter(
        (a) => a.id !== applicationId
      ),
    });
  },

  submitTeacherRating(payload: {
    course: Course;
    student: UserProfile;
    effortRating: number;
    clarityRating: number;
    supportRating: number;
    fairnessRating: number;
    engagementRating: number;
    wouldRecommend: boolean;
    isAnonymous: boolean;
    highlight?: TeacherRatingHighlight | '';
    comment?: string;
  }) {
    if (payload.student.accountType !== 'student') return;
    const state = loadState();
    const ratingId = `${payload.course.id}_${payload.student.uid}`;
    const isEnrolled = state.enrollments.some(
      (e) =>
        e.courseId === payload.course.id &&
        e.studentId === payload.student.uid &&
        (e.status === 'enrolled' || e.status === 'completed')
    );
    if (!isEnrolled) return;

    const nextRating: TeacherRating = {
      id: ratingId,
      teacherId: payload.course.teacherId,
      teacherName: payload.course.teacherName,
      courseId: payload.course.id,
      courseCode: payload.course.code,
      courseTitle: payload.course.title,
      studentId: payload.student.uid,
      studentName: payload.isAnonymous ? 'CMDI Student' : payload.student.displayName,
      effortRating: payload.effortRating,
      clarityRating: payload.clarityRating,
      supportRating: payload.supportRating,
      fairnessRating: payload.fairnessRating,
      engagementRating: payload.engagementRating,
      wouldRecommend: payload.wouldRecommend,
      isAnonymous: payload.isAnonymous,
      highlight: payload.highlight ?? '',
      comment: payload.comment ?? '',
      status: 'published',
    };

    const exists = state.teacherRatings.some((r) => r.id === ratingId);
    saveState({
      ...state,
      teacherRatings: exists
        ? state.teacherRatings.map((r) => (r.id === ratingId ? nextRating : r))
        : [nextRating, ...state.teacherRatings],
    });
  },

  deleteTeacherRating(ratingId: string, studentUid: string) {
    const state = loadState();
    saveState({
      ...state,
      teacherRatings: state.teacherRatings.filter(
        (r) => !(r.id === ratingId && r.studentId === studentUid)
      ),
    });
  },

  importAdminCsvData(payload: {
    users?: UserProfile[];
    privateInfos?: {
      uid: string;
      email: string;
      personalGmail?: string;
      contactNumber?: string;
    }[];
    courses: Course[];
    enrollments: Enrollment[];
    invites: RoleInvite[];
    scholarships: Scholarship[];
  }) {
    const state = loadState();

    const userMap = new Map(state.users.map((u) => [u.uid, u]));
    let createdUsers = 0;
    let updatedUsers = 0;
    for (const u of payload.users || []) {
      const existing = userMap.get(u.uid);
      if (existing) {
        updatedUsers++;
        userMap.set(u.uid, { ...existing, ...u });
      } else {
        createdUsers++;
        userMap.set(u.uid, u);
      }
    }

    const nextPrivateDetails = { ...(state.privateDetails || {}) };
    for (const priv of payload.privateInfos || []) {
      if (priv.personalGmail || priv.contactNumber) {
        nextPrivateDetails[priv.uid] = {
          ...(nextPrivateDetails[priv.uid] || {}),
          ...(priv.personalGmail ? { personalGmail: priv.personalGmail } : {}),
          ...(priv.contactNumber ? { contactNumber: priv.contactNumber } : {}),
        };
      }
    }

    const courseMap = new Map(state.courses.map((c) => [c.id, c]));
    let createdCourses = 0;
    let updatedCourses = 0;
    for (const c of payload.courses) {
      if (courseMap.has(c.id)) {
        updatedCourses++;
        courseMap.set(c.id, { ...courseMap.get(c.id)!, ...c });
      } else {
        createdCourses++;
        courseMap.set(c.id, c);
      }
    }

    const enrollmentMap = new Map(state.enrollments.map((e) => [e.id, e]));
    let createdEnrollments = 0;
    let updatedEnrollments = 0;
    for (const e of payload.enrollments) {
      if (enrollmentMap.has(e.id)) {
        updatedEnrollments++;
        enrollmentMap.set(e.id, { ...enrollmentMap.get(e.id)!, ...e });
      } else {
        createdEnrollments++;
        enrollmentMap.set(e.id, e);
      }
    }

    const inviteMap = new Map(state.invites.map((i) => [i.id, i]));
    let createdInvites = 0;
    let updatedInvites = 0;
    for (const inv of payload.invites) {
      const existing = inviteMap.get(inv.id);
      if (existing) {
        updatedInvites++;
        inviteMap.set(inv.id, {
          ...existing,
          ...inv,
          status: existing.status === 'claimed' ? 'claimed' : inv.status,
        });
      } else {
        createdInvites++;
        inviteMap.set(inv.id, inv);
      }
    }

    const scholarshipMap = new Map(state.scholarships.map((s) => [s.id, s]));
    let createdScholarships = 0;
    for (const sch of payload.scholarships) {
      if (!scholarshipMap.has(sch.id)) {
        createdScholarships++;
        scholarshipMap.set(sch.id, sch);
      }
    }

    saveState({
      ...state,
      users: Array.from(userMap.values()),
      privateDetails: nextPrivateDetails,
      courses: Array.from(courseMap.values()),
      enrollments: Array.from(enrollmentMap.values()),
      invites: Array.from(inviteMap.values()),
      scholarships: Array.from(scholarshipMap.values()),
    });

    return {
      createdUsers,
      updatedUsers,
      createdCourses,
      updatedCourses,
      createdEnrollments,
      updatedEnrollments,
      createdInvites,
      updatedInvites,
      createdScholarships,
    };
  },
};

