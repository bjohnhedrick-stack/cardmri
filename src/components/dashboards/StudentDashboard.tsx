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
} from 'firebase/firestore';
import {
  Award,
  BookOpen,
  CalendarCheck2,
  CalendarDays,
  Compass,
  Download,
  FileText,
  LayoutDashboard,
  Megaphone,
  Pencil,
  Search,
  Star,
  ThumbsUp,
  Trash2,
  Upload,
  User as UserIcon,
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
  handleFirestoreError,
  OperationType,
  sanitizeBoundedText,
} from '../../lib/firebase';
import { downloadCsv } from '../../lib/exportUtils';
import { compressDocumentImage, getInitials } from '../../lib/imageUtils';
import {
  type Announcement,
  type AttendanceRecord,
  computeSingleRatingOverall,
  computeStudentGpa,
  type Course,
  type Enrollment,
  type Scholarship,
  type ScholarshipApplication,
  type ScholarshipRequirementSubmission,
  summarizeTeacherRatings,
  TEACHER_RATING_CRITERIA,
  TEACHER_RATING_HIGHLIGHTS,
  type TeacherRating,
  type TeacherRatingHighlight,
  type TeacherRatingSummary,
  type UserProfile,
  VALIDATION_LIMITS,
} from '../../types/portal';
import { AnnualAttendanceCalendar } from '../AnnualAttendanceCalendar';
import { DashboardShell, type NavSection } from '../DashboardShell';
import { StarRatingDisplay, StarRatingInput } from '../TeacherRatingStars';
import { WeeklyScheduleBoard } from '../WeeklyScheduleBoard';

const NAV_SECTIONS: NavSection[] = [
  { id: 'enrolled', label: 'My Courses & Grades', icon: LayoutDashboard },
  { id: 'schedule', label: 'Weekly Schedule', icon: CalendarDays },
  { id: 'attendance', label: 'Attendance (Jan–Dec)', icon: CalendarCheck2 },
  { id: 'catalog', label: 'Course Catalog', icon: Compass },
  { id: 'ratings', label: 'Teacher Ratings', icon: Star },
  { id: 'scholarships', label: 'Scholarships', icon: Award },
  { id: 'notices', label: 'Student Notices', icon: Megaphone },
];

export function StudentDashboard() {
  const { profile, privateInfo, isDemoSession } = useAuth();
  const [activeSection, setActiveSection] = useState('enrolled');
  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);
  const [catalog, setCatalog] = useState<Course[]>([]);
  const [attendanceRecords, setAttendanceRecords] = useState<AttendanceRecord[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [loading, setLoading] = useState(true);

  const [catalogSearch, setCatalogSearch] = useState('');
  const [programFilter, setProgramFilter] = useState<string>('all');
  const [enrollingId, setEnrollingId] = useState<string | null>(null);
  const [demoTeachersById, setDemoTeachersById] = useState<Record<string, UserProfile>>({});
  const [demoTeacherPrivateById, setDemoTeacherPrivateById] = useState<
    Record<string, { personalGmail?: string; contactNumber?: string }>
  >({});
  const [teacherProfilesById, setTeacherProfilesById] = useState<Record<string, UserProfile>>({});
  const [openedCourse, setOpenedCourse] = useState<Course | null>(null);
  const [loadingTeacherInfo, setLoadingTeacherInfo] = useState(false);

  // Student Scholarships & Requirement Submission
  const [scholarships, setScholarships] = useState<Scholarship[]>([]);
  const [scholarshipApplications, setScholarshipApplications] = useState<
    ScholarshipApplication[]
  >([]);
  const [activeScholarshipModal, setActiveScholarshipModal] =
    useState<Scholarship | null>(null);
  const [reqSubmissions, setReqSubmissions] = useState<
    ScholarshipRequirementSubmission[]
  >([]);
  const [scholarshipNotes, setScholarshipNotes] = useState('');
  const [scholarshipSubmitError, setScholarshipSubmitError] = useState<string | null>(
    null
  );
  const [submittingScholarship, setSubmittingScholarship] = useState(false);
  const [uploadingReqIdx, setUploadingReqIdx] = useState<number | null>(null);

  // Student-only Teacher Ratings
  const [teacherRatings, setTeacherRatings] = useState<TeacherRating[]>([]);
  const [ratingCourse, setRatingCourse] = useState<Course | null>(null);
  const [effortRating, setEffortRating] = useState(5);
  const [clarityRating, setClarityRating] = useState(5);
  const [supportRating, setSupportRating] = useState(5);
  const [fairnessRating, setFairnessRating] = useState(5);
  const [engagementRating, setEngagementRating] = useState(5);
  const [wouldRecommend, setWouldRecommend] = useState(true);
  const [ratingAnonymous, setRatingAnonymous] = useState(false);
  const [ratingHighlight, setRatingHighlight] = useState<TeacherRatingHighlight | ''>('High Teaching Effort');
  const [ratingComment, setRatingComment] = useState('');
  const [savingRating, setSavingRating] = useState(false);
  const [ratingError, setRatingError] = useState<string | null>(null);

  useEffect(() => {
    if (!profile) return;

    if (isDemoSession) {
      const syncFromDemo = () => {
        const snap = getDemoStoreSnapshot();
        setEnrollments(snap.enrollments.filter((e) => e.studentId === profile.uid));
        setCatalog(snap.courses.filter((c) => c.status === 'active'));
        const tMap: Record<string, UserProfile> = {};
        for (const u of snap.users) {
          if (u.accountType === 'teacher') {
            tMap[u.uid] = u;
          }
        }
        setDemoTeachersById(tMap);
        setDemoTeacherPrivateById(snap.privateDetails || {});
        setAttendanceRecords(
          snap.attendanceRecords.filter((r) => r.studentId === profile.uid)
        );
        setAnnouncements(
          snap.announcements.filter(
            (a) => a.targetRole === 'all' || a.targetRole === 'student'
          )
        );
        setScholarships(snap.scholarships);
        setScholarshipApplications(
          snap.scholarshipApplications.filter((a) => a.studentId === profile.uid)
        );
        setTeacherRatings(snap.teacherRatings);
        setLoading(false);
      };
      syncFromDemo();
      return subscribeDemoStore(syncFromDemo);
    }

    const unsubEnrollments = onSnapshot(
      query(collection(db, 'enrollments'), where('studentId', '==', profile.uid)),
      (snap) => {
        setEnrollments(snap.docs.map((d) => d.data() as Enrollment));
        setLoading(false);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'enrollments')
    );

    const unsubCatalog = onSnapshot(
      query(collection(db, 'courses'), where('status', '==', 'active')),
      (snap) => {
        setCatalog(snap.docs.map((d) => d.data() as Course));
        setLoading(false);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'courses')
    );

    const unsubAttendance = onSnapshot(
      query(collection(db, 'attendanceRecords'), where('studentId', '==', profile.uid)),
      (snap) => {
        setAttendanceRecords(snap.docs.map((d) => d.data() as AttendanceRecord));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'attendanceRecords')
    );

    const unsubNotices = onSnapshot(
      query(
        collection(db, 'announcements'),
        where('targetRole', 'in', ['all', 'student'])
      ),
      (snap) => {
        setAnnouncements(snap.docs.map((d) => d.data() as Announcement));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'announcements')
    );

    const unsubScholarships = onSnapshot(
      query(collection(db, 'scholarships'), where('status', 'in', ['open', 'closed'])),
      (snap) => {
        setScholarships(snap.docs.map((d) => d.data() as Scholarship));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'scholarships')
    );

    const unsubScholarshipApps = onSnapshot(
      query(
        collection(db, 'scholarshipApplications'),
        where('studentId', '==', profile.uid)
      ),
      (snap) => {
        setScholarshipApplications(
          snap.docs.map((d) => d.data() as ScholarshipApplication)
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'scholarshipApplications')
    );

    const unsubRatings = onSnapshot(
      query(collection(db, 'teacherRatings'), where('status', '==', 'published')),
      (snap) => {
        setTeacherRatings(snap.docs.map((d) => d.data() as TeacherRating));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'teacherRatings')
    );

    return () => {
      unsubEnrollments();
      unsubCatalog();
      unsubAttendance();
      unsubNotices();
      unsubScholarships();
      unsubScholarshipApps();
      unsubRatings();
    };
  }, [profile, isDemoSession]);

  const applicationByScholarshipId = useMemo(() => {
    const map = new Map<string, ScholarshipApplication>();
    for (const app of scholarshipApplications) {
      map.set(app.scholarshipId, app);
    }
    return map;
  }, [scholarshipApplications]);

  const myRatingByCourseId = useMemo(() => {
    const map = new Map<string, TeacherRating>();
    if (!profile) return map;
    for (const r of teacherRatings) {
      if (r.studentId === profile.uid) {
        map.set(r.courseId, r);
      }
    }
    return map;
  }, [teacherRatings, profile]);

  const ratingsByTeacherId = useMemo(() => {
    const map = new Map<string, TeacherRating[]>();
    for (const r of teacherRatings) {
      const list = map.get(r.teacherId) ?? [];
      list.push(r);
      map.set(r.teacherId, list);
    }
    return map;
  }, [teacherRatings]);

  const summaryByTeacherId = useMemo(() => {
    const map = new Map<string, TeacherRatingSummary>();
    for (const [tId, list] of ratingsByTeacherId.entries()) {
      map.set(tId, summarizeTeacherRatings(list));
    }
    return map;
  }, [ratingsByTeacherId]);

  const enrollmentByCourseId = useMemo(() => {
    const map = new Map<string, Enrollment>();
    for (const e of enrollments) {
      map.set(e.courseId, e);
    }
    return map;
  }, [enrollments]);

  const enrolledCourseIds = useMemo(() => {
    return new Set(
      enrollments
        .filter((e) => e.status === 'enrolled' || e.status === 'completed')
        .map((e) => e.courseId)
    );
  }, [enrollments]);

  const enrolledCoursesForSchedule = useMemo(() => {
    return catalog.filter((c) => enrolledCourseIds.has(c.id));
  }, [catalog, enrolledCourseIds]);

  const availablePrograms = useMemo(() => {
    const set = new Set(catalog.map((c) => c.department));
    return Array.from(set).sort();
  }, [catalog]);

  const filteredCatalog = useMemo(() => {
    const q = catalogSearch.trim().toLowerCase();
    return catalog.filter((c) => {
      const matchesProg =
        programFilter === 'all' || c.department === programFilter;
      if (!matchesProg) return false;
      if (!q) return true;
      return (
        c.code.toLowerCase().includes(q) ||
        c.title.toLowerCase().includes(q) ||
        c.department.toLowerCase().includes(q) ||
        c.teacherName.toLowerCase().includes(q)
      );
    });
  }, [catalog, catalogSearch, programFilter]);

  const handleRequestEnroll = async (course: Course) => {
    if (!profile) return;
    if (isDemoSession) {
      demoStoreActions.requestEnrollment(course, profile);
      return;
    }
    const existing = enrollmentByCourseId.get(course.id);
    const enrollmentId = `${course.id}_${profile.uid}`.slice(
      0,
      VALIDATION_LIMITS.ID_MAX
    );
    setEnrollingId(course.id);
    try {
      if (existing && existing.status === 'dropped') {
        await updateDoc(doc(db, 'enrollments', existing.id), {
          status: 'pending',
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(doc(db, 'enrollments', enrollmentId), {
          id: enrollmentId,
          courseId: course.id,
          courseCode: sanitizeBoundedText(course.code, VALIDATION_LIMITS.COURSE_CODE_MAX),
          courseTitle: sanitizeBoundedText(
            course.title,
            VALIDATION_LIMITS.COURSE_TITLE_MAX
          ),
          studentId: profile.uid,
          studentName: sanitizeBoundedText(
            profile.displayName,
            VALIDATION_LIMITS.DISPLAY_NAME_MAX
          ),
          studentDepartment: sanitizeBoundedText(
            profile.department,
            VALIDATION_LIMITS.DEPARTMENT_MAX
          ),
          ...(profile.studentInfo ? { studentInfo: profile.studentInfo } : {}),
          ...(privateInfo?.personalGmail
            ? { studentGmail: privateInfo.personalGmail }
            : {}),
          ...(privateInfo?.contactNumber
            ? { studentContact: privateInfo.contactNumber }
            : {}),
          ...(profile.photoDataUrl ? { studentPhoto: profile.photoDataUrl } : {}),
          teacherId: course.teacherId,
          grade: 'In Progress',
          attendancePct: 100,
          status: 'pending',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `enrollments/${enrollmentId}`);
    } finally {
      setEnrollingId(null);
    }
  };

  const handleCancelRequest = async (enrollment: Enrollment) => {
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

  const handleOpenSubject = async (course: Course) => {
    setOpenedCourse(course);
    if (isDemoSession || teacherProfilesById[course.teacherId]) {
      return;
    }
    setLoadingTeacherInfo(true);
    try {
      const snap = await getDoc(doc(db, 'users', course.teacherId));
      if (snap.exists()) {
        setTeacherProfilesById((prev) => ({
          ...prev,
          [course.teacherId]: snap.data() as UserProfile,
        }));
      }
    } catch {
      // Non-fatal fallback if teacherId belongs to staff coordinator
    } finally {
      setLoadingTeacherInfo(false);
    }
  };

  const handleDropCourse = async (enrollment: Enrollment) => {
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

  const openScholarshipRequirementsModal = (schol: Scholarship) => {
    const existing = applicationByScholarshipId.get(schol.id);
    const prevByReq = new Map(
      (existing?.submittedRequirements || []).map((item) => [item.requirement, item])
    );
    setReqSubmissions(
      schol.requirements.map((req) => {
        const matched = prevByReq.get(req);
        return {
          requirement: req,
          ...(matched?.attachmentName ? { attachmentName: matched.attachmentName } : {}),
          ...(matched?.attachmentDataUrl
            ? { attachmentDataUrl: matched.attachmentDataUrl }
            : {}),
          ...(matched?.notes ? { notes: matched.notes } : {}),
        };
      })
    );
    setScholarshipNotes(existing?.notes || '');
    setScholarshipSubmitError(null);
    setActiveScholarshipModal(schol);
  };

  const handleRequirementFileUpload = async (
    index: number,
    file: File | undefined
  ) => {
    if (!file) return;
    setScholarshipSubmitError(null);
    const cleanFileName = sanitizeBoundedText(
      file.name,
      VALIDATION_LIMITS.SCHOLARSHIP_ATTACHMENT_NAME_MAX
    );

    if (file.type.startsWith('image/')) {
      setUploadingReqIdx(index);
      try {
        const dataUrl = await compressDocumentImage(file);
        setReqSubmissions((prev) =>
          prev.map((item, i) =>
            i === index
              ? {
                  ...item,
                  attachmentName: cleanFileName,
                  attachmentDataUrl: dataUrl,
                }
              : item
          )
        );
      } catch (err) {
        setScholarshipSubmitError(
          err instanceof Error ? err.message : 'Unable to process requirement image.'
        );
      } finally {
        setUploadingReqIdx(null);
      }
      return;
    }

    setReqSubmissions((prev) =>
      prev.map((item, i) =>
        i === index
          ? {
              requirement: item.requirement,
              attachmentName: cleanFileName,
              ...(item.notes ? { notes: item.notes } : {}),
            }
          : item
      )
    );
  };

  const handleSubmitScholarshipRequirements = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || !activeScholarshipModal) return;
    setScholarshipSubmitError(null);

    const sanitizedEntries: ScholarshipRequirementSubmission[] = reqSubmissions
      .slice(0, VALIDATION_LIMITS.SCHOLARSHIP_REQ_COUNT_MAX)
      .map((entry) => {
        const cleanReq = sanitizeBoundedText(
          entry.requirement,
          VALIDATION_LIMITS.SCHOLARSHIP_REQ_MAX
        );
        const cleanName = entry.attachmentName
          ? sanitizeBoundedText(
              entry.attachmentName,
              VALIDATION_LIMITS.SCHOLARSHIP_ATTACHMENT_NAME_MAX
            )
          : '';
        const cleanNote = entry.notes
          ? sanitizeBoundedText(entry.notes, VALIDATION_LIMITS.SCHOLARSHIP_REQ_NOTE_MAX)
          : '';
        return {
          requirement: cleanReq,
          ...(cleanName ? { attachmentName: cleanName } : {}),
          ...(entry.attachmentDataUrl
            ? { attachmentDataUrl: entry.attachmentDataUrl }
            : {}),
          ...(cleanNote ? { notes: cleanNote } : {}),
        };
      });

    const missing = sanitizedEntries.find(
      (item) => !item.attachmentName && !item.notes
    );
    if (missing) {
      setScholarshipSubmitError(
        `Please upload a document/photo or enter details for "${missing.requirement}".`
      );
      return;
    }

    const cleanNotes = sanitizeBoundedText(
      scholarshipNotes,
      VALIDATION_LIMITS.SCHOLARSHIP_NOTES_MAX
    );

    if (isDemoSession) {
      demoStoreActions.submitScholarshipApplication({
        scholarship: activeScholarshipModal,
        student: profile,
        ...(privateInfo?.personalGmail
          ? { studentGmail: privateInfo.personalGmail }
          : {}),
        ...(privateInfo?.contactNumber
          ? { studentContact: privateInfo.contactNumber }
          : {}),
        submittedRequirements: sanitizedEntries,
        ...(cleanNotes ? { notes: cleanNotes } : {}),
      });
      setActiveScholarshipModal(null);
      return;
    }

    const applicationId = `${activeScholarshipModal.id}_${profile.uid}`.slice(
      0,
      VALIDATION_LIMITS.ID_MAX
    );
    const existing = applicationByScholarshipId.get(activeScholarshipModal.id);

    setSubmittingScholarship(true);
    try {
      if (
        existing &&
        (existing.status === 'submitted' || existing.status === 'needs_revision')
      ) {
        await updateDoc(doc(db, 'scholarshipApplications', existing.id), {
          studentName: sanitizeBoundedText(
            profile.displayName,
            VALIDATION_LIMITS.DISPLAY_NAME_MAX
          ),
          studentDepartment: sanitizeBoundedText(
            profile.department,
            VALIDATION_LIMITS.DEPARTMENT_MAX
          ),
          ...(privateInfo?.personalGmail
            ? { studentGmail: privateInfo.personalGmail }
            : {}),
          ...(privateInfo?.contactNumber
            ? { studentContact: privateInfo.contactNumber }
            : {}),
          submittedRequirements: sanitizedEntries,
          ...(cleanNotes ? { notes: cleanNotes } : {}),
          status: 'submitted',
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(doc(db, 'scholarshipApplications', applicationId), {
          id: applicationId,
          scholarshipId: activeScholarshipModal.id,
          scholarshipTitle: sanitizeBoundedText(
            activeScholarshipModal.title,
            VALIDATION_LIMITS.SCHOLARSHIP_TITLE_MAX
          ),
          staffId: activeScholarshipModal.createdBy,
          studentId: profile.uid,
          studentName: sanitizeBoundedText(
            profile.displayName,
            VALIDATION_LIMITS.DISPLAY_NAME_MAX
          ),
          studentDepartment: sanitizeBoundedText(
            profile.department,
            VALIDATION_LIMITS.DEPARTMENT_MAX
          ),
          ...(privateInfo?.personalGmail
            ? { studentGmail: privateInfo.personalGmail }
            : {}),
          ...(privateInfo?.contactNumber
            ? { studentContact: privateInfo.contactNumber }
            : {}),
          submittedRequirements: sanitizedEntries,
          ...(cleanNotes ? { notes: cleanNotes } : {}),
          status: 'submitted',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      setActiveScholarshipModal(null);
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.WRITE,
        `scholarshipApplications/${applicationId}`
      );
    } finally {
      setSubmittingScholarship(false);
    }
  };

  const handleWithdrawScholarshipApp = async (app: ScholarshipApplication) => {
    if (isDemoSession) {
      demoStoreActions.deleteScholarshipApplication(app.id);
      return;
    }
    try {
      await deleteDoc(doc(db, 'scholarshipApplications', app.id));
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.DELETE,
        `scholarshipApplications/${app.id}`
      );
    }
  };

  const openRateTeacherModal = (course: Course) => {
    if (!profile || profile.accountType !== 'student') return;
    const existing = myRatingByCourseId.get(course.id);
    if (existing) {
      setEffortRating(existing.effortRating);
      setClarityRating(existing.clarityRating);
      setSupportRating(existing.supportRating);
      setFairnessRating(existing.fairnessRating);
      setEngagementRating(existing.engagementRating);
      setWouldRecommend(existing.wouldRecommend);
      setRatingAnonymous(existing.isAnonymous);
      setRatingHighlight(existing.highlight || '');
      setRatingComment(existing.comment || '');
    } else {
      setEffortRating(5);
      setClarityRating(5);
      setSupportRating(5);
      setFairnessRating(5);
      setEngagementRating(5);
      setWouldRecommend(true);
      setRatingAnonymous(false);
      setRatingHighlight('High Teaching Effort');
      setRatingComment('');
    }
    setRatingError(null);
    setRatingCourse(course);
  };

  const handleSubmitTeacherRating = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || !ratingCourse) return;
    if (profile.accountType !== 'student') {
      setRatingError('Only students can submit teacher ratings.');
      return;
    }
    const enr = enrollmentByCourseId.get(ratingCourse.id);
    if (!enr || (enr.status !== 'enrolled' && enr.status !== 'completed')) {
      setRatingError('You can only rate teachers of subjects you are enrolled in.');
      return;
    }
    setRatingError(null);

    const cleanComment = sanitizeBoundedText(
      ratingComment,
      VALIDATION_LIMITS.RATING_COMMENT_MAX
    );
    const displayStudentName = ratingAnonymous
      ? 'CMDI Student'
      : sanitizeBoundedText(
          profile.displayName,
          VALIDATION_LIMITS.DISPLAY_NAME_MAX
        );

    if (isDemoSession) {
      demoStoreActions.submitTeacherRating({
        course: ratingCourse,
        student: profile,
        effortRating,
        clarityRating,
        supportRating,
        fairnessRating,
        engagementRating,
        wouldRecommend,
        isAnonymous: ratingAnonymous,
        highlight: ratingHighlight,
        comment: cleanComment,
      });
      setRatingCourse(null);
      return;
    }

    const ratingId = `${ratingCourse.id}_${profile.uid}`.slice(
      0,
      VALIDATION_LIMITS.ID_MAX
    );
    const existing = myRatingByCourseId.get(ratingCourse.id);
    setSavingRating(true);
    try {
      if (existing) {
        await updateDoc(doc(db, 'teacherRatings', existing.id), {
          effortRating,
          clarityRating,
          supportRating,
          fairnessRating,
          engagementRating,
          wouldRecommend,
          isAnonymous: ratingAnonymous,
          studentName: displayStudentName,
          highlight: ratingHighlight,
          comment: cleanComment,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(doc(db, 'teacherRatings', ratingId), {
          id: ratingId,
          teacherId: ratingCourse.teacherId,
          teacherName: sanitizeBoundedText(
            ratingCourse.teacherName,
            VALIDATION_LIMITS.DISPLAY_NAME_MAX
          ),
          courseId: ratingCourse.id,
          courseCode: sanitizeBoundedText(
            ratingCourse.code,
            VALIDATION_LIMITS.COURSE_CODE_MAX
          ),
          courseTitle: sanitizeBoundedText(
            ratingCourse.title,
            VALIDATION_LIMITS.COURSE_TITLE_MAX
          ),
          studentId: profile.uid,
          studentName: displayStudentName,
          effortRating,
          clarityRating,
          supportRating,
          fairnessRating,
          engagementRating,
          wouldRecommend,
          isAnonymous: ratingAnonymous,
          highlight: ratingHighlight,
          comment: cleanComment,
          status: 'published',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      setRatingCourse(null);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `teacherRatings/${ratingId}`);
    } finally {
      setSavingRating(false);
    }
  };

  const handleDeleteTeacherRating = async (rating: TeacherRating) => {
    if (!profile || profile.accountType !== 'student') return;
    if (isDemoSession) {
      demoStoreActions.deleteTeacherRating(rating.id, profile.uid);
      return;
    }
    try {
      await deleteDoc(doc(db, 'teacherRatings', rating.id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `teacherRatings/${rating.id}`);
    }
  };

  const pendingEnrollmentsCount = enrollments.filter(
    (e) => e.status === 'pending'
  ).length;
  const navSections = useMemo(
    () =>
      NAV_SECTIONS.map((s) =>
        s.id === 'enrolled' ? { ...s, badge: pendingEnrollmentsCount } : s
      ),
    [pendingEnrollmentsCount]
  );
  const gpaSummary = useMemo(() => computeStudentGpa(enrollments), [enrollments]);

  if (!profile) return null;

  const activeEnrollments = enrollments.filter((e) => e.status === 'enrolled');
  const completedCount = enrollments.filter((e) => e.status === 'completed').length;
  const avgAttendance =
    activeEnrollments.length > 0
      ? Math.round(
          activeEnrollments.reduce((acc, e) => acc + e.attendancePct, 0) /
            activeEnrollments.length
        )
      : 100;

  const handleExportGradesCsv = () => {
    if (enrollments.length === 0) return;
    downloadCsv(
      `cmdi_academic_record_${profile.displayName.replace(/\s+/g, '_').toLowerCase()}.csv`,
      ['Course Code', 'Course Title', 'Grade', 'Attendance %', 'Status'],
      enrollments.map((enr) => [
        enr.courseCode,
        enr.courseTitle,
        enr.grade,
        `${enr.attendancePct}%`,
        enr.status,
      ])
    );
  };

  return (
    <DashboardShell
      sections={navSections}
      activeSection={activeSection}
      onSelectSection={setActiveSection}
      primaryAction={{
        label: 'Browse Course Catalog',
        onClick: () => setActiveSection('catalog'),
      }}
    >
      {/* Unified Student Identity & Profile Summary */}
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
                Student Academic Portal
              </h1>
              <p className="text-sm text-slate-600 mt-0.5 truncate">
                {profile.displayName} · {profile.department}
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
            Edit Student Profile
          </button>
        </div>

        <div className="pt-4 grid sm:grid-cols-3 gap-5 min-w-0">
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
            <p className="text-xs font-medium text-slate-500">Academic Focus</p>
            <p className="text-sm text-slate-700 mt-1 line-clamp-2">
              {profile.studentInfo || 'No student info added yet.'}
            </p>
          </div>
        </div>
      </section>

      {/* KPI Strip */}
      <section aria-label="Student metrics" className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        <div className="portal-surface rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Enrolled Courses</p>
          <p className="font-mono-tabular text-2xl font-semibold text-slate-900 mt-2">
            {loading ? '—' : activeEnrollments.length}
          </p>
          <p className="text-xs text-slate-500 mt-1">Active this term</p>
        </div>
        <div className="portal-surface rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Attendance Rate</p>
          <p className="font-mono-tabular text-2xl font-semibold text-emerald-700 mt-2">
            {loading ? '—' : `${avgAttendance}%`}
          </p>
          <p className="text-xs text-slate-500 mt-1">Cumulative average</p>
        </div>
        <div className="portal-surface rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Term GPA</p>
          <p className="font-mono-tabular text-2xl font-semibold text-slate-900 mt-2">
            {loading ? '—' : gpaSummary.gpa !== null ? gpaSummary.gpa.toFixed(2) : '—'}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            {gpaSummary.gradedCount} graded · {completedCount} completed
          </p>
        </div>
        <div className="portal-surface rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Student Bulletins</p>
          <p className="font-mono-tabular text-2xl font-semibold text-slate-900 mt-2">
            {loading ? '—' : announcements.length}
          </p>
          <p className="text-xs text-slate-500 mt-1">Campus notices</p>
        </div>
      </section>

      {activeSection === 'enrolled' && (
        <div className="space-y-6">
          <section className="bg-white border border-slate-200 rounded-xl">
            <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-slate-500" />
                <h2 className="font-display text-base font-semibold text-slate-900">
                  My Course Enrollments & Grades
                </h2>
              </div>
              <div className="flex items-center gap-3">
                {enrollments.length > 0 && (
                  <button
                    type="button"
                    onClick={handleExportGradesCsv}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
                  >
                    <Download className="w-3.5 h-3.5 text-slate-500" />
                    Export Grades CSV
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setActiveSection('catalog')}
                  className="text-xs font-medium text-blue-800 hover:underline whitespace-nowrap"
                >
                  Add Courses
                </button>
              </div>
            </div>

            {loading ? (
              <div className="p-6 space-y-3">
                <div className="h-10 bg-slate-100 rounded animate-pulse" />
                <div className="h-10 bg-slate-100 rounded animate-pulse" />
              </div>
            ) : enrollments.length === 0 ? (
              <div className="p-10 text-center">
                <p className="text-sm font-medium text-slate-900">
                  You are not enrolled in any courses yet
                </p>
                <p className="text-xs text-slate-500 mt-1 mb-4">
                  Explore the active Course Catalog to register for classes this term.
                </p>
                <button
                  type="button"
                  onClick={() => setActiveSection('catalog')}
                  className="px-4 py-2 text-xs font-medium text-white bg-blue-800 rounded-lg hover:bg-blue-900"
                >
                  Explore Course Catalog
                </button>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs font-medium text-slate-500 bg-slate-50/70">
                      <th className="py-3 px-6">Code</th>
                      <th className="py-3 px-4">Course Name</th>
                      <th className="py-3 px-4">Grade</th>
                      <th className="py-3 px-4">Subject Attendance</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-6 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {enrollments.map((e) => {
                      const courseObj = catalog.find((c) => c.id === e.courseId);
                      const canOpen =
                        Boolean(courseObj) &&
                        (e.status === 'enrolled' || e.status === 'completed');
                      return (
                        <tr key={e.id} className="hover:bg-slate-50/80">
                          <td className="py-3 px-6 font-mono-tabular text-xs font-medium text-slate-700">
                            {e.courseCode}
                          </td>
                          <td className="py-3 px-4 font-medium text-slate-900">
                            {canOpen && courseObj ? (
                              <button
                                type="button"
                                onClick={() => handleOpenSubject(courseObj)}
                                className="text-left hover:text-blue-800 hover:underline transition-colors"
                              >
                                {e.courseTitle}
                              </button>
                            ) : (
                              e.courseTitle
                            )}
                          </td>
                          <td className="py-3 px-4 font-mono-tabular text-slate-800">
                            {e.grade}
                          </td>
                          <td className="py-3 px-4 font-mono-tabular text-slate-700">
                            {e.attendancePct}%
                          </td>
                          <td className="py-3 px-4">
                            <span
                              className={`text-xs font-medium capitalize ${
                                e.status === 'enrolled'
                                  ? 'text-emerald-700'
                                  : e.status === 'pending'
                                  ? 'text-amber-700'
                                  : e.status === 'completed'
                                  ? 'text-blue-800'
                                  : 'text-slate-500'
                              }`}
                            >
                              {e.status === 'pending' ? 'Pending Approval' : e.status}
                            </span>
                          </td>
                          <td className="py-3 px-6 text-right">
                            <div className="inline-flex items-center justify-end gap-2">
                              {canOpen && courseObj && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => openRateTeacherModal(courseObj)}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-md transition-colors whitespace-nowrap"
                                  >
                                    <Star className="w-3 h-3 fill-amber-400 text-amber-500" />
                                    {myRatingByCourseId.has(courseObj.id)
                                      ? 'Edit Rating'
                                      : 'Rate Teacher'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleOpenSubject(courseObj)}
                                    className="px-2.5 py-1 text-xs font-medium text-blue-800 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-md transition-colors whitespace-nowrap"
                                  >
                                    Teacher Info
                                  </button>
                                </>
                              )}
                              {e.status === 'enrolled' && (
                                <button
                                  type="button"
                                  onClick={() => handleDropCourse(e)}
                                  className="text-xs font-medium text-slate-500 hover:text-red-700 transition-colors"
                                >
                                  Drop
                                </button>
                              )}
                              {e.status === 'pending' && (
                                <button
                                  type="button"
                                  onClick={() => handleCancelRequest(e)}
                                  className="text-xs font-medium text-slate-500 hover:text-red-700 transition-colors"
                                >
                                  Cancel Request
                                </button>
                              )}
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
        </div>
      )}

      {activeSection === 'schedule' && (
        <div className="space-y-4">
          {enrolledCoursesForSchedule.length === 0 && !loading && (
            <div className="bg-white border border-slate-200 rounded-xl px-6 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <p className="text-xs text-slate-600">
                No weekly schedules assigned to you yet. Your timetable only shows classes assigned to you by Staff or your Teacher.
              </p>
              <button
                type="button"
                onClick={() => setActiveSection('catalog')}
                className="px-3.5 py-1.5 text-xs font-medium text-white bg-blue-800 hover:bg-blue-900 rounded-lg whitespace-nowrap shrink-0"
              >
                Browse Course Catalog
              </button>
            </div>
          )}

          <WeeklyScheduleBoard
            courses={enrolledCoursesForSchedule}
            title={`${profile.displayName} · Assigned Class Schedule`}
            subtitle="Showing only weekly classes assigned to you (Monday – Sunday)"
          />
        </div>
      )}

      {activeSection === 'attendance' && (
        <div className="space-y-6">
          <AnnualAttendanceCalendar
            records={attendanceRecords}
            studentName={profile.displayName}
          />

          <section className="bg-white border border-slate-200 rounded-xl">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="font-display text-sm font-semibold text-slate-900">
                Attendance Session Log
              </h3>
              <span className="font-mono-tabular text-xs text-slate-500">
                {attendanceRecords.length} records
              </span>
            </div>
            {attendanceRecords.length === 0 ? (
              <div className="p-10 text-center text-sm text-slate-500">
                No attendance sessions recorded yet. Present dates marked by your teacher will turn green in the Jan–Dec calendar above.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs font-medium text-slate-500 bg-slate-50/70">
                      <th className="py-2.5 px-6">Date</th>
                      <th className="py-2.5 px-4">Subject</th>
                      <th className="py-2.5 px-6 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {[...attendanceRecords]
                      .sort((a, b) => b.date.localeCompare(a.date))
                      .map((rec) => (
                        <tr key={rec.id}>
                          <td className="py-2.5 px-6 font-mono-tabular text-xs text-slate-600">
                            {rec.date}
                          </td>
                          <td className="py-2.5 px-4 font-medium text-slate-900">
                            <span className="font-mono-tabular text-xs text-slate-500 mr-2">
                              {rec.courseCode}
                            </span>
                            {rec.courseTitle}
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
            )}
          </section>
        </div>
      )}

      {activeSection === 'catalog' && (
        <section className="bg-white border border-slate-200 rounded-xl">
          <div className="px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                Available College Course Catalog
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Enroll directly in active college subjects offered across departments
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <select
                aria-label="Filter by college program"
                value={programFilter}
                onChange={(e) => setProgramFilter(e.target.value)}
                className="text-xs font-medium text-slate-800 bg-white border border-slate-300 rounded-lg px-3 py-1.5 focus:outline-none focus:ring-2 focus:ring-blue-800"
              >
                <option value="all">All College Programs</option>
                {availablePrograms.map((prog) => (
                  <option key={prog} value={prog}>
                    {prog}
                  </option>
                ))}
              </select>
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={catalogSearch}
                  onChange={(e) => setCatalogSearch(e.target.value)}
                  placeholder="Search code, subject, instructor..."
                  aria-label="Search course catalog"
                  className="pl-9 pr-3 py-1.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800"
                />
              </div>
            </div>
          </div>

          {filteredCatalog.length === 0 ? (
            <div className="p-10 text-center">
              <p className="text-sm font-medium text-slate-900">
                No active courses match your filter
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Courses published by Staff or Admin will appear here automatically.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {filteredCatalog.map((c) => {
                const existing = enrollmentByCourseId.get(c.id);
                const isEnrolled =
                  existing?.status === 'enrolled' || existing?.status === 'completed';
                const isPending = existing?.status === 'pending';
                return (
                  <div
                    key={c.id}
                    className={`px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-colors ${
                      isEnrolled ? 'hover:bg-blue-50/40' : 'hover:bg-slate-50/70'
                    }`}
                  >
                    <div className="min-w-0">
                      {isEnrolled ? (
                        <button
                          type="button"
                          onClick={() => handleOpenSubject(c)}
                          className="text-left group"
                        >
                          <p className="text-sm font-semibold text-slate-900 group-hover:text-blue-800 transition-colors">
                            <span className="font-mono-tabular text-xs text-slate-500 mr-2">
                              {c.code}
                            </span>
                            {c.title}
                          </p>
                          <p className="text-xs text-slate-500 mt-1 flex flex-wrap items-center gap-x-1.5">
                            <span>
                              {c.teacherName} · {c.department}
                              {c.room ? ` · ${c.room}` : ''} · {c.schedule} · Capacity {c.capacity}
                            </span>
                            {(summaryByTeacherId.get(c.teacherId)?.count ?? 0) > 0 && (
                              <>
                                <span aria-hidden="true">·</span>
                                <StarRatingDisplay
                                  value={summaryByTeacherId.get(c.teacherId)!.overallAvg}
                                  count={summaryByTeacherId.get(c.teacherId)!.count}
                                />
                              </>
                            )}
                          </p>
                        </button>
                      ) : (
                        <>
                          <p className="text-sm font-semibold text-slate-900">
                            <span className="font-mono-tabular text-xs text-slate-500 mr-2">
                              {c.code}
                            </span>
                            {c.title}
                          </p>
                          <p className="text-xs text-slate-500 mt-1 flex flex-wrap items-center gap-x-1.5">
                            <span>
                              {c.teacherName} · {c.department}
                              {c.room ? ` · ${c.room}` : ''} · {c.schedule} · Capacity {c.capacity}
                            </span>
                            {(summaryByTeacherId.get(c.teacherId)?.count ?? 0) > 0 && (
                              <>
                                <span aria-hidden="true">·</span>
                                <StarRatingDisplay
                                  value={summaryByTeacherId.get(c.teacherId)!.overallAvg}
                                  count={summaryByTeacherId.get(c.teacherId)!.count}
                                />
                              </>
                            )}
                          </p>
                        </>
                      )}
                    </div>
                    <div className="shrink-0 flex items-center gap-3">
                      {isEnrolled ? (
                        <>
                          <span className="text-xs font-medium text-emerald-700">
                            Enrolled
                          </span>
                          <button
                            type="button"
                            onClick={() => handleOpenSubject(c)}
                            className="px-3.5 py-1.5 text-xs font-medium text-blue-800 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg transition-colors whitespace-nowrap"
                          >
                            Open Subject
                          </button>
                        </>
                      ) : isPending && existing ? (
                        <>
                          <span className="text-xs font-medium text-amber-700">
                            Pending Teacher Approval
                          </span>
                          <button
                            type="button"
                            onClick={() => handleCancelRequest(existing)}
                            className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap"
                          >
                            Cancel Request
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          disabled={enrollingId === c.id}
                          onClick={() => handleRequestEnroll(c)}
                          className="px-4 py-1.5 text-xs font-medium text-white bg-blue-800 rounded-lg hover:bg-blue-900 disabled:opacity-60 transition-colors whitespace-nowrap"
                        >
                          {enrollingId === c.id ? 'Requesting...' : 'Request to Enroll'}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {activeSection === 'notices' && (
        <section className="bg-white border border-slate-200 rounded-xl">
          <div className="px-6 py-4 border-b border-slate-200">
            <h2 className="font-display text-base font-semibold text-slate-900">
              Student & Campus Notices
            </h2>
          </div>
          {announcements.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">
              No notices published for students yet.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {announcements.map((a) => (
                <div key={a.id} className="px-6 py-4">
                  <h3 className="text-sm font-semibold text-slate-900">{a.title}</h3>
                  <p className="text-sm text-slate-600 mt-1">{a.body}</p>
                  <p className="text-xs text-slate-500 mt-2">
                    Posted by {a.authorName} · {a.targetRole === 'all' ? 'All Campus' : 'Students'}
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {activeSection === 'ratings' && (
        <div className="space-y-6">
          <section className="bg-white border border-slate-200 rounded-xl">
            <div className="px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-semibold text-slate-900">
                  Rate Your Teachers
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Student-only evaluation of your enrolled subjects — rate teaching effort, clarity, support, fairness, and engagement
                </p>
              </div>
              <span className="font-mono-tabular text-xs font-medium text-slate-600">
                {myRatingByCourseId.size} / {enrolledCoursesForSchedule.length} rated
              </span>
            </div>

            {enrolledCoursesForSchedule.length === 0 ? (
              <div className="p-10 text-center">
                <p className="text-sm font-medium text-slate-900">
                  No enrolled subjects available to rate yet
                </p>
                <p className="text-xs text-slate-500 mt-1 mb-4">
                  Only students enrolled in a subject can submit ratings for that teacher.
                </p>
                <button
                  type="button"
                  onClick={() => setActiveSection('catalog')}
                  className="px-4 py-2 text-xs font-medium text-white bg-blue-800 hover:bg-blue-900 rounded-lg"
                >
                  Browse Course Catalog
                </button>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {enrolledCoursesForSchedule.map((course) => {
                  const teacherProfile = isDemoSession
                    ? demoTeachersById[course.teacherId]
                    : teacherProfilesById[course.teacherId];
                  const teacherPhoto = course.teacherPhoto || teacherProfile?.photoDataUrl;
                  const teacherName = teacherProfile?.displayName || course.teacherName;
                  const myRating = myRatingByCourseId.get(course.id);
                  const teacherSummary = summaryByTeacherId.get(course.teacherId);

                  return (
                    <div
                      key={course.id}
                      className="px-6 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-slate-50/70"
                    >
                      <div className="flex items-start gap-3.5 min-w-0">
                        {teacherPhoto ? (
                          <img
                            src={teacherPhoto}
                            alt={teacherName}
                            className="w-11 h-11 rounded-full object-cover border border-slate-200 shrink-0"
                          />
                        ) : (
                          <div className="w-11 h-11 rounded-full bg-blue-50 border border-blue-200 flex items-center justify-center text-xs font-semibold text-blue-800 shrink-0">
                            {getInitials(teacherName)}
                          </div>
                        )}
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-sm font-semibold text-slate-900">
                              {teacherName}
                            </p>
                            {teacherSummary && teacherSummary.count > 0 && (
                              <StarRatingDisplay
                                value={teacherSummary.overallAvg}
                                count={teacherSummary.count}
                              />
                            )}
                          </div>
                          <p className="text-xs text-slate-600">
                            <span className="font-mono-tabular font-medium text-slate-700 mr-1.5">
                              {course.code}
                            </span>
                            {course.title} · {course.schedule}
                          </p>
                          {myRating && (
                            <div className="text-xs text-slate-600 pt-1 space-y-1">
                              <p>
                                <span className="font-medium text-emerald-700">
                                  Your Rating:{' '}
                                  <span className="font-mono-tabular">
                                    {computeSingleRatingOverall(myRating).toFixed(1)}/5
                                  </span>
                                </span>
                                {' · '}Effort {myRating.effortRating}/5 · Clarity {myRating.clarityRating}/5 · Support {myRating.supportRating}/5 · Fairness {myRating.fairnessRating}/5 · Engagement {myRating.engagementRating}/5
                                {myRating.highlight ? ` · ${myRating.highlight}` : ''}
                                {myRating.isAnonymous ? ' · Submitted anonymously' : ''}
                              </p>
                              {myRating.comment && (
                                <p className="text-slate-700 italic">
                                  &ldquo;{myRating.comment}&rdquo;
                                </p>
                              )}
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="shrink-0 flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => openRateTeacherModal(course)}
                          className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                            myRating
                              ? 'text-blue-800 bg-blue-50 hover:bg-blue-100 border border-blue-200'
                              : 'text-white bg-blue-800 hover:bg-blue-900'
                          }`}
                        >
                          <Star className="w-3.5 h-3.5" />
                          {myRating ? 'Update Rating' : 'Rate Teacher'}
                        </button>
                        {myRating && (
                          <button
                            type="button"
                            onClick={() => handleDeleteTeacherRating(myRating)}
                            aria-label={`Remove rating for ${teacherName}`}
                            className="p-2 text-slate-400 hover:text-red-700 rounded-lg transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          <section className="bg-white border border-slate-200 rounded-xl">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-base font-semibold text-slate-900">
                  Faculty Ratings & Teaching Effort Summary
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Verified ratings submitted by CMDI students across active subjects
                </p>
              </div>
              <span className="font-mono-tabular text-xs text-slate-500">
                {teacherRatings.length} total reviews
              </span>
            </div>

            {teacherRatings.length === 0 ? (
              <div className="p-10 text-center text-sm text-slate-500">
                No student teacher ratings submitted yet. Rate an enrolled subject above to share your feedback.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {Array.from(ratingsByTeacherId.entries()).map(([tId, list]) => {
                  const summary = summaryByTeacherId.get(tId)!;
                  const teacherName = list[0].teacherName;
                  const matchingCourse = catalog.find((c) => c.teacherId === tId);
                  const teacherPhoto =
                    matchingCourse?.teacherPhoto ||
                    (isDemoSession
                      ? demoTeachersById[tId]?.photoDataUrl
                      : teacherProfilesById[tId]?.photoDataUrl);

                  return (
                    <div key={tId} className="p-6 space-y-4">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          {teacherPhoto ? (
                            <img
                              src={teacherPhoto}
                              alt={teacherName}
                              className="w-11 h-11 rounded-full object-cover border border-slate-200 shrink-0"
                            />
                          ) : (
                            <div className="w-11 h-11 rounded-full bg-blue-50 border border-blue-200 flex items-center justify-center text-xs font-semibold text-blue-800 shrink-0">
                              {getInitials(teacherName)}
                            </div>
                          )}
                          <div className="min-w-0">
                            <h3 className="text-sm font-semibold text-slate-900 truncate">
                              {teacherName}
                            </h3>
                            <p className="text-xs text-slate-500 mt-0.5">
                              <span className="font-mono-tabular">{summary.count}</span>{' '}
                              student {summary.count === 1 ? 'rating' : 'ratings'} ·{' '}
                              <span className="font-mono-tabular text-emerald-700 font-medium">
                                {summary.recommendPct}% recommend
                              </span>
                              {summary.topHighlights.length > 0 && (
                                <>
                                  {' · Top strength: '}
                                  <span className="text-slate-700 font-medium">
                                    {summary.topHighlights[0].label}
                                  </span>
                                </>
                              )}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <StarRatingDisplay
                            value={summary.overallAvg}
                            count={summary.count}
                            size="md"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
                        {[
                          { label: 'Teaching Effort', val: summary.effortAvg },
                          { label: 'Clarity', val: summary.clarityAvg },
                          { label: 'Student Support', val: summary.supportAvg },
                          { label: 'Fairness', val: summary.fairnessAvg },
                          { label: 'Engagement', val: summary.engagementAvg },
                        ].map((m) => (
                          <div
                            key={m.label}
                            className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg"
                          >
                            <p className="text-slate-500 truncate">{m.label}</p>
                            <p className="font-mono-tabular text-sm font-semibold text-slate-900 mt-0.5">
                              {m.val.toFixed(1)} / 5
                            </p>
                          </div>
                        ))}
                      </div>

                      <div className="space-y-2.5">
                        {list.map((rev) => (
                          <div
                            key={rev.id}
                            className="px-4 py-3 bg-slate-50/70 border border-slate-200 rounded-lg text-xs space-y-1"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <p className="font-medium text-slate-800">
                                {rev.isAnonymous ? 'CMDI Student' : rev.studentName} ·{' '}
                                <span className="font-mono-tabular text-slate-500">
                                  {rev.courseCode}
                                </span>
                                {rev.highlight ? ` · ${rev.highlight}` : ''}
                              </p>
                              <div className="flex items-center gap-2.5">
                                <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                                  <ThumbsUp className="w-3 h-3" />
                                  {rev.wouldRecommend ? 'Recommends' : 'Needs Improvement'}
                                </span>
                                <StarRatingDisplay
                                  value={computeSingleRatingOverall(rev)}
                                />
                              </div>
                            </div>
                            {rev.comment && (
                              <p className="text-slate-700 leading-relaxed">
                                {rev.comment}
                              </p>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {activeSection === 'scholarships' && (
        <div className="space-y-6">
          <section className="bg-white border border-slate-200 rounded-xl">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-base font-semibold text-slate-900">
                  Available Student Scholarships
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Select a scholarship and pass your required documents for Staff review
                </p>
              </div>
              <span className="font-mono-tabular text-xs font-medium text-slate-600">
                {scholarships.filter((s) => s.status === 'open').length} open
              </span>
            </div>

            {scholarships.filter((s) => s.status === 'open').length === 0 ? (
              <div className="p-10 text-center text-sm text-slate-500">
                No open scholarship programs available at the moment.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {scholarships
                  .filter((s) => s.status === 'open')
                  .map((s) => {
                    const existingApp = applicationByScholarshipId.get(s.id);
                    const canEditExisting =
                      existingApp &&
                      (existingApp.status === 'submitted' ||
                        existingApp.status === 'needs_revision');
                    return (
                      <div
                        key={s.id}
                        className="px-6 py-5 flex flex-col lg:flex-row lg:items-start justify-between gap-4 hover:bg-slate-50/70"
                      >
                        <div className="min-w-0 space-y-2">
                          <div className="flex flex-wrap items-center gap-2.5">
                            <h3 className="text-sm font-semibold text-slate-900">
                              {s.title}
                            </h3>
                            <span className="text-xs font-medium text-blue-800">
                              {s.benefit}
                            </span>
                          </div>
                          <p className="text-xs text-slate-600">{s.description}</p>
                          <p className="text-xs text-slate-500">
                            Eligibility: {s.program} · Deadline:{' '}
                            <span className="font-mono-tabular font-medium text-slate-700">
                              {s.deadline}
                            </span>
                          </p>
                          <div className="pt-1">
                            <p className="text-xs font-medium text-slate-600 mb-1">
                              Requirements Needed
                            </p>
                            <ul className="space-y-1 text-xs text-slate-700">
                              {s.requirements.map((req, idx) => (
                                <li key={idx} className="flex items-start gap-2">
                                  <span className="font-mono-tabular text-slate-400">
                                    {idx + 1}.
                                  </span>
                                  <span>{req}</span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        </div>

                        <div className="shrink-0 flex flex-wrap items-center gap-3 lg:pt-1">
                          {existingApp ? (
                            <>
                              <span
                                className={`text-xs font-semibold capitalize ${
                                  existingApp.status === 'approved'
                                    ? 'text-emerald-700'
                                    : existingApp.status === 'rejected'
                                    ? 'text-red-700'
                                    : existingApp.status === 'needs_revision'
                                    ? 'text-amber-700'
                                    : 'text-blue-800'
                                }`}
                              >
                                {existingApp.status.replace('_', ' ')}
                              </span>
                              {canEditExisting && (
                                <button
                                  type="button"
                                  onClick={() => openScholarshipRequirementsModal(s)}
                                  className="px-3.5 py-1.5 text-xs font-medium text-blue-800 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg whitespace-nowrap"
                                >
                                  Update Requirements
                                </button>
                              )}
                            </>
                          ) : (
                            <button
                              type="button"
                              onClick={() => openScholarshipRequirementsModal(s)}
                              className="px-4 py-2 text-xs font-medium text-white bg-blue-800 hover:bg-blue-900 rounded-lg whitespace-nowrap"
                            >
                              Pass Requirements
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
              </div>
            )}
          </section>

          <section className="bg-white border border-slate-200 rounded-xl">
            <div className="px-6 py-4 border-b border-slate-200">
              <h2 className="font-display text-base font-semibold text-slate-900">
                My Scholarship Requirement Submissions
              </h2>
            </div>

            {scholarshipApplications.length === 0 ? (
              <div className="p-10 text-center text-sm text-slate-500">
                You have not submitted requirements to any scholarship yet.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {scholarshipApplications.map((app) => {
                  const parentScholarship = scholarships.find(
                    (s) => s.id === app.scholarshipId
                  );
                  const canUpdateOrWithdraw =
                    app.status === 'submitted' || app.status === 'needs_revision';
                  return (
                    <div key={app.id} className="px-6 py-4 space-y-3">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <h3 className="text-sm font-semibold text-slate-900">
                            {app.scholarshipTitle}
                          </h3>
                          <p className="text-xs text-slate-500 mt-0.5">
                            Submitted{' '}
                            <span className="font-mono-tabular">
                              {app.submittedRequirements.length}
                            </span>{' '}
                            requirement items
                          </p>
                        </div>
                        <div className="flex items-center gap-3">
                          <span
                            className={`text-xs font-semibold capitalize ${
                              app.status === 'approved'
                                ? 'text-emerald-700'
                                : app.status === 'rejected'
                                ? 'text-red-700'
                                : app.status === 'needs_revision'
                                ? 'text-amber-700'
                                : app.status === 'under_review'
                                ? 'text-blue-800'
                                : 'text-slate-700'
                            }`}
                          >
                            {app.status.replace('_', ' ')}
                          </span>
                          {canUpdateOrWithdraw && parentScholarship && (
                            <button
                              type="button"
                              onClick={() =>
                                openScholarshipRequirementsModal(parentScholarship)
                              }
                              className="px-3 py-1 text-xs font-medium text-blue-800 bg-blue-50 hover:bg-blue-100 rounded-md whitespace-nowrap"
                            >
                              Update
                            </button>
                          )}
                          {canUpdateOrWithdraw && (
                            <button
                              type="button"
                              onClick={() => handleWithdrawScholarshipApp(app)}
                              className="px-3 py-1 text-xs font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-md whitespace-nowrap"
                            >
                              Withdraw
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="grid sm:grid-cols-2 gap-2.5">
                        {app.submittedRequirements.map((item, idx) => (
                          <div
                            key={idx}
                            className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-xs space-y-1"
                          >
                            <p className="font-medium text-slate-800">
                              {idx + 1}. {item.requirement}
                            </p>
                            {item.attachmentName && (
                              <p className="text-blue-800 flex items-center gap-1 truncate">
                                <FileText className="w-3.5 h-3.5 shrink-0" />
                                <span className="truncate">{item.attachmentName}</span>
                              </p>
                            )}
                            {item.notes && (
                              <p className="text-slate-600">{item.notes}</p>
                            )}
                          </div>
                        ))}
                      </div>

                      {app.reviewNote && (
                        <div className="px-3.5 py-2.5 bg-blue-50/60 border border-blue-200 rounded-lg text-xs text-slate-700">
                          <span className="font-semibold text-slate-900">
                            Staff Review Note
                            {app.reviewedBy ? ` (${app.reviewedBy})` : ''}:{' '}
                          </span>
                          {app.reviewNote}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {activeScholarshipModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="pass-scholarship-req-heading"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40"
        >
          <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto bg-white border border-slate-200 rounded-xl shadow-lg">
            <div className="px-6 py-4 border-b border-slate-200 flex items-start justify-between gap-4">
              <div className="min-w-0">
                <p className="text-xs font-medium text-blue-800">
                  {activeScholarshipModal.benefit}
                </p>
                <h2
                  id="pass-scholarship-req-heading"
                  className="font-display text-base font-semibold text-slate-900 mt-0.5"
                >
                  Pass Requirements · {activeScholarshipModal.title}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Upload photos or documents and enter reference notes for each required item
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveScholarshipModal(null)}
                aria-label="Close scholarship form"
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={handleSubmitScholarshipRequirements}
              className="p-6 space-y-4"
            >
              <div className="space-y-3.5">
                {reqSubmissions.map((entry, idx) => (
                  <div
                    key={idx}
                    className="p-4 border border-slate-200 rounded-lg bg-slate-50/60 space-y-2.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs font-semibold text-slate-900">
                        {idx + 1}. {entry.requirement}
                      </p>
                      <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-blue-800 bg-white border border-blue-200 hover:bg-blue-50 rounded-lg cursor-pointer whitespace-nowrap">
                        <Upload className="w-3.5 h-3.5" />
                        {uploadingReqIdx === idx
                          ? 'Processing...'
                          : entry.attachmentName
                          ? 'Replace File'
                          : 'Upload Photo / File'}
                        <input
                          type="file"
                          accept="image/*,.pdf,.doc,.docx"
                          className="hidden"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            void handleRequirementFileUpload(idx, file);
                            e.target.value = '';
                          }}
                        />
                      </label>
                    </div>

                    {entry.attachmentName && (
                      <div className="flex items-center justify-between gap-2 text-xs bg-white border border-slate-200 rounded-md px-3 py-1.5">
                        <span className="font-medium text-blue-800 truncate flex items-center gap-1.5">
                          <FileText className="w-3.5 h-3.5 shrink-0" />
                          {entry.attachmentName}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setReqSubmissions((prev) =>
                              prev.map((item, i) =>
                                i === idx
                                  ? {
                                      requirement: item.requirement,
                                      ...(item.notes ? { notes: item.notes } : {}),
                                    }
                                  : item
                              )
                            )
                          }
                          className="text-slate-400 hover:text-red-700 shrink-0"
                        >
                          Remove
                        </button>
                      </div>
                    )}

                    {entry.attachmentDataUrl && (
                      <img
                        src={entry.attachmentDataUrl}
                        alt={entry.attachmentName || entry.requirement}
                        className="max-h-36 rounded-lg border border-slate-200 object-contain bg-white"
                      />
                    )}

                    <div>
                      <input
                        type="text"
                        maxLength={VALIDATION_LIMITS.SCHOLARSHIP_REQ_NOTE_MAX}
                        value={entry.notes || ''}
                        onChange={(e) => {
                          const val = e.target.value;
                          setReqSubmissions((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, notes: val } : item
                            )
                          );
                        }}
                        placeholder="Document link, reference number, or note (optional if file attached)"
                        className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800"
                      />
                    </div>
                  </div>
                ))}
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Additional Remarks for Staff (Optional)
                </label>
                <textarea
                  rows={2}
                  maxLength={VALIDATION_LIMITS.SCHOLARSHIP_NOTES_MAX}
                  value={scholarshipNotes}
                  onChange={(e) => setScholarshipNotes(e.target.value)}
                  placeholder="Add any extra details about your scholarship eligibility or documents..."
                  className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800"
                />
              </div>

              {scholarshipSubmitError && (
                <p className="text-xs text-red-700">{scholarshipSubmitError}</p>
              )}

              <div className="flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setActiveScholarshipModal(null)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingScholarship || uploadingReqIdx !== null}
                  className="px-4 py-2 text-xs font-medium text-white bg-blue-800 hover:bg-blue-900 rounded-lg disabled:opacity-60"
                >
                  {submittingScholarship ? 'Submitting...' : 'Submit Requirements'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Opened Subject & Teacher Info Modal */}
      {openedCourse && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="opened-subject-heading"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40"
        >
          <div className="w-full max-w-lg bg-white border border-slate-200 rounded-xl shadow-lg overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-start justify-between gap-4">
              <div className="min-w-0">
                <p className="font-mono-tabular text-xs font-semibold text-blue-800">
                  {openedCourse.code}
                </p>
                <h2
                  id="opened-subject-heading"
                  className="font-display text-base font-semibold text-slate-900 mt-0.5"
                >
                  {openedCourse.title}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setOpenedCourse(null)}
                aria-label="Close subject details"
                className="p-1 text-slate-400 hover:text-slate-700 shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-5">
              <div className="grid sm:grid-cols-2 gap-3 text-xs">
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
                  <p className="font-medium text-slate-500">College Program</p>
                  <p className="text-slate-900 font-medium mt-1">
                    {openedCourse.department}
                  </p>
                </div>
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
                  <p className="font-medium text-slate-500">Room & Schedule</p>
                  <p className="text-slate-900 font-medium mt-1">
                    {openedCourse.room ? `${openedCourse.room} · ` : ''}
                    {openedCourse.schedule}
                  </p>
                </div>
              </div>

              {(() => {
                const enr = enrollmentByCourseId.get(openedCourse.id);
                const teacherProfile = isDemoSession
                  ? demoTeachersById[openedCourse.teacherId]
                  : teacherProfilesById[openedCourse.teacherId];
                const demoTeacherPriv = isDemoSession
                  ? demoTeacherPrivateById[openedCourse.teacherId]
                  : undefined;

                const teacherDisplay =
                  teacherProfile?.displayName || openedCourse.teacherName;
                const teacherPhoto =
                  openedCourse.teacherPhoto || teacherProfile?.photoDataUrl;
                const teacherGmail =
                  openedCourse.teacherGmail || demoTeacherPriv?.personalGmail;
                const teacherContact =
                  openedCourse.teacherContact || demoTeacherPriv?.contactNumber;
                const teacherLimitedInfo =
                  openedCourse.teacherInfo || teacherProfile?.teacherInfo;

                return (
                  <>
                    {enr && (
                      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 bg-emerald-50/70 border border-emerald-200 rounded-lg text-xs">
                        <span className="font-medium text-emerald-800 capitalize">
                          Status: {enr.status}
                        </span>
                        <span className="font-mono-tabular text-slate-700">
                          Grade: {enr.grade} · Attendance: {enr.attendancePct}%
                        </span>
                      </div>
                    )}

                    <div className="border border-slate-200 rounded-xl p-4 bg-white space-y-3.5">
                      <div className="flex items-center gap-3">
                        {teacherPhoto ? (
                          <img
                            src={teacherPhoto}
                            alt={teacherDisplay}
                            className="w-12 h-12 rounded-full object-cover border border-slate-200 shrink-0"
                          />
                        ) : (
                          <div className="w-12 h-12 rounded-full bg-blue-50 border border-blue-200 flex items-center justify-center text-sm font-semibold text-blue-800 shrink-0">
                            {teacherDisplay ? (
                              getInitials(teacherDisplay)
                            ) : (
                              <UserIcon className="w-5 h-5 text-blue-800" />
                            )}
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="text-[11px] font-medium text-slate-500">
                            Subject Teacher
                          </p>
                          <p className="text-sm font-semibold text-slate-900 truncate">
                            {teacherDisplay}
                          </p>
                        </div>
                      </div>

                      <div className="grid sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100 text-xs">
                        <div>
                          <p className="font-medium text-slate-500">
                            Gmail (@gmail.com)
                          </p>
                          <p className="text-sm font-medium text-slate-900 mt-0.5 truncate">
                            {teacherGmail || 'Not set'}
                          </p>
                        </div>
                        <div>
                          <p className="font-medium text-slate-500">
                            Contact Number
                          </p>
                          <p className="font-mono-tabular text-sm font-medium text-slate-900 mt-0.5">
                            {teacherContact || 'Not set'}
                          </p>
                        </div>
                      </div>

                      <div className="pt-2 border-t border-slate-100">
                        <p className="text-xs font-medium text-slate-500 mb-1">
                          Teacher Info
                        </p>
                        <p className="text-sm text-slate-700 leading-relaxed">
                          {loadingTeacherInfo
                            ? 'Loading teacher info...'
                            : teacherLimitedInfo ||
                              'No additional teacher info added yet.'}
                        </p>
                      </div>

                      {(() => {
                        const tSummary = summaryByTeacherId.get(openedCourse.teacherId);
                        const mySubRating = myRatingByCourseId.get(openedCourse.id);
                        return (
                          <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
                            <div>
                              <p className="text-xs font-medium text-slate-500">
                                Student Rating
                              </p>
                              {tSummary && tSummary.count > 0 ? (
                                <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-600">
                                  <StarRatingDisplay
                                    value={tSummary.overallAvg}
                                    count={tSummary.count}
                                  />
                                  <span>· Effort {tSummary.effortAvg.toFixed(1)}/5</span>
                                </div>
                              ) : (
                                <p className="text-xs text-slate-500 mt-0.5">
                                  No student ratings yet
                                </p>
                              )}
                            </div>
                            {enr &&
                              (enr.status === 'enrolled' || enr.status === 'completed') && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    const target = openedCourse;
                                    setOpenedCourse(null);
                                    openRateTeacherModal(target);
                                  }}
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-lg transition-colors whitespace-nowrap"
                                >
                                  <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500" />
                                  {mySubRating ? 'Update Your Rating' : 'Rate Teacher'}
                                </button>
                              )}
                          </div>
                        );
                      })()}
                    </div>
                  </>
                );
              })()}

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setOpenedCourse(null)}
                  className="px-4 py-2 text-xs font-medium text-white bg-blue-800 hover:bg-blue-900 rounded-lg transition-colors"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Student-Only Rate Teacher Modal */}
      {ratingCourse && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="rate-teacher-heading"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40"
        >
          <div className="w-full max-w-xl max-h-[90vh] overflow-y-auto bg-white border border-slate-200 rounded-xl shadow-lg">
            <div className="px-6 py-4 border-b border-slate-200 flex items-start justify-between gap-4">
              <div className="min-w-0">
                <p className="font-mono-tabular text-xs font-semibold text-blue-800">
                  {ratingCourse.code} · {ratingCourse.title}
                </p>
                <h2
                  id="rate-teacher-heading"
                  className="font-display text-base font-semibold text-slate-900 mt-0.5"
                >
                  Rate Teacher · {ratingCourse.teacherName}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Student-only evaluation based on teaching effort, clarity, support, fairness, and engagement
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRatingCourse(null)}
                aria-label="Close rating form"
                className="p-1 text-slate-400 hover:text-slate-700 shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitTeacherRating} className="p-6 space-y-4">
              <div className="space-y-3">
                {[
                  {
                    meta: TEACHER_RATING_CRITERIA[0],
                    value: effortRating,
                    setter: setEffortRating,
                  },
                  {
                    meta: TEACHER_RATING_CRITERIA[1],
                    value: clarityRating,
                    setter: setClarityRating,
                  },
                  {
                    meta: TEACHER_RATING_CRITERIA[2],
                    value: supportRating,
                    setter: setSupportRating,
                  },
                  {
                    meta: TEACHER_RATING_CRITERIA[3],
                    value: fairnessRating,
                    setter: setFairnessRating,
                  },
                  {
                    meta: TEACHER_RATING_CRITERIA[4],
                    value: engagementRating,
                    setter: setEngagementRating,
                  },
                ].map(({ meta, value, setter }) => (
                  <div
                    key={meta.key}
                    className="p-3.5 bg-slate-50/70 border border-slate-200 rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-900">
                        {meta.label}
                      </p>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        {meta.description}
                      </p>
                    </div>
                    <StarRatingInput
                      label={meta.label}
                      value={value}
                      onChange={setter}
                    />
                  </div>
                ))}
              </div>

              <div className="px-4 py-2.5 bg-blue-50/70 border border-blue-200 rounded-lg flex items-center justify-between text-xs">
                <span className="font-medium text-slate-700">
                  Overall Computed Score
                </span>
                <span className="font-mono-tabular text-sm font-semibold text-blue-900">
                  {(
                    (effortRating +
                      clarityRating +
                      supportRating +
                      fairnessRating +
                      engagementRating) /
                    5
                  ).toFixed(1)}{' '}
                  / 5.0
                </span>
              </div>

              <div>
                <p className="text-xs font-medium text-slate-700 mb-1.5">
                  Standout Strength (Optional)
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {TEACHER_RATING_HIGHLIGHTS.map((item) => {
                    const active = ratingHighlight === item;
                    return (
                      <button
                        key={item}
                        type="button"
                        onClick={() => setRatingHighlight(active ? '' : item)}
                        className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                          active
                            ? 'bg-blue-800 text-white border-blue-800'
                            : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                        }`}
                      >
                        {item}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
                <div>
                  <p className="text-xs font-medium text-slate-700 mb-1">
                    Would you recommend this teacher?
                  </p>
                  <div className="inline-flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setWouldRecommend(true)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                        wouldRecommend
                          ? 'bg-emerald-700 text-white border-emerald-700'
                          : 'bg-white text-slate-700 border-slate-300'
                      }`}
                    >
                      Yes, Recommend
                    </button>
                    <button
                      type="button"
                      onClick={() => setWouldRecommend(false)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                        !wouldRecommend
                          ? 'bg-amber-600 text-white border-amber-600'
                          : 'bg-white text-slate-700 border-slate-300'
                      }`}
                    >
                      Needs Improvement
                    </button>
                  </div>
                </div>

                <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={ratingAnonymous}
                    onChange={(e) => setRatingAnonymous(e.target.checked)}
                    className="rounded border-slate-300 text-blue-800 focus:ring-blue-800"
                  />
                  Post anonymously as &ldquo;CMDI Student&rdquo;
                </label>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-medium text-slate-700">
                    Feedback on Teaching Effort & Style (Optional)
                  </label>
                  <span className="font-mono-tabular text-[11px] text-slate-400">
                    {ratingComment.length} / {VALIDATION_LIMITS.RATING_COMMENT_MAX}
                  </span>
                </div>
                <textarea
                  rows={3}
                  maxLength={VALIDATION_LIMITS.RATING_COMMENT_MAX}
                  value={ratingComment}
                  onChange={(e) => setRatingComment(e.target.value)}
                  placeholder="Share what you appreciate about their teaching effort, clarity, or helpfulness..."
                  className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800"
                />
              </div>

              {ratingError && (
                <p className="text-xs text-red-700">{ratingError}</p>
              )}

              <div className="flex justify-end gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => setRatingCourse(null)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingRating}
                  className="px-4 py-2 text-xs font-medium text-white bg-blue-800 hover:bg-blue-900 rounded-lg disabled:opacity-60"
                >
                  {savingRating
                    ? 'Saving...'
                    : myRatingByCourseId.has(ratingCourse.id)
                    ? 'Update Rating'
                    : 'Submit Rating'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </DashboardShell>
  );
}
