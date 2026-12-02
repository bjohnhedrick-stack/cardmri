import React, { useEffect, useMemo, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
  where,
} from 'firebase/firestore';
import {
  AlertTriangle,
  Award,
  BookOpen,
  ClipboardCheck,
  Eye,
  LayoutDashboard,
  Megaphone,
  Pencil,
  Plus,
  Search,
  Trash2,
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
import {
  type Announcement,
  type AnnouncementTarget,
  BUILDING_ROOM_NUMBERS,
  CAMPUS_BUILDINGS,
  COLLEGE_PROGRAMS,
  type Course,
  type DayTimeSlot,
  type Enrollment,
  findCourseScheduleConflicts,
  formatBuildingRoom,
  formatDayScheduleSlots,
  parseBuildingFromRoom,
  parseCourseDays,
  parseRoomNumberFromRoom,
  parseScheduleEntries,
  parseScheduleTimeRange,
  type Scholarship,
  type ScholarshipApplication,
  type ScholarshipApplicationStatus,
  type ScholarshipStatus,
  type StaffTask,
  type TaskCategory,
  type TaskPriority,
  type TaskStatus,
  TIME_PICKER_OPTIONS,
  type UserProfile,
  VALIDATION_LIMITS,
  WEEKDAY_SHORT,
  WEEKDAYS,
  type Weekday,
} from '../../types/portal';
import { DashboardShell, type NavSection } from '../DashboardShell';
import { WeeklyScheduleBoard } from '../WeeklyScheduleBoard';

interface TimeRangeSlot {
  id: string;
  startMin: number;
  endMin: number;
}

type DaySlotState = Record<Weekday, TimeRangeSlot[]>;

let slotSeq = 0;
function nextSlotId(): string {
  slotSeq += 1;
  return `slot_${slotSeq}`;
}

function createDefaultDaySlots(enabledDays: Weekday[] = ['Monday', 'Wednesday']): DaySlotState {
  const result = {} as DaySlotState;
  for (const day of WEEKDAYS) {
    result[day] = enabledDays.includes(day)
      ? [{ id: nextSlotId(), startMin: 510, endMin: 630 }]
      : [];
  }
  return result;
}

const NAV_SECTIONS: NavSection[] = [
  { id: 'overview', label: 'Operations Queue', icon: LayoutDashboard },
  { id: 'schedule', label: 'Room & Class Schedules', icon: BookOpen },
  { id: 'scholarships', label: 'Scholarships', icon: Award },
  { id: 'notices', label: 'Student & Staff Notices', icon: Megaphone },
];

export function StaffDashboard() {
  const { profile, isDemoSession } = useAuth();
  const [activeSection, setActiveSection] = useState('overview');
  const [assignedTasks, setAssignedTasks] = useState<StaffTask[]>([]);
  const [createdTasks, setCreatedTasks] = useState<StaffTask[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [directoryUsers, setDirectoryUsers] = useState<UserProfile[]>([]);
  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [loading, setLoading] = useState(true);

  const [statusFilter, setStatusFilter] = useState<'all' | TaskStatus>('all');
  const [searchTerm, setSearchTerm] = useState('');

  // New task form
  const [showTaskForm, setShowTaskForm] = useState(false);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<TaskCategory>('Facilities');
  const [priority, setPriority] = useState<TaskPriority>('Normal');
  const [dueDate, setDueDate] = useState('2026-12-04');
  const [savingTask, setSavingTask] = useState(false);
  const [taskError, setTaskError] = useState<string | null>(null);

  // Room & Student Schedule Create / Edit Form
  const [showScheduleForm, setShowScheduleForm] = useState(false);
  const [editingCourseId, setEditingCourseId] = useState<string | null>(null);
  const [schedCode, setSchedCode] = useState('');
  const [schedTitle, setSchedTitle] = useState('');
  const [schedProgram, setSchedProgram] = useState<string>(COLLEGE_PROGRAMS[1]);
  const [schedBuilding, setSchedBuilding] = useState<string>(CAMPUS_BUILDINGS[0]);
  const [schedRoom, setSchedRoom] = useState<string>(BUILDING_ROOM_NUMBERS[0]);
  const [schedTeacherId, setSchedTeacherId] = useState('');
  const [schedInstructor, setSchedInstructor] = useState('');
  const [schedStudentIds, setSchedStudentIds] = useState<string[]>([]);
  const [schedDaySlots, setSchedDaySlots] = useState<DaySlotState>(() =>
    createDefaultDaySlots()
  );
  const [schedCapacity, setSchedCapacity] = useState(40);
  const [savingSchedule, setSavingSchedule] = useState(false);
  const [scheduleError, setScheduleError] = useState<string | null>(null);
  const [allowScheduleConflict, setAllowScheduleConflict] = useState(false);

  // Student & Staff Announcement Form
  const [showNoticeForm, setShowNoticeForm] = useState(false);
  const [noticeTitle, setNoticeTitle] = useState('');
  const [noticeBody, setNoticeBody] = useState('');
  const [noticeTarget, setNoticeTarget] = useState<AnnouncementTarget>('student');
  const [savingNotice, setSavingNotice] = useState(false);
  const [noticeError, setNoticeError] = useState<string | null>(null);

  // Student Scholarship Programs & Submissions
  const [scholarships, setScholarships] = useState<Scholarship[]>([]);
  const [scholarshipApplications, setScholarshipApplications] = useState<
    ScholarshipApplication[]
  >([]);
  const [showScholarshipForm, setShowScholarshipForm] = useState(false);
  const [editingScholarshipId, setEditingScholarshipId] = useState<string | null>(null);
  const [scholTitle, setScholTitle] = useState('');
  const [scholDescription, setScholDescription] = useState('');
  const [scholProgram, setScholProgram] = useState('All College Programs');
  const [scholBenefit, setScholBenefit] = useState('');
  const [scholDeadline, setScholDeadline] = useState('2026-12-20');
  const [scholStatus, setScholStatus] = useState<ScholarshipStatus>('open');
  const [scholRequirements, setScholRequirements] = useState<string[]>([
    'Certified True Copy of Grades',
    'Certificate of Enrollment',
    'Barangay Indigency or Income Proof',
  ]);
  const [savingScholarship, setSavingScholarship] = useState(false);
  const [scholarshipError, setScholarshipError] = useState<string | null>(null);
  const [reviewingApp, setReviewingApp] = useState<ScholarshipApplication | null>(null);
  const [reviewStatus, setReviewStatus] =
    useState<ScholarshipApplicationStatus>('under_review');
  const [reviewNoteInput, setReviewNoteInput] = useState('');
  const [savingReview, setSavingReview] = useState(false);

  useEffect(() => {
    if (!profile) return;

    if (isDemoSession) {
      const syncFromDemo = () => {
        const snap = getDemoStoreSnapshot();
        setAssignedTasks(snap.tasks.filter((t) => t.assigneeId === profile.uid));
        setCreatedTasks(snap.tasks.filter((t) => t.createdBy === profile.uid));
        setCourses(snap.courses.filter((c) => c.status === 'active'));
        setDirectoryUsers(snap.users.filter((u) => u.status === 'active'));
        setEnrollments(snap.enrollments.filter((e) => e.status !== 'dropped'));
        setAnnouncements(
          snap.announcements.filter((a) =>
            ['all', 'staff', 'student'].includes(a.targetRole)
          )
        );
        setScholarships(snap.scholarships);
        setScholarshipApplications(snap.scholarshipApplications);
        setLoading(false);
      };
      syncFromDemo();
      return subscribeDemoStore(syncFromDemo);
    }

    const unsubAssigned = onSnapshot(
      query(collection(db, 'staffTasks'), where('assigneeId', '==', profile.uid)),
      (snap) => {
        setAssignedTasks(snap.docs.map((d) => d.data() as StaffTask));
        setLoading(false);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'staffTasks')
    );

    const unsubCreated = onSnapshot(
      query(collection(db, 'staffTasks'), where('createdBy', '==', profile.uid)),
      (snap) => {
        setCreatedTasks(snap.docs.map((d) => d.data() as StaffTask));
        setLoading(false);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'staffTasks')
    );

    const unsubCourses = onSnapshot(
      query(collection(db, 'courses'), where('status', '==', 'active')),
      (snap) => {
        setCourses(snap.docs.map((d) => d.data() as Course));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'courses')
    );

    const unsubUsers = onSnapshot(
      collection(db, 'users'),
      (snap) => {
        setDirectoryUsers(
          snap.docs
            .map((d) => d.data() as UserProfile)
            .filter((u) => u.status === 'active')
        );
      },
      () => {
        // Non-demo staff accounts without directory list access keep empty directory safely
      }
    );

    const unsubEnrollments = onSnapshot(
      collection(db, 'enrollments'),
      (snap) => {
        setEnrollments(
          snap.docs
            .map((d) => d.data() as Enrollment)
            .filter((e) => e.status !== 'dropped')
        );
      },
      () => {
        // Non-demo staff accounts without enrollment list access keep empty enrollments safely
      }
    );

    const unsubNotices = onSnapshot(
      query(
        collection(db, 'announcements'),
        where('targetRole', 'in', ['all', 'staff', 'student'])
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
      collection(db, 'scholarshipApplications'),
      (snap) => {
        setScholarshipApplications(
          snap.docs.map((d) => d.data() as ScholarshipApplication)
        );
      },
      () => {
        // Keep empty list safely if restricted
      }
    );

    return () => {
      unsubAssigned();
      unsubCreated();
      unsubCourses();
      unsubUsers();
      unsubEnrollments();
      unsubNotices();
      unsubScholarships();
      unsubScholarshipApps();
    };
  }, [profile, isDemoSession]);

  const teacherUsers = useMemo(
    () => directoryUsers.filter((u) => u.accountType === 'teacher'),
    [directoryUsers]
  );

  const studentUsers = useMemo(
    () => directoryUsers.filter((u) => u.accountType === 'student'),
    [directoryUsers]
  );

  const tasks = useMemo(() => {
    const map = new Map<string, StaffTask>();
    for (const t of assignedTasks) map.set(t.id, t);
    for (const t of createdTasks) map.set(t.id, t);
    return Array.from(map.values());
  }, [assignedTasks, createdTasks]);

  const filteredTasks = useMemo(() => {
    return tasks.filter((t) => {
      const matchesStatus = statusFilter === 'all' || t.status === statusFilter;
      const q = searchTerm.trim().toLowerCase();
      const matchesSearch =
        !q ||
        t.title.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q);
      return matchesStatus && matchesSearch;
    });
  }, [tasks, statusFilter, searchTerm]);

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    setTaskError(null);

    const cleanTitle = sanitizeBoundedText(title, VALIDATION_LIMITS.TASK_TITLE_MAX);
    const cleanDue = sanitizeBoundedText(dueDate, VALIDATION_LIMITS.TASK_DUE_MAX);

    if (cleanTitle.length < VALIDATION_LIMITS.TASK_TITLE_MIN) {
      setTaskError('Task title must be at least 2 characters.');
      return;
    }
    if (cleanDue.length < VALIDATION_LIMITS.TASK_DUE_MIN) {
      setTaskError('Please specify a valid due date.');
      return;
    }

    const id = generateValidId('task');
    if (isDemoSession) {
      demoStoreActions.createTask({
        id,
        title: cleanTitle,
        category,
        priority,
        assigneeId: profile.uid,
        assigneeName: sanitizeBoundedText(
          profile.displayName,
          VALIDATION_LIMITS.DISPLAY_NAME_MAX
        ),
        createdBy: profile.uid,
        dueDate: cleanDue,
      });
      setTitle('');
      setShowTaskForm(false);
      return;
    }

    setSavingTask(true);
    try {
      await setDoc(doc(db, 'staffTasks', id), {
        id,
        title: cleanTitle,
        category,
        priority,
        status: 'open',
        assigneeId: profile.uid,
        assigneeName: sanitizeBoundedText(
          profile.displayName,
          VALIDATION_LIMITS.DISPLAY_NAME_MAX
        ),
        createdBy: profile.uid,
        dueDate: cleanDue,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setTitle('');
      setShowTaskForm(false);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `staffTasks/${id}`);
    } finally {
      setSavingTask(false);
    }
  };

  const handleUpdateTaskStatus = async (task: StaffTask, nextStatus: TaskStatus) => {
    if (task.status === 'resolved') return;
    if (isDemoSession) {
      demoStoreActions.updateTaskStatus(task.id, nextStatus);
      return;
    }
    try {
      await updateDoc(doc(db, 'staffTasks', task.id), {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `staffTasks/${task.id}`);
    }
  };

  const handleDeleteTask = async (taskId: string) => {
    if (isDemoSession) {
      demoStoreActions.deleteTask(taskId);
      return;
    }
    try {
      await deleteDoc(doc(db, 'staffTasks', taskId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `staffTasks/${taskId}`);
    }
  };

  const activeDays = useMemo(
    () => WEEKDAYS.filter((day) => schedDaySlots[day].length > 0),
    [schedDaySlots]
  );

  const activeDaySlots: DayTimeSlot[] = useMemo(
    () =>
      activeDays.flatMap((day) =>
        schedDaySlots[day].map((slot) => ({
          day,
          startMin: slot.startMin,
          endMin: slot.endMin,
        }))
      ),
    [activeDays, schedDaySlots]
  );

  const schedulePreviewText = useMemo(
    () => formatDayScheduleSlots(activeDaySlots),
    [activeDaySlots]
  );

  const scheduleConflicts = useMemo(
    () =>
      findCourseScheduleConflicts({
        courses,
        candidateSlots: activeDaySlots,
        room: formatBuildingRoom(schedBuilding, schedRoom),
        teacherId: schedTeacherId || undefined,
        excludeCourseId: editingCourseId,
      }),
    [
      courses,
      activeDaySlots,
      schedBuilding,
      schedRoom,
      schedTeacherId,
      editingCourseId,
    ]
  );

  useEffect(() => {
    setAllowScheduleConflict(false);
  }, [schedBuilding, schedRoom, schedTeacherId, activeDaySlots, editingCourseId]);

  const toggleSchedDay = (day: Weekday) => {
    setSchedDaySlots((prev) => {
      if (prev[day].length > 0) {
        return { ...prev, [day]: [] };
      }
      const firstActiveDay = WEEKDAYS.find((d) => prev[d].length > 0);
      const copiedSlots = firstActiveDay
        ? prev[firstActiveDay].map((s) => ({
            id: nextSlotId(),
            startMin: s.startMin,
            endMin: s.endMin,
          }))
        : [{ id: nextSlotId(), startMin: 510, endMin: 630 }];
      return {
        ...prev,
        [day]: copiedSlots,
      };
    });
  };

  const addTimeSlotToDay = (day: Weekday) => {
    setSchedDaySlots((prev) => {
      const existing = prev[day];
      const latestEnd = existing.reduce((max, s) => Math.max(max, s.endMin), 420);
      let defaultStart = latestEnd <= 780 ? 900 : Math.min(1110, latestEnd + 30);
      if (existing.some((s) => s.startMin === defaultStart) || defaultStart >= 1170) {
        defaultStart = 420;
      }
      const defaultEnd = Math.min(1170, defaultStart + 120);
      return {
        ...prev,
        [day]: [
          ...existing,
          { id: nextSlotId(), startMin: defaultStart, endMin: defaultEnd },
        ],
      };
    });
  };

  const removeTimeSlotFromDay = (day: Weekday, slotId: string) => {
    setSchedDaySlots((prev) => ({
      ...prev,
      [day]: prev[day].filter((s) => s.id !== slotId),
    }));
  };

  const updateDaySlotTime = (
    day: Weekday,
    slotId: string,
    field: 'startMin' | 'endMin',
    minutes: number
  ) => {
    setSchedDaySlots((prev) => ({
      ...prev,
      [day]: prev[day].map((slot) => {
        if (slot.id !== slotId) return slot;
        if (field === 'startMin') {
          const nextEnd =
            slot.endMin <= minutes ? Math.min(1170, minutes + 60) : slot.endMin;
          return { ...slot, startMin: minutes, endMin: nextEnd };
        }
        return { ...slot, endMin: minutes };
      }),
    }));
  };

  const applyTimeToAllSelectedDays = (sourceSlots: TimeRangeSlot[]) => {
    setSchedDaySlots((prev) => {
      const next = { ...prev };
      for (const day of WEEKDAYS) {
        if (next[day].length > 0) {
          next[day] = sourceSlots.map((s) => ({
            id: nextSlotId(),
            startMin: s.startMin,
            endMin: s.endMin,
          }));
        }
      }
      return next;
    });
  };

  const toggleSchedStudent = (studentUid: string) => {
    setSchedStudentIds((prev) =>
      prev.includes(studentUid)
        ? prev.filter((id) => id !== studentUid)
        : [...prev, studentUid]
    );
  };

  const openCreateScheduleForm = () => {
    const defaultTeacher = teacherUsers[0];
    setEditingCourseId(null);
    setSchedCode('');
    setSchedTitle('');
    setSchedProgram(COLLEGE_PROGRAMS[1]);
    setSchedBuilding(CAMPUS_BUILDINGS[0]);
    setSchedRoom(BUILDING_ROOM_NUMBERS[0]);
    setSchedTeacherId(defaultTeacher?.uid || '');
    setSchedInstructor(defaultTeacher?.displayName || '');
    setSchedStudentIds([]);
    setSchedDaySlots(createDefaultDaySlots(['Monday', 'Wednesday']));
    setSchedCapacity(40);
    setScheduleError(null);
    setAllowScheduleConflict(false);
    setShowScheduleForm(true);
  };

  const openEditScheduleForm = (course: Course) => {
    setEditingCourseId(course.id);
    setSchedCode(course.code);
    setSchedTitle(course.title);
    setSchedProgram(course.department);
    setSchedBuilding(parseBuildingFromRoom(course.room));
    setSchedRoom(parseRoomNumberFromRoom(course.room));
    const matchedTeacher = teacherUsers.find((t) => t.uid === course.teacherId);
    setSchedTeacherId(matchedTeacher ? matchedTeacher.uid : '');
    setSchedInstructor(course.teacherName);
    const assignedForCourse = enrollments
      .filter((e) => e.courseId === course.id && e.status !== 'dropped')
      .map((e) => e.studentId);
    setSchedStudentIds(assignedForCourse);

    const nextSlots = createDefaultDaySlots([]);
    const parsedEntries = parseScheduleEntries(course.schedule);
    if (parsedEntries.length > 0) {
      for (const entry of parsedEntries) {
        nextSlots[entry.day].push({
          id: nextSlotId(),
          startMin: Math.floor(entry.startMin / 30) * 30,
          endMin: Math.ceil(entry.endMin / 30) * 30,
        });
      }
      for (const day of WEEKDAYS) {
        nextSlots[day].sort((a, b) => a.startMin - b.startMin || a.endMin - b.endMin);
      }
    } else {
      const parsedDays = parseCourseDays(course.schedule);
      const parsedRange = parseScheduleTimeRange(course.schedule);
      const fallbackStart = parsedRange
        ? Math.floor(parsedRange.startMin / 30) * 30
        : 510;
      const fallbackEnd = parsedRange
        ? Math.ceil(parsedRange.endMin / 30) * 30
        : 630;
      const targetDays = parsedDays.length > 0 ? parsedDays : (['Monday'] as Weekday[]);
      for (const day of targetDays) {
        nextSlots[day] = [
          { id: nextSlotId(), startMin: fallbackStart, endMin: fallbackEnd },
        ];
      }
    }
    setSchedDaySlots(nextSlots);

    setSchedCapacity(course.capacity);
    setScheduleError(null);
    setAllowScheduleConflict(false);
    setShowScheduleForm(true);
  };

  const handleSaveSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    setScheduleError(null);

    if (activeDaySlots.length === 0) {
      setScheduleError('Select at least one day between Monday and Sunday.');
      return;
    }
    const invalidDay = activeDaySlots.find((slot) => slot.endMin <= slot.startMin);
    if (invalidDay) {
      setScheduleError(`${invalidDay.day}: End time must be after start time.`);
      return;
    }
    for (const day of activeDays) {
      const sorted = [...schedDaySlots[day]].sort(
        (a, b) => a.startMin - b.startMin || a.endMin - b.endMin
      );
      for (let i = 1; i < sorted.length; i++) {
        if (sorted[i].startMin < sorted[i - 1].endMin) {
          setScheduleError(`${day}: Time slots cannot overlap.`);
          return;
        }
      }
    }
    if (scheduleConflicts.length > 0 && !allowScheduleConflict) {
      setScheduleError(
        'Room or teacher schedule conflict detected. Adjust the schedule or confirm the override checkbox below.'
      );
      return;
    }

    const assignedTeacher = teacherUsers.find((t) => t.uid === schedTeacherId);
    const resolvedTeacherId = assignedTeacher?.uid || profile.uid;
    const resolvedTeacherName =
      assignedTeacher?.displayName || schedInstructor || 'CMDI Faculty';
    const demoTeacherPrivate = isDemoSession
      ? getDemoStoreSnapshot().privateDetails?.[resolvedTeacherId]
      : undefined;
    const isSafePhotoDataUrl = (val?: string): val is string =>
      typeof val === 'string' &&
      val.length > 0 &&
      val.length <= VALIDATION_LIMITS.PHOTO_DATA_URL_MAX &&
      /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(val);

    const teacherCardFields = {
      ...(assignedTeacher?.teacherInfo
        ? {
            teacherInfo: sanitizeBoundedText(
              assignedTeacher.teacherInfo,
              VALIDATION_LIMITS.TEACHER_INFO_MAX
            ),
          }
        : {}),
      ...(isSafePhotoDataUrl(assignedTeacher?.photoDataUrl)
        ? { teacherPhoto: assignedTeacher.photoDataUrl }
        : {}),
      ...(demoTeacherPrivate?.personalGmail
        ? { teacherGmail: demoTeacherPrivate.personalGmail }
        : {}),
      ...(demoTeacherPrivate?.contactNumber
        ? { teacherContact: demoTeacherPrivate.contactNumber }
        : {}),
    };

    const cleanCode = sanitizeBoundedText(
      schedCode.toUpperCase(),
      VALIDATION_LIMITS.COURSE_CODE_MAX
    );
    const cleanTitle = sanitizeBoundedText(
      schedTitle,
      VALIDATION_LIMITS.COURSE_TITLE_MAX
    );
    const cleanDept = sanitizeBoundedText(
      schedProgram || COLLEGE_PROGRAMS[1],
      VALIDATION_LIMITS.COURSE_DEPT_MAX
    );
    const cleanRoom = formatBuildingRoom(schedBuilding, schedRoom);
    const cleanInstructor = sanitizeBoundedText(
      resolvedTeacherName,
      VALIDATION_LIMITS.DISPLAY_NAME_MAX
    );
    const cleanSchedule = sanitizeBoundedText(
      formatDayScheduleSlots(activeDaySlots),
      VALIDATION_LIMITS.COURSE_SCHEDULE_MAX
    );
    const clampedCap = Math.max(
      VALIDATION_LIMITS.COURSE_CAPACITY_MIN,
      Math.min(
        VALIDATION_LIMITS.COURSE_CAPACITY_MAX,
        Math.round(Number(schedCapacity) || 40)
      )
    );

    if (cleanCode.length < VALIDATION_LIMITS.COURSE_CODE_MIN) {
      setScheduleError('Subject code must be at least 2 characters.');
      return;
    }
    if (cleanTitle.length < VALIDATION_LIMITS.COURSE_TITLE_MIN) {
      setScheduleError('Subject name must be at least 2 characters.');
      return;
    }

    const selectedStudents = studentUsers.filter((s) =>
      schedStudentIds.includes(s.uid)
    );

    if (editingCourseId) {
      if (isDemoSession) {
        demoStoreActions.updateCourse(editingCourseId, {
          code: cleanCode,
          title: cleanTitle,
          department: cleanDept,
          room: cleanRoom,
          schedule: cleanSchedule,
          teacherId: resolvedTeacherId,
          teacherName: cleanInstructor,
          ...teacherCardFields,
          capacity: clampedCap,
        });
        demoStoreActions.setCourseAssignments(
          {
            id: editingCourseId,
            code: cleanCode,
            title: cleanTitle,
            department: cleanDept,
            room: cleanRoom,
            schedule: cleanSchedule,
            teacherId: resolvedTeacherId,
            teacherName: cleanInstructor,
            ...teacherCardFields,
            capacity: clampedCap,
            status: 'active',
          },
          selectedStudents
        );
        setShowScheduleForm(false);
        setEditingCourseId(null);
        return;
      }

      setSavingSchedule(true);
      try {
        const batch = writeBatch(db);
        batch.update(doc(db, 'courses', editingCourseId), {
          code: cleanCode,
          title: cleanTitle,
          department: cleanDept,
          room: cleanRoom,
          schedule: cleanSchedule,
          teacherId: resolvedTeacherId,
          teacherName: cleanInstructor,
          ...teacherCardFields,
          capacity: clampedCap,
          updatedAt: serverTimestamp(),
        });

        const existingCourseEnrollments = enrollments.filter(
          (enr) => enr.courseId === editingCourseId
        );
        const existingByStudentId = new Map(
          existingCourseEnrollments.map((enr) => [enr.studentId, enr])
        );
        const selectedSet = new Set(selectedStudents.map((s) => s.uid));

        for (const student of selectedStudents) {
          const existingEnr = existingByStudentId.get(student.uid);
          if (existingEnr) {
            batch.update(doc(db, 'enrollments', existingEnr.id), {
              courseCode: cleanCode,
              courseTitle: cleanTitle,
              teacherId: resolvedTeacherId,
              status: existingEnr.status === 'dropped' ? 'enrolled' : existingEnr.status,
              updatedAt: serverTimestamp(),
            });
          } else {
            const enrollmentId = `${editingCourseId}_${student.uid}`.slice(
              0,
              VALIDATION_LIMITS.ID_MAX
            );
            batch.set(doc(db, 'enrollments', enrollmentId), {
              id: enrollmentId,
              courseId: editingCourseId,
              courseCode: cleanCode,
              courseTitle: cleanTitle,
              studentId: student.uid,
              studentName: sanitizeBoundedText(
                student.displayName,
                VALIDATION_LIMITS.DISPLAY_NAME_MAX
              ),
              studentDepartment: sanitizeBoundedText(
                student.department,
                VALIDATION_LIMITS.DEPARTMENT_MAX
              ),
              ...(student.studentInfo !== undefined
                ? {
                    studentInfo: sanitizeBoundedText(
                      student.studentInfo,
                      VALIDATION_LIMITS.STUDENT_INFO_MAX
                    ),
                  }
                : {}),
              ...(isSafePhotoDataUrl(student.photoDataUrl)
                ? { studentPhoto: student.photoDataUrl }
                : {}),
              teacherId: resolvedTeacherId,
              grade: 'In Progress',
              attendancePct: 100,
              status: 'enrolled',
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
        }

        for (const enr of existingCourseEnrollments) {
          if (!selectedSet.has(enr.studentId)) {
            batch.delete(doc(db, 'enrollments', enr.id));
          }
        }

        await batch.commit();
        setShowScheduleForm(false);
        setEditingCourseId(null);
      } catch (err) {
        setScheduleError(
          err instanceof Error
            ? `Failed to update schedule: ${err.message}`
            : 'Failed to update schedule.'
        );
        handleFirestoreError(err, OperationType.UPDATE, `courses/${editingCourseId}`);
      } finally {
        setSavingSchedule(false);
      }
      return;
    }

    const id = generateValidId('course');
    if (isDemoSession) {
      demoStoreActions.createCourse({
        id,
        code: cleanCode,
        title: cleanTitle,
        department: cleanDept,
        room: cleanRoom,
        schedule: cleanSchedule,
        teacherId: resolvedTeacherId,
        teacherName: cleanInstructor,
        ...teacherCardFields,
        capacity: clampedCap,
      });
      if (selectedStudents.length > 0) {
        demoStoreActions.setCourseAssignments(
          {
            id,
            code: cleanCode,
            title: cleanTitle,
            department: cleanDept,
            room: cleanRoom,
            schedule: cleanSchedule,
            teacherId: resolvedTeacherId,
            teacherName: cleanInstructor,
            ...teacherCardFields,
            capacity: clampedCap,
            status: 'active',
          },
          selectedStudents
        );
      }
      setShowScheduleForm(false);
      return;
    }

    setSavingSchedule(true);
    try {
      const batch = writeBatch(db);
      batch.set(doc(db, 'courses', id), {
        id,
        code: cleanCode,
        title: cleanTitle,
        department: cleanDept,
        room: cleanRoom,
        schedule: cleanSchedule,
        teacherId: resolvedTeacherId,
        teacherName: cleanInstructor,
        ...teacherCardFields,
        capacity: clampedCap,
        status: 'active',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      for (const student of selectedStudents) {
        const enrollmentId = `${id}_${student.uid}`.slice(
          0,
          VALIDATION_LIMITS.ID_MAX
        );
        batch.set(doc(db, 'enrollments', enrollmentId), {
          id: enrollmentId,
          courseId: id,
          courseCode: cleanCode,
          courseTitle: cleanTitle,
          studentId: student.uid,
          studentName: sanitizeBoundedText(
            student.displayName,
            VALIDATION_LIMITS.DISPLAY_NAME_MAX
          ),
          studentDepartment: sanitizeBoundedText(
            student.department,
            VALIDATION_LIMITS.DEPARTMENT_MAX
          ),
          ...(student.studentInfo !== undefined
            ? {
                studentInfo: sanitizeBoundedText(
                  student.studentInfo,
                  VALIDATION_LIMITS.STUDENT_INFO_MAX
                ),
              }
            : {}),
          ...(isSafePhotoDataUrl(student.photoDataUrl)
            ? { studentPhoto: student.photoDataUrl }
            : {}),
          teacherId: resolvedTeacherId,
          grade: 'In Progress',
          attendancePct: 100,
          status: 'enrolled',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
      setShowScheduleForm(false);
    } catch (err) {
      setScheduleError(
        err instanceof Error
          ? `Failed to publish schedule: ${err.message}`
          : 'Failed to publish schedule.'
      );
      handleFirestoreError(err, OperationType.CREATE, `courses/${id}`);
    } finally {
      setSavingSchedule(false);
    }
  };

  const handleDeleteSchedule = async (courseId: string) => {
    if (isDemoSession) {
      demoStoreActions.deleteCourse(courseId);
      return;
    }
    try {
      await deleteDoc(doc(db, 'courses', courseId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `courses/${courseId}`);
    }
  };

  const handleCreateAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    setNoticeError(null);

    const cleanTitle = sanitizeBoundedText(
      noticeTitle,
      VALIDATION_LIMITS.ANNOUNCEMENT_TITLE_MAX
    );
    const cleanBody = sanitizeBoundedText(
      noticeBody,
      VALIDATION_LIMITS.ANNOUNCEMENT_BODY_MAX
    );

    if (cleanTitle.length < VALIDATION_LIMITS.ANNOUNCEMENT_TITLE_MIN) {
      setNoticeError('Announcement headline must be at least 2 characters.');
      return;
    }
    if (cleanBody.length < VALIDATION_LIMITS.ANNOUNCEMENT_BODY_MIN) {
      setNoticeError('Announcement message must be at least 2 characters.');
      return;
    }

    const id = generateValidId('notice');
    if (isDemoSession) {
      demoStoreActions.createAnnouncement({
        id,
        title: cleanTitle,
        body: cleanBody,
        targetRole: noticeTarget,
        authorId: profile.uid,
        authorName: sanitizeBoundedText(
          profile.displayName,
          VALIDATION_LIMITS.DISPLAY_NAME_MAX
        ),
        authorRole: profile.accountType,
      });
      setNoticeTitle('');
      setNoticeBody('');
      setNoticeTarget('student');
      setShowNoticeForm(false);
      return;
    }

    setSavingNotice(true);
    try {
      await setDoc(doc(db, 'announcements', id), {
        id,
        title: cleanTitle,
        body: cleanBody,
        targetRole: noticeTarget,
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
      setNoticeTarget('student');
      setShowNoticeForm(false);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `announcements/${id}`);
    } finally {
      setSavingNotice(false);
    }
  };

  const handleDeleteAnnouncement = async (id: string) => {
    if (isDemoSession) {
      demoStoreActions.deleteAnnouncement(id);
      return;
    }
    try {
      await deleteDoc(doc(db, 'announcements', id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `announcements/${id}`);
    }
  };

  const openCreateScholarshipForm = () => {
    setEditingScholarshipId(null);
    setScholTitle('');
    setScholDescription('');
    setScholProgram('All College Programs');
    setScholBenefit('');
    setScholDeadline('2026-12-20');
    setScholStatus('open');
    setScholRequirements([
      'Certified True Copy of Grades',
      'Certificate of Enrollment',
      'Barangay Indigency or Income Proof',
    ]);
    setScholarshipError(null);
    setShowScholarshipForm(true);
  };

  const openEditScholarshipForm = (schol: Scholarship) => {
    setEditingScholarshipId(schol.id);
    setScholTitle(schol.title);
    setScholDescription(schol.description);
    setScholProgram(schol.program);
    setScholBenefit(schol.benefit);
    setScholDeadline(schol.deadline);
    setScholStatus(schol.status);
    setScholRequirements(
      schol.requirements.length > 0
        ? schol.requirements
        : ['Certified True Copy of Grades']
    );
    setScholarshipError(null);
    setShowScholarshipForm(true);
  };

  const handleSaveScholarship = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    setScholarshipError(null);

    const cleanTitle = sanitizeBoundedText(
      scholTitle,
      VALIDATION_LIMITS.SCHOLARSHIP_TITLE_MAX
    );
    const cleanDesc = sanitizeBoundedText(
      scholDescription,
      VALIDATION_LIMITS.SCHOLARSHIP_DESC_MAX
    );
    const cleanProgram = sanitizeBoundedText(
      scholProgram || 'All College Programs',
      VALIDATION_LIMITS.SCHOLARSHIP_PROGRAM_MAX
    );
    const cleanBenefit = sanitizeBoundedText(
      scholBenefit,
      VALIDATION_LIMITS.SCHOLARSHIP_BENEFIT_MAX
    );
    const cleanDeadline = sanitizeBoundedText(
      scholDeadline,
      VALIDATION_LIMITS.SCHOLARSHIP_DEADLINE_MAX
    );
    const cleanReqs = scholRequirements
      .map((r) => sanitizeBoundedText(r, VALIDATION_LIMITS.SCHOLARSHIP_REQ_MAX))
      .filter((r) => r.length >= VALIDATION_LIMITS.SCHOLARSHIP_REQ_MIN)
      .slice(0, VALIDATION_LIMITS.SCHOLARSHIP_REQ_COUNT_MAX);

    if (cleanTitle.length < VALIDATION_LIMITS.SCHOLARSHIP_TITLE_MIN) {
      setScholarshipError('Scholarship title must be at least 2 characters.');
      return;
    }
    if (cleanDesc.length < VALIDATION_LIMITS.SCHOLARSHIP_DESC_MIN) {
      setScholarshipError('Scholarship description must be at least 2 characters.');
      return;
    }
    if (cleanBenefit.length < VALIDATION_LIMITS.SCHOLARSHIP_BENEFIT_MIN) {
      setScholarshipError('Benefit / grant details must be at least 2 characters.');
      return;
    }
    if (cleanDeadline.length < VALIDATION_LIMITS.SCHOLARSHIP_DEADLINE_MIN) {
      setScholarshipError('Please provide a valid application deadline.');
      return;
    }
    if (cleanReqs.length === 0) {
      setScholarshipError('Add at least one student requirement document.');
      return;
    }

    if (editingScholarshipId) {
      if (isDemoSession) {
        demoStoreActions.updateScholarship(editingScholarshipId, {
          title: cleanTitle,
          description: cleanDesc,
          program: cleanProgram,
          benefit: cleanBenefit,
          deadline: cleanDeadline,
          requirements: cleanReqs,
          status: scholStatus,
        });
        setShowScholarshipForm(false);
        setEditingScholarshipId(null);
        return;
      }

      setSavingScholarship(true);
      try {
        await updateDoc(doc(db, 'scholarships', editingScholarshipId), {
          title: cleanTitle,
          description: cleanDesc,
          program: cleanProgram,
          benefit: cleanBenefit,
          deadline: cleanDeadline,
          requirements: cleanReqs,
          status: scholStatus,
          updatedAt: serverTimestamp(),
        });
        setShowScholarshipForm(false);
        setEditingScholarshipId(null);
      } catch (err) {
        handleFirestoreError(
          err,
          OperationType.UPDATE,
          `scholarships/${editingScholarshipId}`
        );
      } finally {
        setSavingScholarship(false);
      }
      return;
    }

    const id = generateValidId('schol');
    const cleanCreatorName = sanitizeBoundedText(
      profile.displayName,
      VALIDATION_LIMITS.DISPLAY_NAME_MAX
    );

    if (isDemoSession) {
      demoStoreActions.createScholarship({
        id,
        title: cleanTitle,
        description: cleanDesc,
        program: cleanProgram,
        benefit: cleanBenefit,
        deadline: cleanDeadline,
        requirements: cleanReqs,
        status: scholStatus,
        createdBy: profile.uid,
        createdByName: cleanCreatorName,
      });
      setShowScholarshipForm(false);
      return;
    }

    setSavingScholarship(true);
    try {
      await setDoc(doc(db, 'scholarships', id), {
        id,
        title: cleanTitle,
        description: cleanDesc,
        program: cleanProgram,
        benefit: cleanBenefit,
        deadline: cleanDeadline,
        requirements: cleanReqs,
        status: scholStatus,
        createdBy: profile.uid,
        createdByName: cleanCreatorName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setShowScholarshipForm(false);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `scholarships/${id}`);
    } finally {
      setSavingScholarship(false);
    }
  };

  const handleToggleScholarshipStatus = async (schol: Scholarship) => {
    const nextStatus: ScholarshipStatus = schol.status === 'open' ? 'closed' : 'open';
    if (isDemoSession) {
      demoStoreActions.updateScholarship(schol.id, {
        title: schol.title,
        description: schol.description,
        program: schol.program,
        benefit: schol.benefit,
        deadline: schol.deadline,
        requirements: schol.requirements,
        status: nextStatus,
      });
      return;
    }
    try {
      await updateDoc(doc(db, 'scholarships', schol.id), {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `scholarships/${schol.id}`);
    }
  };

  const handleDeleteScholarship = async (scholarshipId: string) => {
    if (isDemoSession) {
      demoStoreActions.deleteScholarship(scholarshipId);
      return;
    }
    try {
      await deleteDoc(doc(db, 'scholarships', scholarshipId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `scholarships/${scholarshipId}`);
    }
  };

  const openReviewModal = (app: ScholarshipApplication) => {
    setReviewingApp(app);
    setReviewStatus(app.status === 'submitted' ? 'under_review' : app.status);
    setReviewNoteInput(app.reviewNote || '');
  };

  const handleSaveApplicationReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || !reviewingApp) return;

    const cleanReviewNote = sanitizeBoundedText(
      reviewNoteInput,
      VALIDATION_LIMITS.SCHOLARSHIP_NOTES_MAX
    );
    const reviewerName = sanitizeBoundedText(
      profile.displayName,
      VALIDATION_LIMITS.DISPLAY_NAME_MAX
    );

    if (isDemoSession) {
      demoStoreActions.reviewScholarshipApplication(reviewingApp.id, {
        status: reviewStatus,
        reviewNote: cleanReviewNote,
        reviewedBy: reviewerName,
      });
      setReviewingApp(null);
      return;
    }

    setSavingReview(true);
    try {
      await updateDoc(doc(db, 'scholarshipApplications', reviewingApp.id), {
        status: reviewStatus,
        reviewNote: cleanReviewNote,
        reviewedBy: reviewerName,
        updatedAt: serverTimestamp(),
      });
      setReviewingApp(null);
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.UPDATE,
        `scholarshipApplications/${reviewingApp.id}`
      );
    } finally {
      setSavingReview(false);
    }
  };

  const openTaskTotal = tasks.filter((t) => t.status !== 'resolved').length;
  const pendingScholarshipCount = scholarshipApplications.filter(
    (a) => a.status === 'submitted' || a.status === 'under_review'
  ).length;

  const navSections = useMemo(
    () =>
      NAV_SECTIONS.map((s) =>
        s.id === 'overview'
          ? { ...s, badge: openTaskTotal }
          : s.id === 'scholarships'
          ? { ...s, badge: pendingScholarshipCount }
          : s
      ),
    [openTaskTotal, pendingScholarshipCount]
  );

  if (!profile) return null;

  const openCount = tasks.filter((t) => t.status === 'open').length;
  const inProgressCount = tasks.filter((t) => t.status === 'in_progress').length;
  const resolvedCount = tasks.filter((t) => t.status === 'resolved').length;
  const urgentCount = tasks.filter(
    (t) => t.priority === 'Urgent' && t.status !== 'resolved'
  ).length;

  return (
    <DashboardShell
      sections={navSections}
      activeSection={activeSection}
      onSelectSection={setActiveSection}
      primaryAction={{
        label: 'Log Operations Task',
        onClick: () => {
          setActiveSection('overview');
          setShowTaskForm(true);
        },
      }}
    >
      <div className="mb-8 flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold text-slate-900">
            Campus Operations & Staff Desk
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            {profile.displayName} · {profile.department}
          </p>
        </div>
      </div>

      {/* KPI Strip */}
      <section aria-label="Operations metrics" className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        <div className="portal-surface rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Open Requests</p>
          <p className="font-mono-tabular text-2xl font-semibold text-slate-900 mt-2">
            {loading ? '—' : openCount}
          </p>
          <p className="text-xs text-slate-500 mt-1">Awaiting action</p>
        </div>
        <div className="portal-surface rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">In Progress</p>
          <p className="font-mono-tabular text-2xl font-semibold text-amber-700 mt-2">
            {loading ? '—' : inProgressCount}
          </p>
          <p className="text-xs text-slate-500 mt-1">Active work orders</p>
        </div>
        <div className="portal-surface rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Resolved</p>
          <p className="font-mono-tabular text-2xl font-semibold text-emerald-700 mt-2">
            {loading ? '—' : resolvedCount}
          </p>
          <p className="text-xs text-slate-500 mt-1">Completed tasks</p>
        </div>
        <div className="portal-surface rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Urgent Open</p>
          <p className="font-mono-tabular text-2xl font-semibold text-rose-700 mt-2">
            {loading ? '—' : urgentCount}
          </p>
          <p className="text-xs text-slate-500 mt-1">Priority items</p>
        </div>
      </section>

      {activeSection === 'overview' && (
        <section className="bg-white border border-slate-200 rounded-xl">
          <div className="px-6 py-4 border-b border-slate-200 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <div className="flex items-center gap-2">
              <ClipboardCheck className="w-4 h-4 text-slate-500" />
              <h2 className="font-display text-base font-semibold text-slate-900">
                Work Orders & Registrar Queue
              </h2>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Filter tasks..."
                  aria-label="Filter tasks"
                  className="pl-9 pr-3 py-1.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800"
                />
              </div>
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                {(['all', 'open', 'in_progress', 'resolved'] as const).map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setStatusFilter(s)}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                      statusFilter === s
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {s === 'all'
                      ? 'All'
                      : s === 'in_progress'
                      ? 'In Progress'
                      : s === 'open'
                      ? 'Open'
                      : 'Resolved'}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setShowTaskForm((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                {showTaskForm ? 'Close' : 'Add Task'}
              </button>
            </div>
          </div>

          {showTaskForm && (
            <form
              onSubmit={handleCreateTask}
              className="p-6 border-b border-slate-200 bg-slate-50/70 space-y-4"
            >
              <div className="grid sm:grid-cols-4 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Task Description
                  </label>
                  <input
                    type="text"
                    required
                    minLength={VALIDATION_LIMITS.TASK_TITLE_MIN}
                    maxLength={VALIDATION_LIMITS.TASK_TITLE_MAX}
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Prepare North Hall AV equipment for orientation"
                    className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Category
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as TaskCategory)}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800"
                  >
                    <option value="Facilities">Facilities</option>
                    <option value="Admissions">Admissions</option>
                    <option value="IT Support">IT Support</option>
                    <option value="Registrar">Registrar</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Priority
                  </label>
                  <select
                    value={priority}
                    onChange={(e) => setPriority(e.target.value as TaskPriority)}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800"
                  >
                    <option value="Low">Low</option>
                    <option value="Normal">Normal</option>
                    <option value="High">High</option>
                    <option value="Urgent">Urgent</option>
                  </select>
                </div>
              </div>
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div className="w-48">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Target Date
                  </label>
                  <input
                    type="date"
                    required
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800"
                  />
                </div>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setShowTaskForm(false)}
                    className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingTask}
                    className="px-4 py-2 text-xs font-medium text-white bg-blue-800 rounded-lg hover:bg-blue-900 disabled:opacity-60"
                  >
                    {savingTask ? 'Saving...' : 'Create Task'}
                  </button>
                </div>
              </div>
              {taskError && <p className="text-xs text-red-700">{taskError}</p>}
            </form>
          )}

          {loading ? (
            <div className="p-6 space-y-3">
              <div className="h-10 bg-slate-100 rounded animate-pulse" />
              <div className="h-10 bg-slate-100 rounded animate-pulse" />
            </div>
          ) : filteredTasks.length === 0 ? (
            <div className="p-10 text-center">
              <p className="text-sm font-medium text-slate-900">
                No tasks in your operations queue
              </p>
              <p className="text-xs text-slate-500 mt-1 mb-4">
                Log your first facilities, registrar, or admissions task to start tracking progress.
              </p>
              <button
                type="button"
                onClick={() => setShowTaskForm(true)}
                className="px-4 py-2 text-xs font-medium text-white bg-blue-800 rounded-lg hover:bg-blue-900"
              >
                Log First Task
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-medium text-slate-500 bg-slate-50/70">
                    <th className="py-3 px-6">Task</th>
                    <th className="py-3 px-4">Category</th>
                    <th className="py-3 px-4">Priority</th>
                    <th className="py-3 px-4">Due Date</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-6 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {filteredTasks.map((t) => {
                    const isResolved = t.status === 'resolved';
                    return (
                      <tr key={t.id} className="hover:bg-slate-50/80">
                        <td className="py-3 px-6 font-medium text-slate-900">
                          {t.title}
                        </td>
                        <td className="py-3 px-4 text-slate-600">{t.category}</td>
                        <td className="py-3 px-4">
                          <span
                            className={`text-xs font-medium ${
                              t.priority === 'Urgent'
                                ? 'text-red-700'
                                : t.priority === 'High'
                                ? 'text-amber-700'
                                : 'text-slate-600'
                            }`}
                          >
                            {t.priority}
                          </span>
                        </td>
                        <td className="py-3 px-4 font-mono-tabular text-xs text-slate-600">
                          {t.dueDate}
                        </td>
                        <td className="py-3 px-4">
                          {isResolved ? (
                            <span className="text-xs font-medium text-emerald-700">
                              Resolved
                            </span>
                          ) : (
                            <select
                              aria-label={`Status for ${t.title}`}
                              value={t.status}
                              onChange={(e) =>
                                handleUpdateTaskStatus(t, e.target.value as TaskStatus)
                              }
                              className="text-xs font-medium text-slate-800 bg-white border border-slate-300 rounded-md px-2 py-1 focus:outline-none focus:ring-2 focus:ring-blue-800"
                            >
                              <option value="open">Open</option>
                              <option value="in_progress">In Progress</option>
                              <option value="resolved">Resolved</option>
                            </select>
                          )}
                        </td>
                        <td className="py-3 px-6 text-right">
                          {t.createdBy === profile.uid && (
                            <button
                              type="button"
                              onClick={() => handleDeleteTask(t.id)}
                              aria-label={`Delete task ${t.title}`}
                              className="p-1.5 text-slate-400 hover:text-red-700 transition-colors"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {activeSection === 'schedule' && (
        <div className="space-y-6">
          <WeeklyScheduleBoard
            courses={courses}
            title="Campus Room & Student Schedule (Monday – Sunday)"
            subtitle="Active room assignments across 5 Campus Buildings (15 Rooms each)"
          />
          <section className="bg-white border border-slate-200 rounded-xl">
            <div className="px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div>
                <h2 className="font-display text-base font-semibold text-slate-900">
                  Student Room & Class Schedule Manager
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Create room schedules across Building 1–5 (Room 1–15) or edit student class days and times
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (showScheduleForm) {
                    setShowScheduleForm(false);
                    setEditingCourseId(null);
                  } else {
                    openCreateScheduleForm();
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-blue-800 hover:bg-blue-900 rounded-lg whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                {showScheduleForm ? 'Close Form' : 'Create Room Schedule'}
              </button>
            </div>

            {showScheduleForm && (
              <form
                onSubmit={handleSaveSchedule}
                className="p-6 border-b border-slate-200 bg-slate-50/70 space-y-4"
              >
                <p className="text-xs font-semibold text-slate-800">
                  {editingCourseId
                    ? 'Edit Student Schedule, Room & Time'
                    : 'Create New Room Schedule for Students'}
                </p>

                <div className="grid sm:grid-cols-4 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Subject Code
                    </label>
                    <input
                      type="text"
                      required
                      minLength={VALIDATION_LIMITS.COURSE_CODE_MIN}
                      maxLength={VALIDATION_LIMITS.COURSE_CODE_MAX}
                      value={schedCode}
                      onChange={(e) => setSchedCode(e.target.value)}
                      placeholder="GE 216"
                      className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Subject / Course Name
                    </label>
                    <input
                      type="text"
                      required
                      minLength={VALIDATION_LIMITS.COURSE_TITLE_MIN}
                      maxLength={VALIDATION_LIMITS.COURSE_TITLE_MAX}
                      value={schedTitle}
                      onChange={(e) => setSchedTitle(e.target.value)}
                      placeholder="Purposive Communication"
                      className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Seat Capacity
                    </label>
                    <input
                      type="number"
                      required
                      min={VALIDATION_LIMITS.COURSE_CAPACITY_MIN}
                      max={VALIDATION_LIMITS.COURSE_CAPACITY_MAX}
                      value={schedCapacity}
                      onChange={(e) => setSchedCapacity(Number(e.target.value))}
                      className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800"
                    />
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      College Program / Course
                    </label>
                    <input
                      type="text"
                      list="staff-college-programs-list"
                      required
                      minLength={VALIDATION_LIMITS.COURSE_DEPT_MIN}
                      maxLength={VALIDATION_LIMITS.COURSE_DEPT_MAX}
                      value={schedProgram}
                      onChange={(e) => setSchedProgram(e.target.value)}
                      placeholder="BSIS - BS in Information Systems"
                      className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800"
                    />
                    <datalist id="staff-college-programs-list">
                      {COLLEGE_PROGRAMS.map((prog) => (
                        <option key={prog} value={prog} />
                      ))}
                    </datalist>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Building (1 – 5)
                    </label>
                    <select
                      aria-label="Campus building"
                      value={schedBuilding}
                      onChange={(e) => setSchedBuilding(e.target.value)}
                      className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800"
                    >
                      {CAMPUS_BUILDINGS.map((b) => (
                        <option key={b} value={b}>
                          {b}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Room (1 – 15)
                    </label>
                    <select
                      aria-label="Building room"
                      value={schedRoom}
                      onChange={(e) => setSchedRoom(e.target.value)}
                      className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800"
                    >
                      {BUILDING_ROOM_NUMBERS.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Assign Teacher
                    </label>
                    {teacherUsers.length > 0 ? (
                      <select
                        aria-label="Assign teacher"
                        value={schedTeacherId}
                        onChange={(e) => {
                          const nextId = e.target.value;
                          setSchedTeacherId(nextId);
                          const matched = teacherUsers.find((t) => t.uid === nextId);
                          if (matched) setSchedInstructor(matched.displayName);
                        }}
                        className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800"
                      >
                        <option value="">Select Teacher...</option>
                        {teacherUsers.map((t) => (
                          <option key={t.uid} value={t.uid}>
                            {t.displayName}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        type="text"
                        maxLength={VALIDATION_LIMITS.DISPLAY_NAME_MAX}
                        value={schedInstructor}
                        onChange={(e) => setSchedInstructor(e.target.value)}
                        placeholder="Instructor name (or TBA)"
                        className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800"
                      />
                    )}
                  </div>
                </div>

                <div>
                  <p className="block text-xs font-medium text-slate-700 mb-2">
                    Class Days & Per-Day Time Schedule (Monday – Sunday)
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {WEEKDAYS.map((day) => {
                      const active = schedDaySlots[day].length > 0;
                      return (
                        <button
                          key={day}
                          type="button"
                          onClick={() => toggleSchedDay(day)}
                          className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                            active
                              ? 'bg-blue-800 text-white border-blue-800'
                              : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                          }`}
                        >
                          {WEEKDAY_SHORT[day]}
                        </button>
                      );
                    })}
                  </div>

                  {activeDays.length === 0 ? (
                    <p className="mt-3 text-xs text-slate-500 bg-white border border-slate-200 rounded-lg px-3.5 py-2.5">
                      Select one or more class days above to assign start and end times for each day.
                    </p>
                  ) : (
                    <div className="mt-3 bg-white border border-slate-200 rounded-lg divide-y divide-slate-100">
                      {activeDays.map((day, dayIndex) => {
                        const daySlots = schedDaySlots[day];
                        return (
                          <div
                            key={day}
                            className="px-3.5 py-3 flex flex-col lg:flex-row lg:items-start gap-3 lg:gap-4"
                          >
                            <div className="w-28 shrink-0 pt-1">
                              <span className="text-xs font-semibold text-slate-900">
                                {day}
                              </span>
                            </div>

                            <div className="flex-1 space-y-2.5">
                              {daySlots.map((slot, slotIdx) => (
                                <div
                                  key={slot.id}
                                  className="flex flex-wrap items-end gap-2.5"
                                >
                                  <div className="grid grid-cols-2 gap-2.5 flex-1 max-w-md">
                                    <div>
                                      {slotIdx === 0 && (
                                        <label className="block text-[11px] font-medium text-slate-500 mb-1">
                                          Start Time
                                        </label>
                                      )}
                                      <select
                                        aria-label={`${day} start time ${slotIdx + 1}`}
                                        value={slot.startMin}
                                        onChange={(e) =>
                                          updateDaySlotTime(
                                            day,
                                            slot.id,
                                            'startMin',
                                            Number(e.target.value)
                                          )
                                        }
                                        className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800 font-mono-tabular"
                                      >
                                        {TIME_PICKER_OPTIONS.slice(0, -1).map((opt) => (
                                          <option key={opt.minutes} value={opt.minutes}>
                                            {opt.label}
                                          </option>
                                        ))}
                                      </select>
                                    </div>
                                    <div>
                                      {slotIdx === 0 && (
                                        <label className="block text-[11px] font-medium text-slate-500 mb-1">
                                          End Time
                                        </label>
                                      )}
                                      <select
                                        aria-label={`${day} end time ${slotIdx + 1}`}
                                        value={slot.endMin}
                                        onChange={(e) =>
                                          updateDaySlotTime(
                                            day,
                                            slot.id,
                                            'endMin',
                                            Number(e.target.value)
                                          )
                                        }
                                        className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800 font-mono-tabular"
                                      >
                                        {TIME_PICKER_OPTIONS.filter(
                                          (opt) => opt.minutes > slot.startMin
                                        ).map((opt) => (
                                          <option key={opt.minutes} value={opt.minutes}>
                                            {opt.label}
                                          </option>
                                        ))}
                                      </select>
                                    </div>
                                  </div>

                                  {daySlots.length > 1 && (
                                    <button
                                      type="button"
                                      onClick={() => removeTimeSlotFromDay(day, slot.id)}
                                      aria-label={`Remove time slot ${slotIdx + 1} from ${day}`}
                                      className="px-2 py-1.5 text-xs font-medium text-slate-500 hover:text-red-700 whitespace-nowrap"
                                    >
                                      Remove time
                                    </button>
                                  )}
                                </div>
                              ))}
                            </div>

                            <div className="lg:ml-auto lg:pt-5 flex flex-wrap items-center gap-3 shrink-0">
                              <button
                                type="button"
                                onClick={() => addTimeSlotToDay(day)}
                                className="inline-flex items-center gap-1 text-xs font-medium text-blue-800 hover:underline whitespace-nowrap"
                              >
                                <Plus className="w-3.5 h-3.5" />
                                Add Time
                              </button>
                              {dayIndex === 0 && activeDays.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() => applyTimeToAllSelectedDays(daySlots)}
                                  className="text-xs font-medium text-blue-800 hover:underline whitespace-nowrap"
                                >
                                  Apply to all days
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => toggleSchedDay(day)}
                                className="text-xs font-medium text-slate-500 hover:text-red-700 whitespace-nowrap"
                              >
                                Remove Day
                              </button>
                            </div>
                          </div>
                        );
                      })}

                      {schedulePreviewText && (
                        <div className="px-3.5 py-2 bg-slate-50 text-xs text-slate-600 flex flex-wrap items-center gap-1.5">
                          <span className="font-medium text-slate-700">Preview:</span>
                          <span className="font-mono-tabular text-slate-900">
                            {schedulePreviewText}
                          </span>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                    <p className="text-xs font-medium text-slate-700">
                      Assign Students to Schedule ({schedStudentIds.length} selected)
                    </p>
                    {studentUsers.length > 0 && (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setSchedStudentIds(studentUsers.map((s) => s.uid))
                          }
                          className="text-xs font-medium text-blue-800 hover:underline"
                        >
                          Select All Students
                        </button>
                        <button
                          type="button"
                          onClick={() => setSchedStudentIds([])}
                          className="text-xs font-medium text-slate-500 hover:underline"
                        >
                          Clear
                        </button>
                      </div>
                    )}
                  </div>
                  {studentUsers.length === 0 ? (
                    <p className="text-xs text-slate-500 bg-white border border-slate-200 rounded-lg px-3.5 py-2.5">
                      No active student accounts found yet. Students created or signed in will appear here for schedule assignment.
                    </p>
                  ) : (
                    <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-44 overflow-y-auto p-3 bg-white border border-slate-200 rounded-lg">
                      {studentUsers.map((student) => {
                        const checked = schedStudentIds.includes(student.uid);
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
                              onChange={() => toggleSchedStudent(student.uid)}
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
                </div>

                {scheduleConflicts.length > 0 && (
                  <div className="rounded-lg border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-950 space-y-2">
                    <div className="flex items-start gap-2">
                      <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                      <div className="space-y-1">
                        <p className="font-semibold">
                          Schedule conflict detected ({scheduleConflicts.length})
                        </p>
                        <ul className="space-y-0.5 text-amber-900">
                          {scheduleConflicts.slice(0, 4).map((c, idx) => (
                            <li key={`${c.type}_${c.courseId}_${c.day}_${idx}`}>
                              • {c.detail}
                            </li>
                          ))}
                          {scheduleConflicts.length > 4 && (
                            <li>
                              • +{scheduleConflicts.length - 4} additional conflict(s)
                            </li>
                          )}
                        </ul>
                      </div>
                    </div>
                    <label className="inline-flex items-center gap-2 pt-1 font-medium text-amber-950 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={allowScheduleConflict}
                        onChange={(e) => setAllowScheduleConflict(e.target.checked)}
                        className="rounded border-amber-400 text-amber-700 focus:ring-amber-600"
                      />
                      <span>Save despite room/teacher schedule conflict</span>
                    </label>
                  </div>
                )}

                {scheduleError && <p className="text-xs text-red-700">{scheduleError}</p>}
                <div className="flex justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setShowScheduleForm(false);
                      setEditingCourseId(null);
                    }}
                    className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingSchedule}
                    className="px-4 py-2 text-xs font-medium text-white bg-blue-800 rounded-lg hover:bg-blue-900 disabled:opacity-60"
                  >
                    {savingSchedule
                      ? 'Saving...'
                      : editingCourseId
                      ? 'Save Schedule Changes'
                      : 'Publish Room Schedule'}
                  </button>
                </div>
              </form>
            )}

            {courses.length === 0 ? (
              <div className="p-10 text-center">
                <p className="text-sm font-medium text-slate-900">
                  No room schedules created yet
                </p>
                <p className="text-xs text-slate-500 mt-1 mb-4">
                  Create a room schedule across Building 1–5 (Room 1–15) for students to view and enroll.
                </p>
                <button
                  type="button"
                  onClick={openCreateScheduleForm}
                  className="px-4 py-2 text-xs font-medium text-white bg-blue-800 rounded-lg hover:bg-blue-900"
                >
                  Create First Room Schedule
                </button>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs font-medium text-slate-500 bg-slate-50/70">
                      <th className="py-3 px-6">Code</th>
                      <th className="py-3 px-4">Subject Title</th>
                      <th className="py-3 px-4">Program</th>
                      <th className="py-3 px-4">Building & Room</th>
                      <th className="py-3 px-4">Assigned Teacher</th>
                      <th className="py-3 px-4">Students</th>
                      <th className="py-3 px-4">Schedule & Time</th>
                      <th className="py-3 px-4 text-right">Cap</th>
                      <th className="py-3 px-6 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {courses.map((c) => {
                      const assignedCount = enrollments.filter(
                        (e) => e.courseId === c.id && e.status !== 'dropped'
                      ).length;
                      return (
                        <tr key={c.id} className="hover:bg-slate-50/80">
                          <td className="py-3 px-6 font-mono-tabular text-xs font-medium text-slate-700">
                            {c.code}
                          </td>
                          <td className="py-3 px-4 font-medium text-slate-900">{c.title}</td>
                          <td className="py-3 px-4 text-xs text-slate-600">{c.department}</td>
                          <td className="py-3 px-4 text-xs font-medium text-blue-800">
                            {c.room || 'Unassigned'}
                          </td>
                          <td className="py-3 px-4 text-slate-600">{c.teacherName}</td>
                          <td className="py-3 px-4 font-mono-tabular text-xs text-slate-700">
                            {assignedCount} assigned
                          </td>
                          <td className="py-3 px-4 text-slate-600">{c.schedule}</td>
                          <td className="py-3 px-4 text-right font-mono-tabular text-slate-700">
                            {c.capacity}
                          </td>
                          <td className="py-3 px-6 text-right">
                            <div className="inline-flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => openEditScheduleForm(c)}
                                aria-label={`Edit schedule for ${c.code}`}
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md"
                              >
                                <Pencil className="w-3 h-3" />
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteSchedule(c.id)}
                                aria-label={`Delete schedule ${c.code}`}
                                className="p-1.5 text-slate-400 hover:text-red-700 transition-colors"
                              >
                                <Trash2 className="w-4 h-4" />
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
        </div>
      )}

      {activeSection === 'notices' && (
        <section className="bg-white border border-slate-200 rounded-xl">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                Student & Staff Announcements
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Publish schedule updates, room changes, and campus announcements directly to Students
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowNoticeForm((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-blue-800 hover:bg-blue-900 rounded-lg whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              {showNoticeForm ? 'Close Form' : 'New Announcement'}
            </button>
          </div>

          {showNoticeForm && (
            <form
              onSubmit={handleCreateAnnouncement}
              className="p-6 border-b border-slate-200 bg-slate-50/70 space-y-4"
            >
              <div className="grid sm:grid-cols-3 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Announcement Headline
                  </label>
                  <input
                    type="text"
                    required
                    minLength={VALIDATION_LIMITS.ANNOUNCEMENT_TITLE_MIN}
                    maxLength={VALIDATION_LIMITS.ANNOUNCEMENT_TITLE_MAX}
                    value={noticeTitle}
                    onChange={(e) => setNoticeTitle(e.target.value)}
                    placeholder="Room Assignment & Schedule Update for BSIS Block 1"
                    className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Target Audience
                  </label>
                  <select
                    aria-label="Announcement audience"
                    value={noticeTarget}
                    onChange={(e) =>
                      setNoticeTarget(e.target.value as AnnouncementTarget)
                    }
                    className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800"
                  >
                    <option value="student">Students</option>
                    <option value="all">All Campus (Students, Teachers & Staff)</option>
                    <option value="staff">Staff Only</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Message Details
                </label>
                <textarea
                  required
                  rows={3}
                  minLength={VALIDATION_LIMITS.ANNOUNCEMENT_BODY_MIN}
                  maxLength={VALIDATION_LIMITS.ANNOUNCEMENT_BODY_MAX}
                  value={noticeBody}
                  onChange={(e) => setNoticeBody(e.target.value)}
                  placeholder="Share schedule changes, room transfers, or important reminders for students."
                  className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800"
                />
              </div>
              {noticeError && <p className="text-xs text-red-700">{noticeError}</p>}
              <div className="flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setShowNoticeForm(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingNotice}
                  className="px-4 py-2 text-xs font-medium text-white bg-blue-800 rounded-lg hover:bg-blue-900 disabled:opacity-60"
                >
                  {savingNotice ? 'Publishing...' : 'Publish Announcement'}
                </button>
              </div>
            </form>
          )}

          {announcements.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">
              No announcements posted yet.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {announcements.map((a) => (
                <div
                  key={a.id}
                  className="px-6 py-4 flex items-start justify-between gap-4"
                >
                  <div className="min-w-0">
                    <h3 className="text-sm font-semibold text-slate-900">{a.title}</h3>
                    <p className="text-sm text-slate-600 mt-1">{a.body}</p>
                    <p className="text-xs text-slate-500 mt-2">
                      Audience:{' '}
                      {a.targetRole === 'all'
                        ? 'All Campus'
                        : a.targetRole === 'student'
                        ? 'Students'
                        : 'Staff'}{' '}
                      · Posted by {a.authorName}
                    </p>
                  </div>
                  {a.authorId === profile.uid && (
                    <button
                      type="button"
                      onClick={() => handleDeleteAnnouncement(a.id)}
                      aria-label={`Delete announcement ${a.title}`}
                      className="p-1.5 text-slate-400 hover:text-red-700 transition-colors shrink-0"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {activeSection === 'scholarships' && (
        <div className="space-y-6">
          <section className="bg-white border border-slate-200 rounded-xl">
            <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-base font-semibold text-slate-900">
                  Student Scholarship Programs
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Create scholarships and define the required documents students must pass
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (showScholarshipForm) {
                    setShowScholarshipForm(false);
                    setEditingScholarshipId(null);
                  } else {
                    openCreateScholarshipForm();
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-blue-800 hover:bg-blue-900 rounded-lg whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                {showScholarshipForm ? 'Close Form' : 'Create Scholarship'}
              </button>
            </div>

            {showScholarshipForm && (
              <form
                onSubmit={handleSaveScholarship}
                className="p-6 border-b border-slate-200 bg-slate-50/70 space-y-4"
              >
                <p className="text-xs font-semibold text-slate-800">
                  {editingScholarshipId
                    ? 'Edit Student Scholarship Program'
                    : 'Create New Student Scholarship'}
                </p>

                <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Scholarship Name
                    </label>
                    <input
                      type="text"
                      required
                      minLength={VALIDATION_LIMITS.SCHOLARSHIP_TITLE_MIN}
                      maxLength={VALIDATION_LIMITS.SCHOLARSHIP_TITLE_MAX}
                      value={scholTitle}
                      onChange={(e) => setScholTitle(e.target.value)}
                      placeholder="CMDI Academic Excellence Scholarship"
                      className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Eligible Program
                    </label>
                    <select
                      aria-label="Eligible college program"
                      value={scholProgram}
                      onChange={(e) => setScholProgram(e.target.value)}
                      className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800"
                    >
                      <option value="All College Programs">All College Programs</option>
                      {COLLEGE_PROGRAMS.map((prog) => (
                        <option key={prog} value={prog}>
                          {prog}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Status
                    </label>
                    <select
                      aria-label="Scholarship status"
                      value={scholStatus}
                      onChange={(e) =>
                        setScholStatus(e.target.value as ScholarshipStatus)
                      }
                      className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800"
                    >
                      <option value="open">Open for Requirements</option>
                      <option value="closed">Closed</option>
                    </select>
                  </div>
                </div>

                <div className="grid sm:grid-cols-3 gap-4">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Benefit / Tuition Grant
                    </label>
                    <input
                      type="text"
                      required
                      minLength={VALIDATION_LIMITS.SCHOLARSHIP_BENEFIT_MIN}
                      maxLength={VALIDATION_LIMITS.SCHOLARSHIP_BENEFIT_MAX}
                      value={scholBenefit}
                      onChange={(e) => setScholBenefit(e.target.value)}
                      placeholder="100% Tuition Discount + Monthly Book Allowance"
                      className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Submission Deadline
                    </label>
                    <input
                      type="date"
                      required
                      value={scholDeadline}
                      onChange={(e) => setScholDeadline(e.target.value)}
                      className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800 font-mono-tabular"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Scholarship Description & Guidelines
                  </label>
                  <textarea
                    rows={2}
                    required
                    minLength={VALIDATION_LIMITS.SCHOLARSHIP_DESC_MIN}
                    maxLength={VALIDATION_LIMITS.SCHOLARSHIP_DESC_MAX}
                    value={scholDescription}
                    onChange={(e) => setScholDescription(e.target.value)}
                    placeholder="Describe eligibility criteria, minimum GWA, or instructions for passing requirements."
                    className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <p className="text-xs font-medium text-slate-700">
                      Required Documents Students Must Pass ({scholRequirements.length}/
                      {VALIDATION_LIMITS.SCHOLARSHIP_REQ_COUNT_MAX})
                    </p>
                    {scholRequirements.length < VALIDATION_LIMITS.SCHOLARSHIP_REQ_COUNT_MAX && (
                      <button
                        type="button"
                        onClick={() => setScholRequirements((prev) => [...prev, ''])}
                        className="inline-flex items-center gap-1 text-xs font-medium text-blue-800 hover:underline whitespace-nowrap"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Add Requirement
                      </button>
                    )}
                  </div>
                  <div className="space-y-2">
                    {scholRequirements.map((req, idx) => (
                      <div key={idx} className="flex items-center gap-2">
                        <span className="font-mono-tabular text-xs font-semibold text-slate-400 w-5 text-right shrink-0">
                          {idx + 1}.
                        </span>
                        <input
                          type="text"
                          required
                          minLength={VALIDATION_LIMITS.SCHOLARSHIP_REQ_MIN}
                          maxLength={VALIDATION_LIMITS.SCHOLARSHIP_REQ_MAX}
                          value={req}
                          onChange={(e) => {
                            const val = e.target.value;
                            setScholRequirements((prev) =>
                              prev.map((item, i) => (i === idx ? val : item))
                            );
                          }}
                          placeholder="e.g. Certified True Copy of Grades"
                          className="flex-1 px-3.5 py-1.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800"
                        />
                        {scholRequirements.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              setScholRequirements((prev) =>
                                prev.filter((_, i) => i !== idx)
                              )
                            }
                            aria-label={`Remove requirement ${idx + 1}`}
                            className="p-1.5 text-slate-400 hover:text-red-700"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                {scholarshipError && (
                  <p className="text-xs text-red-700">{scholarshipError}</p>
                )}

                <div className="flex justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setShowScholarshipForm(false);
                      setEditingScholarshipId(null);
                    }}
                    className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingScholarship}
                    className="px-4 py-2 text-xs font-medium text-white bg-blue-800 rounded-lg hover:bg-blue-900 disabled:opacity-60"
                  >
                    {savingScholarship
                      ? 'Saving...'
                      : editingScholarshipId
                      ? 'Save Scholarship'
                      : 'Publish Scholarship'}
                  </button>
                </div>
              </form>
            )}

            {scholarships.length === 0 ? (
              <div className="p-10 text-center">
                <p className="text-sm font-medium text-slate-900">
                  No student scholarships created yet
                </p>
                <p className="text-xs text-slate-500 mt-1 mb-4">
                  Create a scholarship program so students can submit their requirements directly.
                </p>
                <button
                  type="button"
                  onClick={openCreateScholarshipForm}
                  className="px-4 py-2 text-xs font-medium text-white bg-blue-800 rounded-lg hover:bg-blue-900"
                >
                  Create First Scholarship
                </button>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {scholarships.map((s) => {
                  const applicantCount = scholarshipApplications.filter(
                    (a) => a.scholarshipId === s.id
                  ).length;
                  return (
                    <div
                      key={s.id}
                      className="px-6 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-slate-50/70"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2.5">
                          <h3 className="text-sm font-semibold text-slate-900">
                            {s.title}
                          </h3>
                          <span
                            className={`text-xs font-medium ${
                              s.status === 'open' ? 'text-emerald-700' : 'text-slate-500'
                            }`}
                          >
                            {s.status === 'open' ? 'Open' : 'Closed'}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600">{s.description}</p>
                        <p className="text-xs text-slate-500">
                          {s.program} · <span className="text-blue-800 font-medium">{s.benefit}</span> · Deadline:{' '}
                          <span className="font-mono-tabular">{s.deadline}</span> ·{' '}
                          <span className="font-mono-tabular">{s.requirements.length}</span>{' '}
                          requirements ·{' '}
                          <span className="font-mono-tabular">{applicantCount}</span>{' '}
                          {applicantCount === 1 ? 'submission' : 'submissions'}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleToggleScholarshipStatus(s)}
                          className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg whitespace-nowrap"
                        >
                          {s.status === 'open' ? 'Close' : 'Reopen'}
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditScholarshipForm(s)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg whitespace-nowrap"
                        >
                          <Pencil className="w-3 h-3" />
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteScholarship(s.id)}
                          aria-label={`Delete scholarship ${s.title}`}
                          className="p-1.5 text-slate-400 hover:text-red-700 transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Student Scholarship Requirement Submissions */}
          <section className="bg-white border border-slate-200 rounded-xl">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-base font-semibold text-slate-900">
                  Student Scholarship Requirement Submissions
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Review uploaded student requirements and update application statuses
                </p>
              </div>
              <span className="font-mono-tabular text-xs font-medium text-slate-600">
                {scholarshipApplications.length} total
              </span>
            </div>

            {scholarshipApplications.length === 0 ? (
              <div className="p-10 text-center text-sm text-slate-500">
                No student scholarship requirements submitted yet.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs font-medium text-slate-500 bg-slate-50/70">
                      <th className="py-3 px-6">Student</th>
                      <th className="py-3 px-4">Program</th>
                      <th className="py-3 px-4">Scholarship</th>
                      <th className="py-3 px-4">Requirements Passed</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-6 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {scholarshipApplications.map((app) => (
                      <tr key={app.id} className="hover:bg-slate-50/80">
                        <td className="py-3 px-6">
                          <p className="font-medium text-slate-900">{app.studentName}</p>
                          {(app.studentGmail || app.studentContact) && (
                            <p className="text-xs text-slate-500">
                              {[app.studentGmail, app.studentContact]
                                .filter(Boolean)
                                .join(' · ')}
                            </p>
                          )}
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-600">
                          {app.studentDepartment}
                        </td>
                        <td className="py-3 px-4 text-xs font-medium text-slate-800">
                          {app.scholarshipTitle}
                        </td>
                        <td className="py-3 px-4 font-mono-tabular text-xs text-slate-700">
                          {app.submittedRequirements.length} submitted
                        </td>
                        <td className="py-3 px-4">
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
                        </td>
                        <td className="py-3 px-6 text-right">
                          <button
                            type="button"
                            onClick={() => openReviewModal(app)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-blue-800 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg whitespace-nowrap"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            Review Requirements
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {reviewingApp && (
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="review-scholarship-heading"
              className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40"
            >
              <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto bg-white border border-slate-200 rounded-xl shadow-lg">
                <div className="px-6 py-4 border-b border-slate-200 flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-blue-800">
                      {reviewingApp.scholarshipTitle}
                    </p>
                    <h3
                      id="review-scholarship-heading"
                      className="font-display text-base font-semibold text-slate-900 mt-0.5"
                    >
                      {reviewingApp.studentName} · Submitted Requirements
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {reviewingApp.studentDepartment}
                      {reviewingApp.studentGmail ? ` · ${reviewingApp.studentGmail}` : ''}
                      {reviewingApp.studentContact ? ` · ${reviewingApp.studentContact}` : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setReviewingApp(null)}
                    aria-label="Close scholarship review"
                    className="p-1 text-slate-400 hover:text-slate-700"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <form onSubmit={handleSaveApplicationReview} className="p-6 space-y-5">
                  <div className="space-y-3">
                    {reviewingApp.submittedRequirements.map((item, idx) => (
                      <div
                        key={idx}
                        className="p-3.5 border border-slate-200 rounded-lg bg-slate-50/60 space-y-2"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-xs font-semibold text-slate-900">
                            {idx + 1}. {item.requirement}
                          </p>
                          {item.attachmentName && (
                            <span className="text-xs font-medium text-blue-800">
                              File: {item.attachmentName}
                            </span>
                          )}
                        </div>
                        {item.attachmentDataUrl && (
                          <div className="pt-1">
                            <img
                              src={item.attachmentDataUrl}
                              alt={item.attachmentName || item.requirement}
                              className="max-h-48 rounded-lg border border-slate-200 object-contain bg-white"
                            />
                          </div>
                        )}
                        {item.notes && (
                          <p className="text-xs text-slate-700 bg-white border border-slate-200 rounded-md px-3 py-2">
                            {item.notes}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>

                  {reviewingApp.notes && (
                    <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
                      <p className="text-xs font-medium text-slate-500">
                        Student Remarks
                      </p>
                      <p className="text-sm text-slate-800 mt-1">{reviewingApp.notes}</p>
                    </div>
                  )}

                  <div className="grid sm:grid-cols-3 gap-4 pt-2 border-t border-slate-200">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Application Decision
                      </label>
                      <select
                        aria-label="Scholarship application status"
                        value={reviewStatus}
                        onChange={(e) =>
                          setReviewStatus(e.target.value as ScholarshipApplicationStatus)
                        }
                        className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800"
                      >
                        <option value="under_review">Under Review</option>
                        <option value="approved">Approved</option>
                        <option value="needs_revision">Needs Revision</option>
                        <option value="rejected">Rejected</option>
                      </select>
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Staff Review Note / Feedback
                      </label>
                      <input
                        type="text"
                        maxLength={VALIDATION_LIMITS.SCHOLARSHIP_NOTES_MAX}
                        value={reviewNoteInput}
                        onChange={(e) => setReviewNoteInput(e.target.value)}
                        placeholder="Add remarks or missing requirement notes for the student..."
                        className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800"
                      />
                    </div>
                  </div>

                  <div className="flex justify-end gap-3">
                    <button
                      type="button"
                      onClick={() => setReviewingApp(null)}
                      className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg"
                    >
                      Close
                    </button>
                    <button
                      type="submit"
                      disabled={savingReview}
                      className="px-4 py-2 text-xs font-medium text-white bg-blue-800 hover:bg-blue-900 rounded-lg disabled:opacity-60"
                    >
                      {savingReview ? 'Saving...' : 'Save Review Decision'}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}
        </div>
      )}
    </DashboardShell>
  );
}
