import React, { useEffect, useMemo, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  BookOpen,
  CalendarDays,
  CheckCheck,
  ClipboardCheck,
  Download,
  GraduationCap,
  Megaphone,
  Pencil,
  Plus,
  Search,
  Star,
  ThumbsUp,
  User as UserIcon,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  demoStoreActions,
  getDemoStoreSnapshot,
  subscribeDemoStore,
} from '../../lib/demoStore';
import {
  db,
  generateValidId,
  handleFirestoreError,
  OperationType,
  sanitizeBoundedText,
} from '../../lib/firebase';
import { downloadCsv } from '../../lib/exportUtils';
import { getInitials } from '../../lib/imageUtils';
import {
  type Announcement,
  type AttendanceRecord,
  type AttendanceStatus,
  computeAttendancePct,
  computeSingleRatingOverall,
  type Course,
  type Enrollment,
  type EnrollmentStatus,
  summarizeTeacherRatings,
  TEACHER_RATING_CRITERIA,
  type TeacherRating,
  type UserProfile,
  VALIDATION_LIMITS,
} from '../../types/portal';
import { DashboardShell, type NavSection } from '../DashboardShell';
import { StarRatingDisplay } from '../TeacherRatingStars';
import { WeeklyScheduleBoard } from '../WeeklyScheduleBoard';

const NAV_SECTIONS: NavSection[] = [
  { id: 'schedule', label: 'Weekly Schedule', icon: CalendarDays },
  { id: 'subjects', label: 'Assigned Subjects', icon: BookOpen },
  { id: 'attendance', label: 'Subject Attendance', icon: ClipboardCheck },
  { id: 'roster', label: 'Student Roster & Grades', icon: GraduationCap },
  { id: 'ratings', label: 'Student Ratings', icon: Star },
  { id: 'notices', label: 'Class Notices', icon: Megaphone },
];

const ATTENDANCE_STATUS_OPTIONS: { value: AttendanceStatus; label: string }[] = [
  { value: 'present', label: 'Present' },
  { value: 'late', label: 'Late' },
  { value: 'absent', label: 'Absent' },
];

function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function TeacherDashboard() {
  const { profile, privateInfo, isDemoSession } = useAuth();
  const [activeSection, setActiveSection] = useState('schedule');
  const [courses, setCourses] = useState<Course[]>([]);
  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);
  const [studentUsers, setStudentUsers] = useState<UserProfile[]>([]);
  const [attendanceRecords, setAttendanceRecords] = useState<AttendanceRecord[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [teacherRatings, setTeacherRatings] = useState<TeacherRating[]>([]);
  const [loading, setLoading] = useState(true);

  const [rosterSearch, setRosterSearch] = useState('');

  // Quick student-assignment modal/drawer per Staff-assigned subject
  const [assigningCourseId, setAssigningCourseId] = useState<string | null>(null);
  const [assignStudentIds, setAssignStudentIds] = useState<string[]>([]);
  const [savingAssignments, setSavingAssignments] = useState(false);

  // Per-Subject Attendance state
  const [selectedCourseId, setSelectedCourseId] = useState<string>('');
  const [attendanceDate, setAttendanceDate] = useState<string>(getTodayIso);
  const [savingAttendanceUid, setSavingAttendanceUid] = useState<string | null>(null);
  const [markingAllAttendance, setMarkingAllAttendance] = useState(false);

  // Create Notice Form
  const [showNoticeForm, setShowNoticeForm] = useState(false);
  const [noticeTitle, setNoticeTitle] = useState('');
  const [noticeBody, setNoticeBody] = useState('');
  const [savingNotice, setSavingNotice] = useState(false);

  // Student Info Modal
  const [demoStudentPrivateById, setDemoStudentPrivateById] = useState<
    Record<string, { personalGmail?: string; contactNumber?: string }>
  >({});
  const [fetchedStudentsById, setFetchedStudentsById] = useState<
    Record<string, UserProfile>
  >({});
  const [openedStudentEnrollment, setOpenedStudentEnrollment] =
    useState<Enrollment | null>(null);
  const [loadingStudentInfo, setLoadingStudentInfo] = useState(false);

  useEffect(() => {
    if (!profile) return;

    if (isDemoSession) {
      const syncFromDemo = () => {
        const snap = getDemoStoreSnapshot();
        setCourses(snap.courses.filter((c) => c.teacherId === profile.uid));
        setEnrollments(snap.enrollments.filter((e) => e.teacherId === profile.uid));
        setStudentUsers(
          snap.users.filter(
            (u) => u.accountType === 'student' && u.status === 'active'
          )
        );
        setDemoStudentPrivateById(snap.privateDetails || {});
        setAttendanceRecords(
          snap.attendanceRecords.filter((r) => r.teacherId === profile.uid)
        );
        setAnnouncements(
          snap.announcements.filter((a) =>
            ['all', 'teacher', 'student'].includes(a.targetRole)
          )
        );
        setTeacherRatings(
          snap.teacherRatings.filter((r) => r.teacherId === profile.uid)
        );
        setLoading(false);
      };
      syncFromDemo();
      return subscribeDemoStore(syncFromDemo);
    }

    const unsubCourses = onSnapshot(
      query(
        collection(db, 'courses'),
        where('status', 'in', ['active', 'archived']),
        where('teacherId', '==', profile.uid)
      ),
      (snap) => {
        setCourses(snap.docs.map((d) => d.data() as Course));
        setLoading(false);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'courses')
    );

    const unsubEnrollments = onSnapshot(
      query(collection(db, 'enrollments'), where('teacherId', '==', profile.uid)),
      (snap) => {
        setEnrollments(snap.docs.map((d) => d.data() as Enrollment));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'enrollments')
    );

    const unsubStudents = onSnapshot(
      query(collection(db, 'users'), where('accountType', '==', 'student')),
      (snap) => {
        setStudentUsers(
          snap.docs
            .map((d) => d.data() as UserProfile)
            .filter((u) => u.status === 'active')
        );
      },
      () => {
        // Non-demo teacher accounts without student directory list access keep empty list safely
      }
    );

    const unsubAttendance = onSnapshot(
      query(collection(db, 'attendanceRecords'), where('teacherId', '==', profile.uid)),
      (snap) => {
        setAttendanceRecords(snap.docs.map((d) => d.data() as AttendanceRecord));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'attendanceRecords')
    );

    const unsubNotices = onSnapshot(
      query(
        collection(db, 'announcements'),
        where('targetRole', 'in', ['all', 'teacher', 'student'])
      ),
      (snap) => {
        setAnnouncements(snap.docs.map((d) => d.data() as Announcement));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'announcements')
    );

    const unsubRatings = onSnapshot(
      query(collection(db, 'teacherRatings'), where('teacherId', '==', profile.uid)),
      (snap) => {
        setTeacherRatings(snap.docs.map((d) => d.data() as TeacherRating));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'teacherRatings')
    );

    return () => {
      unsubCourses();
      unsubEnrollments();
      unsubStudents();
      unsubAttendance();
      unsubNotices();
      unsubRatings();
    };
  }, [profile, isDemoSession]);

  // Default selected subject for Attendance tab
  useEffect(() => {
    const active = courses.filter((c) => c.status === 'active');
    if (active.length === 0) {
      setSelectedCourseId('');
      return;
    }
    if (!active.some((c) => c.id === selectedCourseId)) {
      setSelectedCourseId(active[0].id);
    }
  }, [courses, selectedCourseId]);

  const pendingRequests = useMemo(
    () => enrollments.filter((e) => e.status === 'pending'),
    [enrollments]
  );

  const ratingSummary = useMemo(
    () => summarizeTeacherRatings(teacherRatings),
    [teacherRatings]
  );

  const filteredRoster = useMemo(() => {
    const q = rosterSearch.trim().toLowerCase();
    return enrollments.filter((e) => {
      if (e.status === 'pending') return false;
      if (!q) return true;
      return (
        e.studentName.toLowerCase().includes(q) ||
        e.courseCode.toLowerCase().includes(q) ||
        e.courseTitle.toLowerCase().includes(q)
      );
    });
  }, [enrollments, rosterSearch]);

  const selectedCourse = useMemo(
    () => courses.find((c) => c.id === selectedCourseId) || null,
    [courses, selectedCourseId]
  );

  const selectedSubjectEnrollments = useMemo(
    () =>
      enrollments.filter(
        (e) => e.courseId === selectedCourseId && e.status === 'enrolled'
      ),
    [enrollments, selectedCourseId]
  );

  const selectedSubjectHistory = useMemo(
    () =>
      attendanceRecords
        .filter((r) => r.courseId === selectedCourseId)
        .sort((a, b) => b.date.localeCompare(a.date)),
    [attendanceRecords, selectedCourseId]
  );

  const assigningCourse = useMemo(
    () => courses.find((c) => c.id === assigningCourseId) || null,
    [courses, assigningCourseId]
  );

  const toggleAssignStudent = (uid: string) => {
    setAssignStudentIds((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]
    );
  };

  const syncSubjectStudentsInFirestore = async (
    course: Course,
    targetStudents: UserProfile[]
  ) => {
    const batch = writeBatch(db);
    const existingForCourse = enrollments.filter((e) => e.courseId === course.id);
    const existingMap = new Map(existingForCourse.map((e) => [e.studentId, e]));
    const selectedSet = new Set(targetStudents.map((s) => s.uid));

    for (const student of targetStudents) {
      const existing = existingMap.get(student.uid);
      const studentMeta = {
        studentName: sanitizeBoundedText(
          student.displayName,
          VALIDATION_LIMITS.DISPLAY_NAME_MAX
        ),
        studentDepartment: sanitizeBoundedText(
          student.department,
          VALIDATION_LIMITS.DEPARTMENT_MAX
        ),
        ...(student.studentInfo !== undefined
          ? { studentInfo: student.studentInfo }
          : {}),
        ...(student.photoDataUrl !== undefined
          ? { studentPhoto: student.photoDataUrl }
          : {}),
      };
      if (existing) {
        batch.update(doc(db, 'enrollments', existing.id), {
          courseCode: course.code,
          courseTitle: course.title,
          ...studentMeta,
          status: existing.status === 'dropped' ? 'enrolled' : existing.status,
          updatedAt: serverTimestamp(),
        });
      } else {
        const enrollmentId = `${course.id}_${student.uid}`.slice(
          0,
          VALIDATION_LIMITS.ID_MAX
        );
        batch.set(doc(db, 'enrollments', enrollmentId), {
          id: enrollmentId,
          courseId: course.id,
          courseCode: course.code,
          courseTitle: course.title,
          studentId: student.uid,
          ...studentMeta,
          teacherId: course.teacherId,
          grade: 'In Progress',
          attendancePct: 100,
          status: 'enrolled',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }

    for (const enr of existingForCourse) {
      if (!selectedSet.has(enr.studentId)) {
        batch.delete(doc(db, 'enrollments', enr.id));
      }
    }

    await batch.commit();
  };

  const openManageStudentsForSubject = (course: Course) => {
    setAssigningCourseId(course.id);
    const assigned = enrollments
      .filter((e) => e.courseId === course.id && e.status !== 'dropped')
      .map((e) => e.studentId);
    setAssignStudentIds(assigned);
  };

  const handleSaveStudentAssignments = async () => {
    if (!assigningCourse) return;
    const chosenStudents = studentUsers.filter((s) =>
      assignStudentIds.includes(s.uid)
    );

    if (isDemoSession) {
      demoStoreActions.setCourseAssignments(assigningCourse, chosenStudents);
      setAssigningCourseId(null);
      return;
    }

    setSavingAssignments(true);
    try {
      await syncSubjectStudentsInFirestore(assigningCourse, chosenStudents);
      setAssigningCourseId(null);
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.WRITE,
        `enrollments/${assigningCourse.id}`
      );
    } finally {
      setSavingAssignments(false);
    }
  };

  const handleRecordAttendance = async (
    enrollment: Enrollment,
    status: AttendanceStatus
  ) => {
    if (!selectedCourse || !attendanceDate) return;

    if (isDemoSession) {
      demoStoreActions.recordSubjectAttendance({
        course: selectedCourse,
        enrollment,
        date: attendanceDate,
        status,
      });
      return;
    }

    const recordId = `${selectedCourse.id}_${attendanceDate}_${enrollment.studentId}`.slice(
      0,
      VALIDATION_LIMITS.ID_MAX
    );
    const existingRecord = attendanceRecords.find((r) => r.id === recordId);

    const updatedCourseRecords = [
      ...attendanceRecords.filter(
        (r) =>
          r.courseId === selectedCourse.id &&
          r.studentId === enrollment.studentId &&
          r.id !== recordId
      ),
      { status },
    ];
    const nextPct = computeAttendancePct(updatedCourseRecords);

    setSavingAttendanceUid(enrollment.studentId);
    try {
      const batch = writeBatch(db);
      if (existingRecord) {
        batch.update(doc(db, 'attendanceRecords', recordId), {
          status,
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.set(doc(db, 'attendanceRecords', recordId), {
          id: recordId,
          courseId: selectedCourse.id,
          courseCode: sanitizeBoundedText(
            selectedCourse.code,
            VALIDATION_LIMITS.COURSE_CODE_MAX
          ),
          courseTitle: sanitizeBoundedText(
            selectedCourse.title,
            VALIDATION_LIMITS.COURSE_TITLE_MAX
          ),
          studentId: enrollment.studentId,
          studentName: sanitizeBoundedText(
            enrollment.studentName,
            VALIDATION_LIMITS.DISPLAY_NAME_MAX
          ),
          teacherId: selectedCourse.teacherId,
          date: sanitizeBoundedText(attendanceDate, VALIDATION_LIMITS.TASK_DUE_MAX),
          status,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      batch.update(doc(db, 'enrollments', enrollment.id), {
        attendancePct: nextPct,
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.WRITE,
        `attendanceRecords/${recordId}`
      );
    } finally {
      setSavingAttendanceUid(null);
    }
  };

  const handleMarkAllPresent = async () => {
    if (
      !selectedCourse ||
      !attendanceDate ||
      selectedSubjectEnrollments.length === 0
    ) {
      return;
    }

    if (isDemoSession) {
      for (const enr of selectedSubjectEnrollments) {
        demoStoreActions.recordSubjectAttendance({
          course: selectedCourse,
          enrollment: enr,
          date: attendanceDate,
          status: 'present',
        });
      }
      return;
    }

    setMarkingAllAttendance(true);
    try {
      const batch = writeBatch(db);
      const cleanCode = sanitizeBoundedText(
        selectedCourse.code,
        VALIDATION_LIMITS.COURSE_CODE_MAX
      );
      const cleanTitle = sanitizeBoundedText(
        selectedCourse.title,
        VALIDATION_LIMITS.COURSE_TITLE_MAX
      );
      const cleanDate = sanitizeBoundedText(
        attendanceDate,
        VALIDATION_LIMITS.TASK_DUE_MAX
      );

      for (const enr of selectedSubjectEnrollments) {
        const recordId = `${selectedCourse.id}_${attendanceDate}_${enr.studentId}`.slice(
          0,
          VALIDATION_LIMITS.ID_MAX
        );
        const existingRecord = attendanceRecords.find((r) => r.id === recordId);
        const updatedCourseRecords = [
          ...attendanceRecords.filter(
            (r) =>
              r.courseId === selectedCourse.id &&
              r.studentId === enr.studentId &&
              r.id !== recordId
          ),
          { status: 'present' as AttendanceStatus },
        ];
        const nextPct = computeAttendancePct(updatedCourseRecords);

        if (existingRecord) {
          batch.update(doc(db, 'attendanceRecords', recordId), {
            status: 'present',
            updatedAt: serverTimestamp(),
          });
        } else {
          batch.set(doc(db, 'attendanceRecords', recordId), {
            id: recordId,
            courseId: selectedCourse.id,
            courseCode: cleanCode,
            courseTitle: cleanTitle,
            studentId: enr.studentId,
            studentName: sanitizeBoundedText(
              enr.studentName,
              VALIDATION_LIMITS.DISPLAY_NAME_MAX
            ),
            teacherId: selectedCourse.teacherId,
            date: cleanDate,
            status: 'present',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        batch.update(doc(db, 'enrollments', enr.id), {
          attendancePct: nextPct,
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.WRITE,
        `attendanceRecords/${selectedCourse.id}_${attendanceDate}`
      );
    } finally {
      setMarkingAllAttendance(false);
    }
  };

  const handleExportAttendanceCsv = () => {
    if (!selectedCourse || selectedSubjectHistory.length === 0) return;
    downloadCsv(
      `${selectedCourse.code}_attendance_${attendanceDate}.csv`,
      ['Date', 'Subject Code', 'Subject Title', 'Student Name', 'Status'],
      selectedSubjectHistory.map((rec) => [
        rec.date,
        rec.courseCode,
        rec.courseTitle,
        rec.studentName,
        rec.status,
      ])
    );
  };

  const handleExportGradebookCsv = () => {
    if (filteredRoster.length === 0) return;
    downloadCsv(
      `cmdi_gradebook_${getTodayIso()}.csv`,
      [
        'Student Name',
        'Program',
        'Subject Code',
        'Subject Title',
        'Grade',
        'Attendance %',
        'Status',
      ],
      filteredRoster.map((enr) => [
        enr.studentName,
        enr.studentDepartment || '',
        enr.courseCode,
        enr.courseTitle,
        enr.grade,
        `${enr.attendancePct}%`,
        enr.status,
      ])
    );
  };

  const handleUpdateEnrollment = async (
    enrollment: Enrollment,
    updates: {
      grade?: string;
      attendancePct?: number;
      status?: EnrollmentStatus;
    }
  ) => {
    if (isDemoSession) {
      demoStoreActions.updateEnrollment(enrollment.id, updates);
      return;
    }
    try {
      await updateDoc(doc(db, 'enrollments', enrollment.id), {
        ...updates,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `enrollments/${enrollment.id}`);
    }
  };

  const handleAcceptEnrollment = async (enrollment: Enrollment) => {
    if (isDemoSession) {
      demoStoreActions.acceptEnrollment(enrollment.id);
      return;
    }
    try {
      await updateDoc(doc(db, 'enrollments', enrollment.id), {
        status: 'enrolled',
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `enrollments/${enrollment.id}`);
    }
  };

  const handleCancelEnrollmentRequest = async (enrollment: Enrollment) => {
    if (isDemoSession) {
      demoStoreActions.cancelEnrollmentRequest(enrollment.id);
      return;
    }
    try {
      await deleteDoc(doc(db, 'enrollments', enrollment.id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `enrollments/${enrollment.id}`);
    }
  };

  const handleDropStudent = async (enrollment: Enrollment) => {
    if (isDemoSession) {
      demoStoreActions.dropCourse(enrollment.id);
      return;
    }
    try {
      await updateDoc(doc(db, 'enrollments', enrollment.id), {
        status: 'dropped',
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `enrollments/${enrollment.id}`);
    }
  };

  const handleOpenStudentInfo = async (enrollment: Enrollment) => {
    setOpenedStudentEnrollment(enrollment);
    const alreadyInList = studentUsers.some((u) => u.uid === enrollment.studentId);
    if (
      isDemoSession ||
      alreadyInList ||
      fetchedStudentsById[enrollment.studentId]
    ) {
      return;
    }
    setLoadingStudentInfo(true);
    try {
      const snap = await getDoc(doc(db, 'users', enrollment.studentId));
      if (snap.exists()) {
        setFetchedStudentsById((prev) => ({
          ...prev,
          [enrollment.studentId]: snap.data() as UserProfile,
        }));
      }
    } catch {
      // Non-fatal fallback to enrollment metadata
    } finally {
      setLoadingStudentInfo(false);
    }
  };

  const handlePublishClassNotice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    const cleanTitle = sanitizeBoundedText(
      noticeTitle,
      VALIDATION_LIMITS.ANNOUNCEMENT_TITLE_MAX
    );
    const cleanBody = sanitizeBoundedText(
      noticeBody,
      VALIDATION_LIMITS.ANNOUNCEMENT_BODY_MAX
    );
    if (
      cleanTitle.length < VALIDATION_LIMITS.ANNOUNCEMENT_TITLE_MIN ||
      cleanBody.length < VALIDATION_LIMITS.ANNOUNCEMENT_BODY_MIN
    ) {
      return;
    }
    const id = generateValidId('notice');
    if (isDemoSession) {
      demoStoreActions.createAnnouncement({
        id,
        title: cleanTitle,
        body: cleanBody,
        targetRole: 'student',
        authorId: profile.uid,
        authorName: sanitizeBoundedText(
          profile.displayName,
          VALIDATION_LIMITS.DISPLAY_NAME_MAX
        ),
        authorRole: profile.accountType,
      });
      setNoticeTitle('');
      setNoticeBody('');
      setShowNoticeForm(false);
      return;
    }

    setSavingNotice(true);
    try {
      await setDoc(doc(db, 'announcements', id), {
        id,
        title: cleanTitle,
        body: cleanBody,
        targetRole: 'student',
        authorId: profile.uid,
        authorName: sanitizeBoundedText(
          profile.displayName,
          VALIDATION_LIMITS.DISPLAY_NAME_MAX
        ),
        authorRole: profile.accountType,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setNoticeTitle('');
      setNoticeBody('');
      setShowNoticeForm(false);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `announcements/${id}`);
    } finally {
      setSavingNotice(false);
    }
  };

  const navSections = useMemo(
    () =>
      NAV_SECTIONS.map((s) =>
        s.id === 'roster' ? { ...s, badge: pendingRequests.length } : s
      ),
    [pendingRequests.length]
  );

  if (!profile) return null;

  const activeSubjects = courses.filter((c) => c.status === 'active').length;
  const activeEnrolledList = enrollments.filter((e) => e.status === 'enrolled');
  const activeStudents = activeEnrolledList.length;
  const avgAttendance =
    activeEnrolledList.length > 0
      ? Math.round(
          activeEnrolledList.reduce((acc, e) => acc + e.attendancePct, 0) /
            activeEnrolledList.length
        )
      : 100;

  return (
    <DashboardShell
      sections={navSections}
      activeSection={activeSection}
      onSelectSection={setActiveSection}
    >
      {/* Unified Faculty Identity & Profile Summary */}
      <section className="portal-surface rounded-xl p-6 mb-8">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-5 border-b border-slate-100">
          <div className="flex items-center gap-4 min-w-0">
            {profile.photoDataUrl ? (
              <img
                src={profile.photoDataUrl}
                alt={profile.displayName}
                className="w-14 h-14 rounded-full object-cover border border-slate-200 shrink-0"
              />
            ) : (
              <div className="w-14 h-14 rounded-full bg-blue-50 border border-blue-200 flex items-center justify-center text-base font-semibold text-blue-800 shrink-0">
                {getInitials(profile.displayName)}
              </div>
            )}
            <div className="min-w-0">
              <h1 className="font-display text-2xl font-semibold text-slate-900">
                Faculty Teaching Workspace
              </h1>
              <p className="text-sm text-slate-600 mt-0.5 truncate">
                {profile.displayName}
                {privateInfo?.email ? ` · ${privateInfo.email}` : ''}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => window.dispatchEvent(new CustomEvent('cmdi-open-profile-modal'))}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors self-start sm:self-auto shrink-0 whitespace-nowrap"
          >
            <Pencil className="w-3.5 h-3.5 text-slate-500" />
            Edit Teacher Profile
          </button>
        </div>

        <div className="pt-4 grid sm:grid-cols-2 lg:grid-cols-4 gap-5 min-w-0">
          <div>
            <p className="text-xs font-medium text-slate-500">Gmail Address</p>
            <p className="text-sm font-medium text-slate-900 mt-1 truncate">
              {privateInfo?.personalGmail || 'Not set'}
            </p>
          </div>
          <div>
            <p className="text-xs font-medium text-slate-500">Contact Number</p>
            <p className="font-mono-tabular text-sm font-medium text-slate-900 mt-1">
              {privateInfo?.contactNumber || 'Not set'}
            </p>
          </div>
          <div>
            <p className="text-xs font-medium text-slate-500">Faculty Bio</p>
            <p className="text-sm text-slate-700 mt-1 line-clamp-2">
              {profile.teacherInfo || 'No teacher info added yet.'}
            </p>
          </div>
          <div>
            <p className="text-xs font-medium text-slate-500">Student Rating</p>
            {ratingSummary.count > 0 ? (
              <button
                type="button"
                onClick={() => setActiveSection('ratings')}
                className="mt-1 flex flex-col items-start text-left hover:opacity-80 transition-opacity"
              >
                <StarRatingDisplay
                  value={ratingSummary.overallAvg}
                  count={ratingSummary.count}
                  size="md"
                />
                <span className="text-[11px] text-emerald-700 font-medium mt-0.5">
                  Effort {ratingSummary.effortAvg.toFixed(1)}/5 · {ratingSummary.recommendPct}% recommend
                </span>
              </button>
            ) : (
              <p className="text-xs text-slate-500 mt-1">No student ratings yet</p>
            )}
          </div>
        </div>
      </section>

      {/* KPI Strip */}
      <section aria-label="Faculty metrics" className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        <div className="portal-surface rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Assigned Subjects</p>
          <p className="font-mono-tabular text-2xl font-semibold text-slate-900 mt-2">
            {loading ? '—' : activeSubjects}
          </p>
          <p className="text-xs text-slate-500 mt-1">Active teaching load</p>
        </div>
        <div className="portal-surface rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Assigned Students</p>
          <p className="font-mono-tabular text-2xl font-semibold text-slate-900 mt-2">
            {loading ? '—' : activeStudents}
          </p>
          <p className="text-xs text-slate-500 mt-1">Enrolled across classes</p>
        </div>
        <div className="portal-surface rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Average Attendance</p>
          <p className="font-mono-tabular text-2xl font-semibold text-emerald-700 mt-2">
            {loading ? '—' : `${avgAttendance}%`}
          </p>
          <p className="text-xs text-slate-500 mt-1">Across assigned subjects</p>
        </div>
        <div className="portal-surface rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Attendance Logs</p>
          <p className="font-mono-tabular text-2xl font-semibold text-slate-900 mt-2">
            {loading ? '—' : attendanceRecords.length}
          </p>
          <p className="text-xs text-slate-500 mt-1">Recorded sessions</p>
        </div>
      </section>

      {activeSection === 'schedule' && (
        <div className="space-y-4">
          {courses.length === 0 && !loading && (
            <div className="bg-white border border-slate-200 rounded-xl px-6 py-4">
              <p className="text-xs text-slate-600">
                No weekly schedules assigned to you yet. Your timetable displays schedules strictly from subjects assigned to you by Staff.
              </p>
            </div>
          )}
          <WeeklyScheduleBoard
            courses={courses}
            title={`${profile.displayName} · Assigned Teaching Schedule`}
            subtitle="Showing weekly class schedules assigned to you by Staff (Monday – Sunday)"
          />
        </div>
      )}

      {activeSection === 'subjects' && (
        <div className="space-y-6">
          <section className="bg-white border border-slate-200 rounded-xl">
            <div className="px-6 py-4 border-b border-slate-200">
              <h2 className="font-display text-base font-semibold text-slate-900">
                Subjects Assigned by Staff
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                View subjects and room schedules assigned to you by Staff, manage enrolled students, and review student enrollment requests
              </p>
            </div>

            {assigningCourse && (
              <div className="p-6 border-b border-slate-200 bg-blue-50/40 space-y-3">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <p className="text-xs font-semibold text-slate-900">
                      Assign Students — {assigningCourse.code} ({assigningCourse.title})
                    </p>
                    <p className="text-xs text-slate-500">
                      Checked students will see this subject on their Weekly Schedule and Attendance tracker.
                    </p>
                  </div>
                  {studentUsers.length > 0 && (
                    <div className="flex items-center gap-3 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          setAssignStudentIds(studentUsers.map((s) => s.uid))
                        }
                        className="text-xs font-medium text-blue-800 hover:underline"
                      >
                        Select All
                      </button>
                      <button
                        type="button"
                        onClick={() => setAssignStudentIds([])}
                        className="text-xs font-medium text-slate-500 hover:underline"
                      >
                        Clear
                      </button>
                    </div>
                  )}
                </div>

                {studentUsers.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    No active student accounts available to assign.
                  </p>
                ) : (
                  <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-44 overflow-y-auto p-3 bg-white border border-slate-200 rounded-lg">
                    {studentUsers.map((student) => {
                      const checked = assignStudentIds.includes(student.uid);
                      return (
                        <label
                          key={student.uid}
                          className={`flex items-start gap-2.5 p-2 rounded-md border cursor-pointer transition-colors ${
                            checked
                              ? 'bg-blue-50/70 border-blue-300'
                              : 'bg-white border-slate-200 hover:bg-slate-50'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleAssignStudent(student.uid)}
                            className="mt-0.5 rounded border-slate-300 text-blue-800 focus:ring-blue-800"
                          />
                          <span className="min-w-0">
                            <span className="block text-xs font-medium text-slate-900 truncate">
                              {student.displayName}
                            </span>
                            <span className="block text-[11px] text-slate-500 truncate">
                              {student.department}
                            </span>
                          </span>
                        </label>
                      );
                    })}
                  </div>
                )}

                <div className="flex justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => setAssigningCourseId(null)}
                    className="px-4 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={savingAssignments}
                    onClick={handleSaveStudentAssignments}
                    className="px-4 py-1.5 text-xs font-medium text-white bg-blue-800 rounded-lg hover:bg-blue-900 disabled:opacity-60"
                  >
                    {savingAssignments ? 'Saving...' : 'Save Student List'}
                  </button>
                </div>
              </div>
            )}

            {loading ? (
              <div className="p-6 space-y-3">
                <div className="h-10 bg-slate-100 rounded animate-pulse" />
                <div className="h-10 bg-slate-100 rounded animate-pulse" />
              </div>
            ) : courses.length === 0 ? (
              <div className="p-10 text-center">
                <p className="text-sm font-medium text-slate-900">
                  No subjects assigned by Staff yet
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  Subjects and room schedules assigned to you by Staff will appear here automatically.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs font-medium text-slate-500 bg-slate-50/70">
                      <th className="py-3 px-6">Code</th>
                      <th className="py-3 px-4">Subject Name</th>
                      <th className="py-3 px-4">Program</th>
                      <th className="py-3 px-4">Room</th>
                      <th className="py-3 px-4">Schedule</th>
                      <th className="py-3 px-4">Students</th>
                      <th className="py-3 px-6 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {courses.map((c) => {
                      const assignedCount = enrollments.filter(
                        (e) =>
                          e.courseId === c.id &&
                          (e.status === 'enrolled' || e.status === 'completed')
                      ).length;
                      const pendingCount = enrollments.filter(
                        (e) => e.courseId === c.id && e.status === 'pending'
                      ).length;
                      return (
                        <tr key={c.id} className="hover:bg-slate-50/80">
                          <td className="py-3 px-6 font-mono-tabular text-xs font-medium text-slate-700">
                            {c.code}
                          </td>
                          <td className="py-3 px-4 font-medium text-slate-900">
                            {c.title}
                          </td>
                          <td className="py-3 px-4 text-xs text-slate-600">
                            {c.department}
                          </td>
                          <td className="py-3 px-4 text-xs font-medium text-blue-800">
                            {c.room || 'Room TBD'}
                          </td>
                          <td className="py-3 px-4 text-slate-600">{c.schedule}</td>
                          <td className="py-3 px-4 font-mono-tabular text-xs text-slate-700">
                            {assignedCount} enrolled
                            {pendingCount > 0 ? ` · ${pendingCount} pending` : ''}
                          </td>
                          <td className="py-3 px-6 text-right">
                            <div className="inline-flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => openManageStudentsForSubject(c)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-blue-800 bg-blue-50 hover:bg-blue-100 rounded-md whitespace-nowrap"
                              >
                                <Users className="w-3 h-3" />
                                Students
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {pendingRequests.length > 0 && (
            <section className="bg-white border border-amber-200 rounded-xl overflow-hidden">
              <div className="px-6 py-4 border-b border-amber-200 bg-amber-50/50 flex items-center justify-between gap-4">
                <div>
                  <h3 className="font-display text-sm font-semibold text-slate-900">
                    Pending Student Enrollment Requests ({pendingRequests.length})
                  </h3>
                  <p className="text-xs text-slate-600 mt-0.5">
                    Accept students who belong to your subject or cancel requests if they are not your student
                  </p>
                </div>
              </div>
              <div className="divide-y divide-slate-100">
                {pendingRequests.map((req) => (
                  <div
                    key={req.id}
                    className="px-6 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div>
                      <p className="text-sm font-medium text-slate-900">
                        {req.studentName}
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        <span className="font-mono-tabular font-medium text-slate-700 mr-1.5">
                          {req.courseCode}
                        </span>
                        {req.courseTitle}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleOpenStudentInfo(req)}
                        className="px-3 py-1.5 text-xs font-medium text-blue-800 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg transition-colors whitespace-nowrap"
                      >
                        Student Info
                      </button>
                      <button
                        type="button"
                        onClick={() => handleAcceptEnrollment(req)}
                        className="px-3.5 py-1.5 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors"
                      >
                        Accept Student
                      </button>
                      <button
                        type="button"
                        onClick={() => handleCancelEnrollmentRequest(req)}
                        className="px-3.5 py-1.5 text-xs font-medium text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 rounded-lg transition-colors"
                      >
                        Cancel Request
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {activeSection === 'attendance' && (
        <div className="space-y-6">
          <section className="bg-white border border-slate-200 rounded-xl">
            <div className="px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div>
                <h2 className="font-display text-base font-semibold text-slate-900">
                  Attendance by Subject
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Select a subject and date (Jan–Dec) to mark enrolled students Present, Late, or Absent
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                <select
                  aria-label="Select subject for attendance"
                  value={selectedCourseId}
                  onChange={(e) => setSelectedCourseId(e.target.value)}
                  className="text-xs font-medium text-slate-800 bg-white border border-slate-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-800"
                >
                  {courses
                    .filter((c) => c.status === 'active')
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.code} · {c.title}
                      </option>
                    ))}
                </select>
                <input
                  type="date"
                  aria-label="Attendance session date"
                  value={attendanceDate}
                  onChange={(e) => setAttendanceDate(e.target.value)}
                  className="text-xs font-mono-tabular text-slate-800 bg-white border border-slate-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-800"
                />
                {selectedCourse && selectedSubjectEnrollments.length > 0 && (
                  <button
                    type="button"
                    disabled={markingAllAttendance}
                    onClick={handleMarkAllPresent}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
                  >
                    <CheckCheck className="w-3.5 h-3.5" />
                    {markingAllAttendance ? 'Marking...' : 'Mark All Present'}
                  </button>
                )}
                {selectedCourse && selectedSubjectHistory.length > 0 && (
                  <button
                    type="button"
                    onClick={handleExportAttendanceCsv}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
                  >
                    <Download className="w-3.5 h-3.5 text-slate-500" />
                    Export CSV
                  </button>
                )}
              </div>
            </div>

            {!selectedCourse ? (
              <div className="p-10 text-center text-sm text-slate-500">
                You need a subject assigned by Staff first to record attendance.
              </div>
            ) : selectedSubjectEnrollments.length === 0 ? (
              <div className="p-10 text-center">
                <p className="text-sm font-medium text-slate-900">
                  No students assigned to {selectedCourse.code}
                </p>
                <p className="text-xs text-slate-500 mt-1 mb-4">
                  Assign students in Assigned Subjects or via Staff to track their daily attendance.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setActiveSection('subjects');
                    openManageStudentsForSubject(selectedCourse);
                  }}
                  className="px-4 py-2 text-xs font-medium text-white bg-blue-800 rounded-lg hover:bg-blue-900"
                >
                  Assign Students
                </button>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs font-medium text-slate-500 bg-slate-50/70">
                      <th className="py-3 px-6">Student</th>
                      <th className="py-3 px-4">Subject Attendance %</th>
                      <th className="py-3 px-6 text-right">
                        Mark Session ({attendanceDate})
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {selectedSubjectEnrollments.map((enr) => {
                      const currentRecord = attendanceRecords.find(
                        (r) =>
                          r.courseId === selectedCourse.id &&
                          r.studentId === enr.studentId &&
                          r.date === attendanceDate
                      );
                      const isSaving = savingAttendanceUid === enr.studentId;
                      return (
                        <tr key={enr.id} className="hover:bg-slate-50/80">
                          <td className="py-3 px-6 font-medium text-slate-900">
                            {enr.studentName}
                          </td>
                          <td className="py-3 px-4 font-mono-tabular text-slate-700">
                            {enr.attendancePct}%
                          </td>
                          <td className="py-3 px-6 text-right">
                            <div className="inline-flex flex-wrap justify-end gap-1.5">
                              {ATTENDANCE_STATUS_OPTIONS.map((opt) => {
                                const isSelected = currentRecord?.status === opt.value;
                                return (
                                  <button
                                    key={opt.value}
                                    type="button"
                                    disabled={isSaving}
                                    onClick={() =>
                                      handleRecordAttendance(enr, opt.value)
                                    }
                                    className={`px-2.5 py-1 text-xs font-medium rounded-md border transition-colors ${
                                      isSelected
                                        ? opt.value === 'present'
                                          ? 'bg-emerald-700 text-white border-emerald-700'
                                          : opt.value === 'late'
                                          ? 'bg-amber-600 text-white border-amber-600'
                                          : opt.value === 'excused'
                                          ? 'bg-blue-800 text-white border-blue-800'
                                          : 'bg-red-700 text-white border-red-700'
                                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                                    }`}
                                  >
                                    {opt.label}
                                  </button>
                                );
                              })}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {selectedCourse && selectedSubjectHistory.length > 0 && (
            <section className="bg-white border border-slate-200 rounded-xl">
              <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
                <h3 className="font-display text-sm font-semibold text-slate-900">
                  Recent Attendance History — {selectedCourse.code}
                </h3>
                <span className="font-mono-tabular text-xs text-slate-500">
                  {selectedSubjectHistory.length} entries
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs font-medium text-slate-500 bg-slate-50/70">
                      <th className="py-2.5 px-6">Date</th>
                      <th className="py-2.5 px-4">Student</th>
                      <th className="py-2.5 px-6 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {selectedSubjectHistory.slice(0, 20).map((rec) => (
                      <tr key={rec.id}>
                        <td className="py-2.5 px-6 font-mono-tabular text-xs text-slate-600">
                          {rec.date}
                        </td>
                        <td className="py-2.5 px-4 font-medium text-slate-900">
                          {rec.studentName}
                        </td>
                        <td className="py-2.5 px-6 text-right">
                          <span
                            className={`text-xs font-medium capitalize ${
                              rec.status === 'present'
                                ? 'text-emerald-700'
                                : rec.status === 'late'
                                ? 'text-amber-700'
                                : rec.status === 'excused'
                                ? 'text-blue-800'
                                : 'text-red-700'
                            }`}
                          >
                            {rec.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </div>
      )}

      {activeSection === 'roster' && (
        <div className="space-y-6">
          <section className="bg-white border border-slate-200 rounded-xl">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-base font-semibold text-slate-900">
                  Student Enrollment Requests ({pendingRequests.length})
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Accept students requesting to enroll in your subject or cancel the request if they are not your student
                </p>
              </div>
            </div>
            {pendingRequests.length === 0 ? (
              <div className="px-6 py-6 text-center text-xs text-slate-500">
                No pending enrollment requests right now.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {pendingRequests.map((req) => (
                  <div
                    key={req.id}
                    className="px-6 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div>
                      <p className="text-sm font-medium text-slate-900">
                        {req.studentName}
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        <span className="font-mono-tabular font-medium text-slate-700 mr-1.5">
                          {req.courseCode}
                        </span>
                        {req.courseTitle}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleOpenStudentInfo(req)}
                        className="px-3 py-1.5 text-xs font-medium text-blue-800 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg transition-colors whitespace-nowrap"
                      >
                        Student Info
                      </button>
                      <button
                        type="button"
                        onClick={() => handleAcceptEnrollment(req)}
                        className="px-3.5 py-1.5 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors"
                      >
                        Accept
                      </button>
                      <button
                        type="button"
                        onClick={() => handleCancelEnrollmentRequest(req)}
                        className="px-3.5 py-1.5 text-xs font-medium text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 rounded-lg transition-colors"
                      >
                        Cancel Request
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="bg-white border border-slate-200 rounded-xl">
            <div className="px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div>
                <h2 className="font-display text-base font-semibold text-slate-900">
                  Enrolled Student Roster & Gradebook
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Manage students enrolled in your subjects, update grades, or drop a student
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={rosterSearch}
                    onChange={(e) => setRosterSearch(e.target.value)}
                    placeholder="Search student or subject..."
                    aria-label="Search roster"
                    className="pl-9 pr-3 py-1.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800"
                  />
                </div>
                {filteredRoster.length > 0 && (
                  <button
                    type="button"
                    onClick={handleExportGradebookCsv}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
                  >
                    <Download className="w-3.5 h-3.5 text-slate-500" />
                    Export CSV
                  </button>
                )}
              </div>
            </div>

            {filteredRoster.length === 0 ? (
              <div className="p-10 text-center">
                <p className="text-sm font-medium text-slate-900">
                  No enrolled students yet
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  Accepted or assigned students in your teaching subjects will appear here.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs font-medium text-slate-500 bg-slate-50/70">
                      <th className="py-3 px-6">Student</th>
                      <th className="py-3 px-4">Subject</th>
                      <th className="py-3 px-4">Grade</th>
                      <th className="py-3 px-4">Attendance %</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-6 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {filteredRoster.map((e) => (
                      <tr key={e.id} className="hover:bg-slate-50/80">
                        <td className="py-3 px-6 font-medium text-slate-900">
                          <button
                            type="button"
                            onClick={() => handleOpenStudentInfo(e)}
                            className="text-left hover:text-blue-800 hover:underline transition-colors"
                          >
                            {e.studentName}
                          </button>
                        </td>
                        <td className="py-3 px-4 text-slate-600">
                          <span className="font-mono-tabular text-xs text-slate-500 mr-1.5">
                            {e.courseCode}
                          </span>
                          {e.courseTitle}
                        </td>
                        <td className="py-3 px-4">
                          <select
                            aria-label={`Grade for ${e.studentName}`}
                            value={e.grade}
                            onChange={(ev) =>
                              handleUpdateEnrollment(e, { grade: ev.target.value })
                            }
                            className="text-xs font-medium text-slate-800 bg-white border border-slate-300 rounded-md px-2 py-1"
                          >
                            <option value="In Progress">In Progress</option>
                            <option value="A">A</option>
                            <option value="A-">A-</option>
                            <option value="B+">B+</option>
                            <option value="B">B</option>
                            <option value="B-">B-</option>
                            <option value="C+">C+</option>
                            <option value="C">C</option>
                            <option value="Pass">Pass</option>
                          </select>
                        </td>
                        <td className="py-3 px-4">
                          <input
                            type="number"
                            aria-label={`Attendance percentage for ${e.studentName}`}
                            min={0}
                            max={100}
                            value={e.attendancePct}
                            onChange={(ev) => {
                              const val = Math.max(
                                0,
                                Math.min(100, Math.round(Number(ev.target.value) || 0))
                              );
                              void handleUpdateEnrollment(e, { attendancePct: val });
                            }}
                            className="w-20 font-mono-tabular text-xs px-2 py-1 border border-slate-300 rounded-md"
                          />
                        </td>
                        <td className="py-3 px-4">
                          <select
                            aria-label={`Enrollment status for ${e.studentName}`}
                            value={e.status}
                            onChange={(ev) =>
                              handleUpdateEnrollment(e, {
                                status: ev.target.value as EnrollmentStatus,
                              })
                            }
                            className="text-xs font-medium text-slate-800 bg-white border border-slate-300 rounded-md px-2 py-1"
                          >
                            <option value="enrolled">Enrolled</option>
                            <option value="completed">Completed</option>
                            <option value="dropped">Dropped</option>
                          </select>
                        </td>
                        <td className="py-3 px-6 text-right">
                          <div className="inline-flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => handleOpenStudentInfo(e)}
                              className="px-2.5 py-1 text-xs font-medium text-blue-800 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-md transition-colors whitespace-nowrap"
                            >
                              Student Info
                            </button>
                            {e.status === 'enrolled' ? (
                              <button
                                type="button"
                                onClick={() => handleDropStudent(e)}
                                className="px-3 py-1 text-xs font-medium text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 rounded-md transition-colors whitespace-nowrap"
                              >
                                Drop Student
                              </button>
                            ) : (
                              <span className="text-xs text-slate-400 capitalize">
                                {e.status}
                              </span>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {activeSection === 'ratings' && (
        <div className="space-y-6">
          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-slate-200 pb-4">
              <div>
                <h2 className="font-display text-base font-semibold text-slate-900">
                  Student Ratings & Teaching Effort Feedback
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Read-only summary — only enrolled students can submit ratings for your teaching
                </p>
              </div>
              {ratingSummary.count > 0 && (
                <StarRatingDisplay
                  value={ratingSummary.overallAvg}
                  count={ratingSummary.count}
                  size="md"
                />
              )}
            </div>

            {ratingSummary.count === 0 ? (
              <div className="py-10 text-center text-sm text-slate-500">
                No student ratings received yet. Enrolled students can rate your teaching effort, clarity, support, fairness, and engagement from their Student Portal.
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                  <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg">
                    <p className="text-xs font-medium text-slate-500">Overall Score</p>
                    <p className="font-mono-tabular text-2xl font-semibold text-slate-900 mt-1">
                      {ratingSummary.overallAvg.toFixed(1)}
                      <span className="text-sm text-slate-500 font-normal"> / 5.0</span>
                    </p>
                  </div>
                  <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg">
                    <p className="text-xs font-medium text-slate-500">Teaching Effort</p>
                    <p className="font-mono-tabular text-2xl font-semibold text-blue-800 mt-1">
                      {ratingSummary.effortAvg.toFixed(1)}
                      <span className="text-sm text-slate-500 font-normal"> / 5.0</span>
                    </p>
                  </div>
                  <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg">
                    <p className="text-xs font-medium text-slate-500">Would Recommend</p>
                    <p className="font-mono-tabular text-2xl font-semibold text-emerald-700 mt-1">
                      {ratingSummary.recommendPct}%
                    </p>
                  </div>
                  <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg">
                    <p className="text-xs font-medium text-slate-500">Student Reviews</p>
                    <p className="font-mono-tabular text-2xl font-semibold text-slate-900 mt-1">
                      {ratingSummary.count}
                    </p>
                  </div>
                </div>

                <div className="grid md:grid-cols-2 gap-4">
                  {[
                    {
                      label: TEACHER_RATING_CRITERIA[0].label,
                      avg: ratingSummary.effortAvg,
                    },
                    {
                      label: TEACHER_RATING_CRITERIA[1].label,
                      avg: ratingSummary.clarityAvg,
                    },
                    {
                      label: TEACHER_RATING_CRITERIA[2].label,
                      avg: ratingSummary.supportAvg,
                    },
                    {
                      label: TEACHER_RATING_CRITERIA[3].label,
                      avg: ratingSummary.fairnessAvg,
                    },
                    {
                      label: TEACHER_RATING_CRITERIA[4].label,
                      avg: ratingSummary.engagementAvg,
                    },
                  ].map((item) => {
                    const pct = Math.round((item.avg / 5) * 100);
                    return (
                      <div key={item.label} className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-medium text-slate-700">{item.label}</span>
                          <span className="font-mono-tabular font-semibold text-slate-900">
                            {item.avg.toFixed(1)} / 5.0
                          </span>
                        </div>
                        <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-amber-400 rounded-full transition-all"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>

                {ratingSummary.topHighlights.length > 0 && (
                  <div className="pt-2 border-t border-slate-100 text-xs text-slate-600">
                    <span className="font-medium text-slate-700">Top Student Highlights: </span>
                    {ratingSummary.topHighlights
                      .map((h) => `${h.label} (${h.count})`)
                      .join(' · ')}
                  </div>
                )}
              </>
            )}
          </section>

          {teacherRatings.length > 0 && (
            <section className="bg-white border border-slate-200 rounded-xl">
              <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
                <h3 className="font-display text-sm font-semibold text-slate-900">
                  Individual Student Evaluations ({teacherRatings.length})
                </h3>
              </div>
              <div className="divide-y divide-slate-100">
                {teacherRatings.map((rev) => (
                  <div key={rev.id} className="px-6 py-4 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold text-slate-900">
                          {rev.isAnonymous ? 'CMDI Student' : rev.studentName}
                        </p>
                        <p className="text-xs text-slate-500 mt-0.5">
                          <span className="font-mono-tabular font-medium text-slate-700 mr-1.5">
                            {rev.courseCode}
                          </span>
                          {rev.courseTitle}
                          {rev.highlight ? ` · ${rev.highlight}` : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                          <ThumbsUp className="w-3.5 h-3.5" />
                          {rev.wouldRecommend ? 'Recommends' : 'Needs Improvement'}
                        </span>
                        <StarRatingDisplay
                          value={computeSingleRatingOverall(rev)}
                          size="md"
                        />
                      </div>
                    </div>
                    <p className="text-xs text-slate-600 font-mono-tabular">
                      Effort {rev.effortRating}/5 · Clarity {rev.clarityRating}/5 · Support{' '}
                      {rev.supportRating}/5 · Fairness {rev.fairnessRating}/5 · Engagement{' '}
                      {rev.engagementRating}/5
                    </p>
                    {rev.comment && (
                      <p className="text-sm text-slate-700 bg-slate-50 border border-slate-200 rounded-lg px-3.5 py-2.5">
                        {rev.comment}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {activeSection === 'notices' && (
        <section className="bg-white border border-slate-200 rounded-xl">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
            <h2 className="font-display text-base font-semibold text-slate-900">
              Faculty & Student Bulletins
            </h2>
            <button
              type="button"
              onClick={() => setShowNoticeForm((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg"
            >
              <Plus className="w-3.5 h-3.5" />
              {showNoticeForm ? 'Close' : 'Post Student Notice'}
            </button>
          </div>

          {showNoticeForm && (
            <form
              onSubmit={handlePublishClassNotice}
              className="p-6 border-b border-slate-200 bg-slate-50/70 space-y-3"
            >
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Title
                </label>
                <input
                  type="text"
                  required
                  minLength={VALIDATION_LIMITS.ANNOUNCEMENT_TITLE_MIN}
                  maxLength={VALIDATION_LIMITS.ANNOUNCEMENT_TITLE_MAX}
                  value={noticeTitle}
                  onChange={(e) => setNoticeTitle(e.target.value)}
                  placeholder="Midterm Review Session Schedule"
                  className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Message
                </label>
                <textarea
                  required
                  rows={3}
                  minLength={VALIDATION_LIMITS.ANNOUNCEMENT_BODY_MIN}
                  maxLength={VALIDATION_LIMITS.ANNOUNCEMENT_BODY_MAX}
                  value={noticeBody}
                  onChange={(e) => setNoticeBody(e.target.value)}
                  placeholder="Share assignment deadlines, syllabus updates, or office hours."
                  className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="submit"
                  disabled={savingNotice}
                  className="px-4 py-2 text-xs font-medium text-white bg-blue-800 rounded-lg hover:bg-blue-900 disabled:opacity-60"
                >
                  {savingNotice ? 'Posting...' : 'Post Notice'}
                </button>
              </div>
            </form>
          )}

          {announcements.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">
              No bulletins posted yet.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {announcements.map((a) => (
                <div key={a.id} className="px-6 py-4">
                  <h3 className="text-sm font-semibold text-slate-900">{a.title}</h3>
                  <p className="text-sm text-slate-600 mt-1">{a.body}</p>
                  <p className="text-xs text-slate-500 mt-2">
                    Posted by {a.authorName} · Target: {a.targetRole}
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
      {/* Student Info Modal */}
      {openedStudentEnrollment && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="opened-student-heading"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40"
        >
          <div className="w-full max-w-lg bg-white border border-slate-200 rounded-xl shadow-lg overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-start justify-between gap-4">
              <div className="min-w-0">
                <p className="font-mono-tabular text-xs font-semibold text-blue-800">
                  {openedStudentEnrollment.courseCode}
                </p>
                <h2
                  id="opened-student-heading"
                  className="font-display text-base font-semibold text-slate-900 mt-0.5"
                >
                  {openedStudentEnrollment.courseTitle}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setOpenedStudentEnrollment(null)}
                aria-label="Close student details"
                className="p-1 text-slate-400 hover:text-slate-700 shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {(() => {
              const studentProfile =
                studentUsers.find(
                  (u) => u.uid === openedStudentEnrollment.studentId
                ) || fetchedStudentsById[openedStudentEnrollment.studentId];
              const demoPriv = isDemoSession
                ? demoStudentPrivateById[openedStudentEnrollment.studentId]
                : undefined;

              const studentName =
                studentProfile?.displayName || openedStudentEnrollment.studentName;
              const studentDepartment =
                studentProfile?.department ||
                openedStudentEnrollment.studentDepartment ||
                'Not set';
              const studentPhoto =
                openedStudentEnrollment.studentPhoto || studentProfile?.photoDataUrl;
              const studentGmail =
                openedStudentEnrollment.studentGmail || demoPriv?.personalGmail;
              const studentContact =
                openedStudentEnrollment.studentContact || demoPriv?.contactNumber;
              const studentLimitedInfo =
                openedStudentEnrollment.studentInfo || studentProfile?.studentInfo;

              return (
                <div className="p-6 space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 bg-emerald-50/70 border border-emerald-200 rounded-lg text-xs">
                    <span className="font-medium text-emerald-800 capitalize">
                      Status:{' '}
                      {openedStudentEnrollment.status === 'pending'
                        ? 'Pending Approval'
                        : openedStudentEnrollment.status}
                    </span>
                    <span className="font-mono-tabular text-slate-700">
                      Grade: {openedStudentEnrollment.grade} · Attendance:{' '}
                      {openedStudentEnrollment.attendancePct}%
                    </span>
                  </div>

                  <div className="border border-slate-200 rounded-xl p-4 bg-white space-y-3.5">
                    <div className="flex items-center gap-3">
                      {studentPhoto ? (
                        <img
                          src={studentPhoto}
                          alt={studentName}
                          className="w-12 h-12 rounded-full object-cover border border-slate-200 shrink-0"
                        />
                      ) : (
                        <div className="w-12 h-12 rounded-full bg-blue-50 border border-blue-200 flex items-center justify-center text-sm font-semibold text-blue-800 shrink-0">
                          {studentName ? (
                            getInitials(studentName)
                          ) : (
                            <UserIcon className="w-5 h-5 text-blue-800" />
                          )}
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="text-[11px] font-medium text-slate-500">
                          Student · {studentDepartment}
                        </p>
                        <p className="text-sm font-semibold text-slate-900 truncate">
                          {studentName}
                        </p>
                      </div>
                    </div>

                    <div className="grid sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100 text-xs">
                      <div>
                        <p className="font-medium text-slate-500">
                          Gmail (@gmail.com)
                        </p>
                        <p className="text-sm font-medium text-slate-900 mt-0.5 truncate">
                          {studentGmail || 'Not set'}
                        </p>
                      </div>
                      <div>
                        <p className="font-medium text-slate-500">
                          Contact Number
                        </p>
                        <p className="font-mono-tabular text-sm font-medium text-slate-900 mt-0.5">
                          {studentContact || 'Not set'}
                        </p>
                      </div>
                    </div>

                    <div className="pt-2 border-t border-slate-100">
                      <p className="text-xs font-medium text-slate-500 mb-1">
                        Student Info
                      </p>
                      <p className="text-sm text-slate-700 leading-relaxed">
                        {loadingStudentInfo
                          ? 'Loading student info...'
                          : studentLimitedInfo ||
                            'No additional student info added yet.'}
                      </p>
                    </div>
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => setOpenedStudentEnrollment(null)}
                      className="px-4 py-2 text-xs font-medium text-white bg-blue-800 hover:bg-blue-900 rounded-lg transition-colors"
                    >
                      Close
                    </button>
                  </div>
                </div>
              );
            })()}
          </div>
        </div>
      )}
    </DashboardShell>
  );
}
