import React, { useEffect, useMemo, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  ClipboardList,
  ExternalLink,
  LayoutDashboard,
  Megaphone,
  Pencil,
  Plus,
  Search,
  Trash2,
  Upload,
  UserPlus,
  Users,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  demoStoreActions,
  getDemoStoreSnapshot,
  subscribeDemoStore,
} from '../../lib/demoStore';
import {
  createSecondaryAuthAccount,
  db,
  FIREBASE_CONSOLE_AUTH_URL,
  generateValidId,
  handleFirestoreError,
  OperationType,
  sanitizeBoundedText,
} from '../../lib/firebase';
import {
  ACCOUNT_TYPE_META,
  type AccountType,
  type Announcement,
  type AnnouncementTarget,
  BUILDING_ROOM_NUMBERS,
  CAMPUS_BUILDINGS,
  COLLEGE_PROGRAMS,
  type Course,
  emailToInviteId,
  findCourseScheduleConflicts,
  formatBuildingRoom,
  formatScheduleString,
  minutesToTimeLabel,
  parseBuildingFromRoom,
  parseCourseDays,
  parseRoomNumberFromRoom,
  parseScheduleTimeRange,
  type RoleInvite,
  type StaffTask,
  TIME_PICKER_OPTIONS,
  type UserProfile,
  type UserStatus,
  VALIDATION_LIMITS,
  WEEKDAY_SHORT,
  WEEKDAYS,
  type Weekday,
} from '../../types/portal';
import { DashboardShell, type NavSection } from '../DashboardShell';
import { WeeklyScheduleBoard } from '../WeeklyScheduleBoard';
import { AdminCsvImportModal } from './AdminCsvImportModal';

const NAV_SECTIONS: NavSection[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'users', label: 'Accounts & Roles', icon: Users },
  { id: 'announcements', label: 'Announcements', icon: Megaphone },
  { id: 'operations', label: 'Courses & Tasks', icon: ClipboardList },
];

export function AdminDashboard() {
  const { profile, isBootstrappedAdmin, isGrantedAdmin, isDemoSession } = useAuth();
  const [activeSection, setActiveSection] = useState('overview');
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [invites, setInvites] = useState<RoleInvite[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [tasks, setTasks] = useState<StaffTask[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [loading, setLoading] = useState(true);

  const [userSearch, setUserSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | AccountType>('all');

  // Admin Create Staff / Teacher Form
  const [showCreateStaffForm, setShowCreateStaffForm] = useState(false);
  const [newRole, setNewRole] = useState<'staff' | 'teacher'>('teacher');
  const [newFullName, setNewFullName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newDepartment, setNewDepartment] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [creatingAccount, setCreatingAccount] = useState(false);
  const [accountMessage, setAccountMessage] = useState<{
    type: 'success' | 'warning' | 'error';
    text: string;
    consoleLink?: string;
  } | null>(null);

  // Announcement form
  const [showAnnouncementForm, setShowAnnouncementForm] = useState(false);
  const [noticeTitle, setNoticeTitle] = useState('');
  const [noticeBody, setNoticeBody] = useState('');
  const [noticeTarget, setNoticeTarget] = useState<AnnouncementTarget>('all');
  const [savingNotice, setSavingNotice] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Admin Edit Course form
  const [editingCourseId, setEditingCourseId] = useState<string | null>(null);
  const [editCourseCode, setEditCourseCode] = useState('');
  const [editCourseTitle, setEditCourseTitle] = useState('');
  const [editCourseDept, setEditCourseDept] = useState('');
  const [editCourseBuilding, setEditCourseBuilding] = useState<string>(CAMPUS_BUILDINGS[0]);
  const [editCourseRoom, setEditCourseRoom] = useState<string>(BUILDING_ROOM_NUMBERS[0]);
  const [editCourseDays, setEditCourseDays] = useState<Weekday[]>(['Monday', 'Wednesday']);
  const [editStartMinutes, setEditStartMinutes] = useState(510);
  const [editEndMinutes, setEditEndMinutes] = useState(630);
  const [editCourseCapacity, setEditCourseCapacity] = useState(30);
  const [savingCourseEdit, setSavingCourseEdit] = useState(false);
  const [courseEditError, setCourseEditError] = useState<string | null>(null);
  const [allowEditConflictOverride, setAllowEditConflictOverride] = useState(false);
  const [showCsvImportModal, setShowCsvImportModal] = useState(false);
  const [usersPage, setUsersPage] = useState(1);
  const [invitesPage, setInvitesPage] = useState(1);

  const DIRECTORY_PAGE_SIZE = 25;

  const hasElevatedDirectoryAccess = isBootstrappedAdmin || isGrantedAdmin;

  useEffect(() => {
    if (!profile) return;

    if (isDemoSession) {
      const syncFromDemo = () => {
        const snap = getDemoStoreSnapshot();
        setUsers(snap.users);
        setInvites(snap.invites);
        setCourses(snap.courses);
        setTasks(snap.tasks);
        setAnnouncements(snap.announcements);
        setLoading(false);
      };
      syncFromDemo();
      return subscribeDemoStore(syncFromDemo);
    }

    const unsubscribers: (() => void)[] = [];

    const coursesQuery = query(
      collection(db, 'courses'),
      where('status', 'in', ['active', 'archived'])
    );
    unsubscribers.push(
      onSnapshot(
        coursesQuery,
        (snap) => {
          setCourses(snap.docs.map((d) => d.data() as Course));
          setLoading(false);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'courses')
      )
    );

    const noticesQuery = query(
      collection(db, 'announcements'),
      where('targetRole', 'in', ['all', 'admin', 'staff', 'teacher', 'student'])
    );
    unsubscribers.push(
      onSnapshot(
        noticesQuery,
        (snap) => {
          setAnnouncements(snap.docs.map((d) => d.data() as Announcement));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'announcements')
      )
    );

    if (isBootstrappedAdmin) {
      unsubscribers.push(
        onSnapshot(
          collection(db, 'users'),
          (snap) => {
            setUsers(snap.docs.map((d) => d.data() as UserProfile));
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'users')
        )
      );
      unsubscribers.push(
        onSnapshot(
          collection(db, 'roleInvites'),
          (snap) => {
            setInvites(snap.docs.map((d) => d.data() as RoleInvite));
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'roleInvites')
        )
      );
      unsubscribers.push(
        onSnapshot(
          collection(db, 'staffTasks'),
          (snap) => {
            setTasks(snap.docs.map((d) => d.data() as StaffTask));
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'staffTasks')
        )
      );
    } else {
      setUsers([profile]);
      const ownTasksQuery = query(
        collection(db, 'staffTasks'),
        where('createdBy', '==', profile.uid)
      );
      unsubscribers.push(
        onSnapshot(
          ownTasksQuery,
          (snap) => {
            setTasks(snap.docs.map((d) => d.data() as StaffTask));
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'staffTasks')
        )
      );
    }

    return () => unsubscribers.forEach((unsub) => unsub());
  }, [profile, isBootstrappedAdmin, isDemoSession]);

  const filteredUsers = useMemo(() => {
    return users.filter((u) => {
      const matchesRole = roleFilter === 'all' || u.accountType === roleFilter;
      const q = userSearch.trim().toLowerCase();
      const matchesQuery =
        !q ||
        u.displayName.toLowerCase().includes(q) ||
        u.department.toLowerCase().includes(q);
      return matchesRole && matchesQuery;
    });
  }, [users, roleFilter, userSearch]);

  useEffect(() => {
    setUsersPage(1);
  }, [roleFilter, userSearch]);

  const totalUserPages = Math.max(1, Math.ceil(filteredUsers.length / DIRECTORY_PAGE_SIZE));
  const safeUsersPage = Math.min(usersPage, totalUserPages);
  const pagedUsers = useMemo(
    () =>
      filteredUsers.slice(
        (safeUsersPage - 1) * DIRECTORY_PAGE_SIZE,
        safeUsersPage * DIRECTORY_PAGE_SIZE
      ),
    [filteredUsers, safeUsersPage]
  );

  const totalInvitePages = Math.max(1, Math.ceil(invites.length / DIRECTORY_PAGE_SIZE));
  const safeInvitesPage = Math.min(invitesPage, totalInvitePages);
  const pagedInvites = useMemo(
    () =>
      invites.slice(
        (safeInvitesPage - 1) * DIRECTORY_PAGE_SIZE,
        safeInvitesPage * DIRECTORY_PAGE_SIZE
      ),
    [invites, safeInvitesPage]
  );

  const handleCreateStaffOrTeacher = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    setAccountMessage(null);

    const cleanName = sanitizeBoundedText(
      newFullName,
      VALIDATION_LIMITS.DISPLAY_NAME_MAX
    );
    const cleanEmail = sanitizeBoundedText(
      newEmail.toLowerCase(),
      VALIDATION_LIMITS.EMAIL_MAX
    );
    const cleanDept = sanitizeBoundedText(
      newDepartment || ACCOUNT_TYPE_META[newRole].defaultDepartment,
      VALIDATION_LIMITS.DEPARTMENT_MAX
    );

    if (cleanName.length < VALIDATION_LIMITS.DISPLAY_NAME_MIN) {
      setAccountMessage({
        type: 'error',
        text: `Full name must be at least ${VALIDATION_LIMITS.DISPLAY_NAME_MIN} characters.`,
      });
      return;
    }
    if (!cleanEmail.endsWith('@cmdi.edu.ph') || !/^[^@\s]+@cmdi\.edu\.ph$/.test(cleanEmail)) {
      setAccountMessage({
        type: 'error',
        text: 'All Staff and Teacher accounts must use an @cmdi.edu.ph email address.',
      });
      return;
    }
    if (!newPassword || newPassword.length < 6) {
      setAccountMessage({
        type: 'error',
        text: 'Password is required and must be at least 6 characters.',
      });
      return;
    }

    setCreatingAccount(true);
    try {
      if (isDemoSession) {
        const res = demoStoreActions.createStaffOrTeacher({
          displayName: cleanName,
          email: cleanEmail,
          password: newPassword,
          accountType: newRole,
          department: cleanDept,
          createdBy: profile.uid,
        });
        if (!res.ok) {
          setAccountMessage({
            type: 'error',
            text: res.error || 'Unable to provision account.',
          });
          return;
        }
        setAccountMessage({
          type: 'success',
          text: `${ACCOUNT_TYPE_META[newRole].label} account created for ${cleanName} (${cleanEmail}). You can sign out and log in with those credentials.`,
        });
        setNewFullName('');
        setNewEmail('');
        setNewDepartment('');
        setNewPassword('');
        return;
      }

      const inviteId = emailToInviteId(cleanEmail);
      const authRes = await createSecondaryAuthAccount(
        cleanEmail,
        newPassword,
        cleanName
      );

      if (authRes.uid) {
        const batch = writeBatch(db);
        batch.set(doc(db, 'users', authRes.uid), {
          uid: authRes.uid,
          displayName: cleanName,
          accountType: newRole,
          department: cleanDept,
          status: 'active',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        batch.set(doc(db, 'users', authRes.uid, 'private', 'info'), {
          uid: authRes.uid,
          email: cleanEmail,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        batch.set(doc(db, 'roleInvites', inviteId), {
          id: inviteId,
          email: cleanEmail,
          displayName: cleanName,
          accountType: newRole,
          department: cleanDept,
          status: 'claimed',
          createdBy: profile.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        await batch.commit();

        setAccountMessage({
          type: 'success',
          text: `${ACCOUNT_TYPE_META[newRole].label} account created for ${cleanName} (${cleanEmail}). They can now sign in with their email and password.`,
        });
        setNewFullName('');
        setNewEmail('');
        setNewDepartment('');
        setNewPassword('');
        return;
      }

      if (authRes.operationNotAllowed) {
        await setDoc(doc(db, 'roleInvites', inviteId), {
          id: inviteId,
          email: cleanEmail,
          displayName: cleanName,
          accountType: newRole,
          department: cleanDept,
          status: 'pending',
          createdBy: profile.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        setAccountMessage({
          type: 'warning',
          text: `${ACCOUNT_TYPE_META[newRole].label} role authorization saved for ${cleanEmail}. They can sign in immediately via Continue with Google (${cleanEmail}), or enable Email/Password in Firebase Console for password login:`,
          consoleLink: FIREBASE_CONSOLE_AUTH_URL,
        });
        setNewFullName('');
        setNewEmail('');
        setNewDepartment('');
        setNewPassword('');
        return;
      }

      setAccountMessage({
        type: 'error',
        text: authRes.errorMessage || 'Unable to provision account.',
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'users/roleInvites');
    } finally {
      setCreatingAccount(false);
    }
  };

  const handleDeleteInvite = async (inviteId: string) => {
    if (isDemoSession) {
      demoStoreActions.deleteInvite(inviteId);
      return;
    }
    try {
      await deleteDoc(doc(db, 'roleInvites', inviteId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `roleInvites/${inviteId}`);
    }
  };

  const handleUpdateUserRole = async (targetUid: string, nextRole: AccountType) => {
    if (isDemoSession) {
      demoStoreActions.updateUserRole(targetUid, nextRole);
      return;
    }
    try {
      await updateDoc(doc(db, 'users', targetUid), {
        accountType: nextRole,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${targetUid}`);
    }
  };

  const handleUpdateUserStatus = async (targetUid: string, nextStatus: UserStatus) => {
    if (isDemoSession) {
      demoStoreActions.updateUserStatus(targetUid, nextStatus);
      return;
    }
    try {
      await updateDoc(doc(db, 'users', targetUid), {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${targetUid}`);
    }
  };

  const handleCreateAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    setFormError(null);

    const title = sanitizeBoundedText(noticeTitle, VALIDATION_LIMITS.ANNOUNCEMENT_TITLE_MAX);
    const body = sanitizeBoundedText(noticeBody, VALIDATION_LIMITS.ANNOUNCEMENT_BODY_MAX);

    if (title.length < VALIDATION_LIMITS.ANNOUNCEMENT_TITLE_MIN) {
      setFormError('Title must be at least 2 characters.');
      return;
    }
    if (body.length < VALIDATION_LIMITS.ANNOUNCEMENT_BODY_MIN) {
      setFormError('Announcement message must be at least 2 characters.');
      return;
    }

    const id = generateValidId('notice');
    if (isDemoSession) {
      demoStoreActions.createAnnouncement({
        id,
        title,
        body,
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
      setNoticeTarget('all');
      setShowAnnouncementForm(false);
      return;
    }

    setSavingNotice(true);
    try {
      await setDoc(doc(db, 'announcements', id), {
        id,
        title,
        body,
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
      setNoticeTarget('all');
      setShowAnnouncementForm(false);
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

  const openEditCourse = (course: Course) => {
    setEditingCourseId(course.id);
    setEditCourseCode(course.code);
    setEditCourseTitle(course.title);
    setEditCourseDept(course.department);
    setEditCourseBuilding(parseBuildingFromRoom(course.room));
    setEditCourseRoom(parseRoomNumberFromRoom(course.room));
    const parsedDays = parseCourseDays(course.schedule);
    setEditCourseDays(parsedDays.length > 0 ? parsedDays : ['Monday']);
    const parsedRange = parseScheduleTimeRange(course.schedule);
    if (parsedRange) {
      setEditStartMinutes(Math.floor(parsedRange.startMin / 30) * 30);
      setEditEndMinutes(Math.ceil(parsedRange.endMin / 30) * 30);
    } else {
      setEditStartMinutes(510);
      setEditEndMinutes(630);
    }
    setEditCourseCapacity(course.capacity);
    setCourseEditError(null);
    setAllowEditConflictOverride(false);
  };

  const toggleEditCourseDay = (day: Weekday) => {
    setEditCourseDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]
    );
    setAllowEditConflictOverride(false);
  };

  const editingCourse = useMemo(
    () => courses.find((c) => c.id === editingCourseId) || null,
    [courses, editingCourseId]
  );

  const editCourseConflicts = useMemo(() => {
    if (!editingCourseId || editEndMinutes <= editStartMinutes) return [];
    return findCourseScheduleConflicts({
      courses,
      candidateSlots: editCourseDays.map((day) => ({
        day,
        startMin: editStartMinutes,
        endMin: editEndMinutes,
      })),
      room: formatBuildingRoom(editCourseBuilding, editCourseRoom),
      teacherId: editingCourse?.teacherId,
      excludeCourseId: editingCourseId,
    });
  }, [
    courses,
    editingCourseId,
    editingCourse,
    editCourseBuilding,
    editCourseRoom,
    editCourseDays,
    editStartMinutes,
    editEndMinutes,
  ]);

  useEffect(() => {
    setAllowEditConflictOverride(false);
  }, [editCourseBuilding, editCourseRoom, editCourseDays, editStartMinutes, editEndMinutes, editingCourseId]);

  const handleSaveCourseEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCourseId || !profile) return;
    setCourseEditError(null);

    if (editCourseDays.length === 0) {
      setCourseEditError('Select at least one day between Monday and Sunday.');
      return;
    }
    if (editEndMinutes <= editStartMinutes) {
      setCourseEditError('End time must be after start time.');
      return;
    }
    if (editCourseConflicts.length > 0 && !allowEditConflictOverride) {
      setCourseEditError(
        'Room or teacher schedule conflict detected. Adjust the schedule or confirm the override checkbox below.'
      );
      return;
    }

    const formattedTimeRange = `${minutesToTimeLabel(
      editStartMinutes
    )} - ${minutesToTimeLabel(editEndMinutes)}`;
    const cleanCode = sanitizeBoundedText(
      editCourseCode.toUpperCase(),
      VALIDATION_LIMITS.COURSE_CODE_MAX
    );
    const cleanTitle = sanitizeBoundedText(
      editCourseTitle,
      VALIDATION_LIMITS.COURSE_TITLE_MAX
    );
    const cleanDept = sanitizeBoundedText(
      editCourseDept || profile.department,
      VALIDATION_LIMITS.COURSE_DEPT_MAX
    );
    const cleanRoom = formatBuildingRoom(editCourseBuilding, editCourseRoom);
    const cleanSchedule = sanitizeBoundedText(
      formatScheduleString(editCourseDays, formattedTimeRange),
      VALIDATION_LIMITS.COURSE_SCHEDULE_MAX
    );
    const clampedCap = Math.max(
      VALIDATION_LIMITS.COURSE_CAPACITY_MIN,
      Math.min(
        VALIDATION_LIMITS.COURSE_CAPACITY_MAX,
        Math.round(Number(editCourseCapacity) || 30)
      )
    );

    if (cleanCode.length < VALIDATION_LIMITS.COURSE_CODE_MIN) {
      setCourseEditError('Course code must be at least 2 characters.');
      return;
    }
    if (cleanTitle.length < VALIDATION_LIMITS.COURSE_TITLE_MIN) {
      setCourseEditError('Course name must be at least 2 characters.');
      return;
    }

    if (isDemoSession) {
      demoStoreActions.updateCourse(editingCourseId, {
        code: cleanCode,
        title: cleanTitle,
        department: cleanDept,
        room: cleanRoom,
        schedule: cleanSchedule,
        capacity: clampedCap,
      });
      setEditingCourseId(null);
      return;
    }

    setSavingCourseEdit(true);
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'courses', editingCourseId), {
        code: cleanCode,
        title: cleanTitle,
        department: cleanDept,
        room: cleanRoom,
        schedule: cleanSchedule,
        capacity: clampedCap,
        updatedAt: serverTimestamp(),
      });

      if (isBootstrappedAdmin) {
        const [enrSnap, recSnap] = await Promise.all([
          getDocs(query(collection(db, 'enrollments'), where('courseId', '==', editingCourseId))),
          getDocs(query(collection(db, 'attendanceRecords'), where('courseId', '==', editingCourseId))),
        ]);
        for (const d of enrSnap.docs) {
          batch.update(d.ref, {
            courseCode: cleanCode,
            courseTitle: cleanTitle,
            updatedAt: serverTimestamp(),
          });
        }
        for (const d of recSnap.docs) {
          batch.update(d.ref, {
            courseCode: cleanCode,
            courseTitle: cleanTitle,
            updatedAt: serverTimestamp(),
          });
        }
      }

      await batch.commit();
      setEditingCourseId(null);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `courses/${editingCourseId}`);
    } finally {
      setSavingCourseEdit(false);
    }
  };

  const openTaskCount = tasks.filter((t) => t.status !== 'resolved').length;
  const pendingInviteCount = invites.filter((i) => i.status === 'pending').length;
  const navSections = useMemo(
    () =>
      NAV_SECTIONS.map((s) =>
        s.id === 'users'
          ? { ...s, badge: pendingInviteCount }
          : s.id === 'operations'
          ? { ...s, badge: openTaskCount }
          : s
      ),
    [pendingInviteCount, openTaskCount]
  );

  if (!profile) return null;

  const activeCourseCount = courses.filter((c) => c.status === 'active').length;

  return (
    <DashboardShell
      sections={navSections}
      activeSection={activeSection}
      onSelectSection={setActiveSection}
      primaryAction={{
        label: 'Create Staff / Teacher',
        onClick: () => {
          setActiveSection('users');
          setShowCreateStaffForm(true);
        },
      }}
    >
      {/* Welcome & Role Summary */}
      <div className="mb-8 flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold text-slate-900">
            Administration Console
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Signed in as {profile.displayName} · {profile.department}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {!hasElevatedDirectoryAccess && (
            <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3.5 py-2">
              Scoped admin view: cross-campus account provisioning is restricted to the primary administrator account.
            </p>
          )}
          <button
            type="button"
            onClick={() => setShowCsvImportModal(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0 shadow-xs"
          >
            <Upload className="w-3.5 h-3.5 text-blue-800" />
            Upload CSV
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <section aria-label="Campus metrics" className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        <div className="portal-surface rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Registered Accounts</p>
          <p className="font-mono-tabular text-2xl font-semibold text-slate-900 mt-2">
            {loading ? '—' : users.length}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            {invites.filter((i) => i.status === 'pending').length} pending invites
          </p>
        </div>
        <div className="portal-surface rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Active Courses</p>
          <p className="font-mono-tabular text-2xl font-semibold text-slate-900 mt-2">
            {loading ? '—' : activeCourseCount}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            {courses.length} total catalog entries
          </p>
        </div>
        <div className="portal-surface rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Open Support Tickets</p>
          <p className="font-mono-tabular text-2xl font-semibold text-slate-900 mt-2">
            {loading ? '—' : openTaskCount}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            {tasks.length} logged operational tasks
          </p>
        </div>
        <div className="portal-surface rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Campus Bulletins</p>
          <p className="font-mono-tabular text-2xl font-semibold text-slate-900 mt-2">
            {loading ? '—' : announcements.length}
          </p>
          <p className="text-xs text-slate-500 mt-1">Active notices</p>
        </div>
      </section>

      {/* Accounts & Roles Section */}
      {(activeSection === 'overview' || activeSection === 'users') && (
        <section className="bg-white border border-slate-200 rounded-xl mb-8">
          <div className="px-6 py-4 border-b border-slate-200 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                Campus Account Directory & Provisioning
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Only administrators can create Staff and Teacher accounts
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  placeholder="Search name or unit..."
                  aria-label="Search accounts"
                  className="pl-9 pr-3 py-1.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800"
                />
              </div>
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                {(['all', 'admin', 'staff', 'teacher', 'student'] as const).map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setRoleFilter(r)}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                      roleFilter === r
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {r === 'all' ? 'All' : ACCOUNT_TYPE_META[r].label}
                  </button>
                ))}
              </div>
              {hasElevatedDirectoryAccess && (
                <button
                  type="button"
                  onClick={() => setShowCreateStaffForm((v) => !v)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-blue-800 hover:bg-blue-900 rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  {showCreateStaffForm ? 'Close Form' : 'Create Staff / Teacher'}
                </button>
              )}
            </div>
          </div>

          {showCreateStaffForm && hasElevatedDirectoryAccess && (
            <form
              onSubmit={handleCreateStaffOrTeacher}
              className="p-6 border-b border-slate-200 bg-slate-50/70 space-y-4"
            >
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">
                    Provision Staff or Teacher Account
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Creates an authorized account that routes directly to the Staff or Teacher dashboard on sign in.
                  </p>
                </div>
                <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg self-start">
                  {(['teacher', 'staff'] as const).map((roleOption) => (
                    <button
                      key={roleOption}
                      type="button"
                      onClick={() => setNewRole(roleOption)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                        newRole === roleOption
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {ACCOUNT_TYPE_META[roleOption].label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Full Name
                  </label>
                  <input
                    type="text"
                    required
                    minLength={VALIDATION_LIMITS.DISPLAY_NAME_MIN}
                    maxLength={VALIDATION_LIMITS.DISPLAY_NAME_MAX}
                    value={newFullName}
                    onChange={(e) => setNewFullName(e.target.value)}
                    placeholder="Dr. Elena Vance"
                    className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    CMDI Email (@cmdi.edu.ph)
                  </label>
                  <input
                    type="email"
                    required
                    maxLength={VALIDATION_LIMITS.EMAIL_MAX}
                    value={newEmail}
                    onChange={(e) => setNewEmail(e.target.value)}
                    placeholder="evance@cmdi.edu.ph"
                    className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {ACCOUNT_TYPE_META[newRole].departmentLabel}
                  </label>
                  <input
                    type="text"
                    maxLength={VALIDATION_LIMITS.DEPARTMENT_MAX}
                    value={newDepartment}
                    onChange={(e) => setNewDepartment(e.target.value)}
                    placeholder={ACCOUNT_TYPE_META[newRole].departmentPlaceholder}
                    className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Initial Password
                  </label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Minimum 6 characters"
                    className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800"
                  />
                </div>
              </div>

              {accountMessage && (
                <div
                  className={`p-3 rounded-lg border text-xs flex items-start gap-2 ${
                    accountMessage.type === 'success'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      : accountMessage.type === 'warning'
                      ? 'bg-amber-50 border-amber-200 text-amber-800'
                      : 'bg-red-50 border-red-200 text-red-800'
                  }`}
                >
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <p>{accountMessage.text}</p>
                    {accountMessage.consoleLink && (
                      <a
                        href={accountMessage.consoleLink}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 underline font-medium"
                      >
                        Enable Email/Password in Firebase Console
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setShowCreateStaffForm(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creatingAccount}
                  className="px-4 py-2 text-xs font-medium text-white bg-blue-800 rounded-lg hover:bg-blue-900 disabled:opacity-60"
                >
                  {creatingAccount
                    ? 'Provisioning...'
                    : `Create ${ACCOUNT_TYPE_META[newRole].label} Account`}
                </button>
              </div>
            </form>
          )}

          {loading ? (
            <div className="p-6 space-y-3">
              <div className="h-10 bg-slate-100 rounded animate-pulse" />
              <div className="h-10 bg-slate-100 rounded animate-pulse" />
            </div>
          ) : filteredUsers.length === 0 ? (
            <div className="p-10 text-center">
              <p className="text-sm font-medium text-slate-900">No matching accounts</p>
              <p className="text-xs text-slate-500 mt-1">
                Adjust your search or role filter to view campus accounts.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-medium text-slate-500 bg-slate-50/70">
                    <th className="py-3 px-6">Member</th>
                    <th className="py-3 px-4">Department / Cohort</th>
                    <th className="py-3 px-4">Account Type</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-6 text-right">User ID</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {pagedUsers.map((u) => (
                    <tr key={u.uid} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3 px-6 font-medium text-slate-900">
                        {u.displayName}
                      </td>
                      <td className="py-3 px-4 text-slate-600">{u.department}</td>
                      <td className="py-3 px-4">
                        {isBootstrappedAdmin ? (
                          <select
                            aria-label={`Change account type for ${u.displayName}`}
                            value={u.accountType}
                            onChange={(e) =>
                              handleUpdateUserRole(u.uid, e.target.value as AccountType)
                            }
                            className="text-xs font-medium text-slate-800 bg-white border border-slate-300 rounded-md px-2 py-1 focus:outline-none focus:ring-2 focus:ring-blue-800"
                          >
                            <option value="admin">Admin</option>
                            <option value="staff">Staff</option>
                            <option value="teacher">Teacher</option>
                            <option value="student">Student</option>
                          </select>
                        ) : (
                          <span className="text-slate-700 font-medium">
                            {ACCOUNT_TYPE_META[u.accountType].label}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        {isBootstrappedAdmin ? (
                          <select
                            aria-label={`Change status for ${u.displayName}`}
                            value={u.status}
                            onChange={(e) =>
                              handleUpdateUserStatus(u.uid, e.target.value as UserStatus)
                            }
                            className={`text-xs font-medium bg-white border border-slate-300 rounded-md px-2 py-1 focus:outline-none focus:ring-2 focus:ring-blue-800 ${
                              u.status === 'active'
                                ? 'text-emerald-700'
                                : u.status === 'suspended'
                                ? 'text-red-700'
                                : 'text-amber-700'
                            }`}
                          >
                            <option value="active">Active</option>
                            <option value="pending">Pending</option>
                            <option value="suspended">Suspended</option>
                          </select>
                        ) : (
                          <span className="text-xs font-medium text-emerald-700 capitalize">
                            {u.status}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-6 text-right font-mono-tabular text-xs text-slate-500">
                        {u.uid.slice(0, 10)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {filteredUsers.length > DIRECTORY_PAGE_SIZE && (
                <div className="px-6 py-3 border-t border-slate-200 bg-slate-50/60 flex items-center justify-between gap-3 text-xs text-slate-600">
                  <span className="font-mono-tabular">
                    Showing {(safeUsersPage - 1) * DIRECTORY_PAGE_SIZE + 1}–
                    {Math.min(safeUsersPage * DIRECTORY_PAGE_SIZE, filteredUsers.length)} of{' '}
                    {filteredUsers.length.toLocaleString()} accounts
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={safeUsersPage <= 1}
                      onClick={() => setUsersPage((p) => Math.max(1, p - 1))}
                      className="px-2.5 py-1 bg-white border border-slate-300 rounded-md hover:bg-slate-50 disabled:opacity-50"
                    >
                      Previous
                    </button>
                    <span className="font-mono-tabular">
                      Page {safeUsersPage} / {totalUserPages}
                    </span>
                    <button
                      type="button"
                      disabled={safeUsersPage >= totalUserPages}
                      onClick={() => setUsersPage((p) => Math.min(totalUserPages, p + 1))}
                      className="px-2.5 py-1 bg-white border border-slate-300 rounded-md hover:bg-slate-50 disabled:opacity-50"
                    >
                      Next
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Pending / Claimed Staff & Teacher Authorizations */}
          {isBootstrappedAdmin && invites.length > 0 && (
            <div className="border-t border-slate-200">
              <div className="px-6 py-3 bg-slate-50/70 border-b border-slate-200 flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-700">
                  Admin-Provisioned Staff & Teacher Invitations
                </span>
                <span className="font-mono-tabular text-xs text-slate-500">
                  {invites.length.toLocaleString()} total
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-100 text-xs font-medium text-slate-500">
                      <th className="py-2.5 px-6">Name</th>
                      <th className="py-2.5 px-4">Email</th>
                      <th className="py-2.5 px-4">Assigned Role</th>
                      <th className="py-2.5 px-4">Department</th>
                      <th className="py-2.5 px-4">Status</th>
                      <th className="py-2.5 px-6 text-right">Revoke</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {pagedInvites.map((inv) => (
                      <tr key={inv.id} className="hover:bg-slate-50/60">
                        <td className="py-2.5 px-6 font-medium text-slate-900">
                          {inv.displayName}
                        </td>
                        <td className="py-2.5 px-4 font-mono-tabular text-xs text-slate-600">
                          {inv.email}
                        </td>
                        <td className="py-2.5 px-4 text-slate-700 font-medium">
                          {ACCOUNT_TYPE_META[inv.accountType].label}
                        </td>
                        <td className="py-2.5 px-4 text-slate-600">{inv.department}</td>
                        <td className="py-2.5 px-4">
                          <span
                            className={`text-xs font-medium capitalize ${
                              inv.status === 'claimed'
                                ? 'text-emerald-700'
                                : 'text-amber-700'
                            }`}
                          >
                            {inv.status}
                          </span>
                        </td>
                        <td className="py-2.5 px-6 text-right">
                          <button
                            type="button"
                            onClick={() => handleDeleteInvite(inv.id)}
                            aria-label={`Revoke authorization for ${inv.email}`}
                            className="p-1.5 text-slate-400 hover:text-red-700 transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {invites.length > DIRECTORY_PAGE_SIZE && (
                  <div className="px-6 py-3 border-t border-slate-200 bg-slate-50/60 flex items-center justify-between gap-3 text-xs text-slate-600">
                    <span className="font-mono-tabular">
                      Showing {(safeInvitesPage - 1) * DIRECTORY_PAGE_SIZE + 1}–
                      {Math.min(safeInvitesPage * DIRECTORY_PAGE_SIZE, invites.length)} of{' '}
                      {invites.length.toLocaleString()} invitations
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={safeInvitesPage <= 1}
                        onClick={() => setInvitesPage((p) => Math.max(1, p - 1))}
                        className="px-2.5 py-1 bg-white border border-slate-300 rounded-md hover:bg-slate-50 disabled:opacity-50"
                      >
                        Previous
                      </button>
                      <span className="font-mono-tabular">
                        Page {safeInvitesPage} / {totalInvitePages}
                      </span>
                      <button
                        type="button"
                        disabled={safeInvitesPage >= totalInvitePages}
                        onClick={() => setInvitesPage((p) => Math.min(totalInvitePages, p + 1))}
                        className="px-2.5 py-1 bg-white border border-slate-300 rounded-md hover:bg-slate-50 disabled:opacity-50"
                      >
                        Next
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </section>
      )}

      {(activeSection === 'overview' || activeSection === 'announcements') && (
        <section className="bg-white border border-slate-200 rounded-xl mb-8">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                Campus Announcements
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Broadcast operational notices across Admin, Staff, Teacher, and Student portals
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowAnnouncementForm((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              {showAnnouncementForm ? 'Close Form' : 'New Notice'}
            </button>
          </div>

          {showAnnouncementForm && (
            <form
              onSubmit={handleCreateAnnouncement}
              className="p-6 border-b border-slate-200 bg-slate-50/70 space-y-4"
            >
              <div className="grid sm:grid-cols-3 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Notice Headline
                  </label>
                  <input
                    type="text"
                    required
                    minLength={VALIDATION_LIMITS.ANNOUNCEMENT_TITLE_MIN}
                    maxLength={VALIDATION_LIMITS.ANNOUNCEMENT_TITLE_MAX}
                    value={noticeTitle}
                    onChange={(e) => setNoticeTitle(e.target.value)}
                    placeholder="Spring Registration Window Opens Monday"
                    className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Target Audience
                  </label>
                  <select
                    value={noticeTarget}
                    onChange={(e) =>
                      setNoticeTarget(e.target.value as AnnouncementTarget)
                    }
                    className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800"
                  >
                    <option value="all">All Roles</option>
                    <option value="student">Students Only</option>
                    <option value="teacher">Teachers Only</option>
                    <option value="staff">Staff Only</option>
                    <option value="admin">Admins Only</option>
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
                  placeholder="Provide clear instructions, dates, or policy updates."
                  className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800"
                />
              </div>
              {formError && <p className="text-xs text-red-700">{formError}</p>}
              <div className="flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setShowAnnouncementForm(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingNotice}
                  className="px-4 py-2 text-xs font-medium text-white bg-blue-800 rounded-lg hover:bg-blue-900 disabled:opacity-60"
                >
                  {savingNotice ? 'Publishing...' : 'Publish Notice'}
                </button>
              </div>
            </form>
          )}

          {announcements.length === 0 ? (
            <div className="p-10 text-center">
              <p className="text-sm font-medium text-slate-900">
                No announcements published
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Publish a notice above to communicate with specific roles or the entire campus.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {announcements.map((item) => {
                const canDelete =
                  isBootstrappedAdmin ||
                  isGrantedAdmin ||
                  item.authorId === profile.uid;
                return (
                  <div
                    key={item.id}
                    className="px-6 py-4 flex items-start justify-between gap-4"
                  >
                    <div className="min-w-0">
                      <h3 className="text-sm font-semibold text-slate-900">
                        {item.title}
                      </h3>
                      <p className="text-sm text-slate-600 mt-1 leading-relaxed">
                        {item.body}
                      </p>
                      <p className="text-xs text-slate-500 mt-2">
                        Audience:{' '}
                        {item.targetRole === 'all'
                          ? 'All Campus'
                          : ACCOUNT_TYPE_META[item.targetRole].label}{' '}
                        · Posted by {item.authorName}
                      </p>
                    </div>
                    {canDelete && (
                      <button
                        type="button"
                        onClick={() => handleDeleteAnnouncement(item.id)}
                        aria-label={`Delete announcement ${item.title}`}
                        className="p-2 text-slate-400 hover:text-red-700 transition-colors shrink-0"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {activeSection === 'operations' && (
        <div className="space-y-6">
          <WeeklyScheduleBoard
            courses={courses}
            title="All-Campus Weekly Schedule (Monday – Sunday)"
            subtitle="Monday through Sunday class schedule across all college programs"
          />

          <section className="grid lg:grid-cols-2 gap-6">
            <div className="bg-white border border-slate-200 rounded-xl">
              <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <BookOpen className="w-4 h-4 text-slate-500" />
                  <h2 className="font-display text-base font-semibold text-slate-900">
                    College Course Catalog Overview
                  </h2>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span className="font-mono-tabular text-xs text-slate-500">
                    {courses.length} courses
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowCsvImportModal(true)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-blue-800 bg-blue-50 hover:bg-blue-100 rounded-md transition-colors whitespace-nowrap"
                  >
                    <Upload className="w-3 h-3" />
                    Upload CSV
                  </button>
                </div>
              </div>

              {editingCourseId && (
                <form
                  onSubmit={handleSaveCourseEdit}
                  className="p-6 border-b border-slate-200 bg-slate-50/70 space-y-4"
                >
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-slate-900">
                      Edit College Subject & Schedule
                    </h3>
                    <button
                      type="button"
                      onClick={() => setEditingCourseId(null)}
                      className="text-xs text-slate-500 hover:text-slate-900"
                    >
                      Close
                    </button>
                  </div>
                  <div className="grid sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Course Code
                      </label>
                      <input
                        type="text"
                        required
                        minLength={VALIDATION_LIMITS.COURSE_CODE_MIN}
                        maxLength={VALIDATION_LIMITS.COURSE_CODE_MAX}
                        value={editCourseCode}
                        onChange={(e) => setEditCourseCode(e.target.value)}
                        className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        College Course Name
                      </label>
                      <input
                        type="text"
                        required
                        minLength={VALIDATION_LIMITS.COURSE_TITLE_MIN}
                        maxLength={VALIDATION_LIMITS.COURSE_TITLE_MAX}
                        value={editCourseTitle}
                        onChange={(e) => setEditCourseTitle(e.target.value)}
                        className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        College Program / Department
                      </label>
                      <input
                        type="text"
                        list="admin-college-programs-list"
                        required
                        minLength={2}
                        maxLength={VALIDATION_LIMITS.COURSE_DEPT_MAX}
                        value={editCourseDept}
                        onChange={(e) => setEditCourseDept(e.target.value)}
                        className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800"
                      />
                      <datalist id="admin-college-programs-list">
                        {COLLEGE_PROGRAMS.map((prog) => (
                          <option key={prog} value={prog} />
                        ))}
                      </datalist>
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
                        value={editCourseCapacity}
                        onChange={(e) => setEditCourseCapacity(Number(e.target.value))}
                        className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Building (1 – 5)
                      </label>
                      <select
                        aria-label="Edit course building"
                        value={editCourseBuilding}
                        onChange={(e) => setEditCourseBuilding(e.target.value)}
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
                        aria-label="Edit course room"
                        value={editCourseRoom}
                        onChange={(e) => setEditCourseRoom(e.target.value)}
                        className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800"
                      >
                        {BUILDING_ROOM_NUMBERS.map((r) => (
                          <option key={r} value={r}>
                            {r}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div className="space-y-4">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1.5">
                        Class Days (Monday – Sunday)
                      </label>
                      <div className="flex flex-wrap gap-1.5">
                        {WEEKDAYS.map((day) => {
                          const active = editCourseDays.includes(day);
                          return (
                            <button
                              key={day}
                              type="button"
                              onClick={() => toggleEditCourseDay(day)}
                              className={`px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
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
                    </div>
                    <div className="grid sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Start Time
                        </label>
                        <select
                          aria-label="Edit course start time"
                          value={editStartMinutes}
                          onChange={(e) => {
                            const nextStart = Number(e.target.value);
                            setEditStartMinutes(nextStart);
                            if (editEndMinutes <= nextStart) {
                              setEditEndMinutes(Math.min(1170, nextStart + 60));
                            }
                          }}
                          className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800"
                        >
                          {TIME_PICKER_OPTIONS.slice(0, -1).map((opt) => (
                            <option key={opt.minutes} value={opt.minutes}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          End Time
                        </label>
                        <select
                          aria-label="Edit course end time"
                          value={editEndMinutes}
                          onChange={(e) => setEditEndMinutes(Number(e.target.value))}
                          className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800"
                        >
                          {TIME_PICKER_OPTIONS.filter(
                            (opt) => opt.minutes > editStartMinutes
                          ).map((opt) => (
                            <option key={opt.minutes} value={opt.minutes}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </div>
                  {editCourseConflicts.length > 0 && (
                    <div className="rounded-lg border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-950 space-y-2">
                      <div className="flex items-start gap-2">
                        <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                        <div className="space-y-1">
                          <p className="font-semibold">
                            Schedule conflict detected ({editCourseConflicts.length})
                          </p>
                          <ul className="space-y-0.5 text-amber-900">
                            {editCourseConflicts.slice(0, 4).map((c, idx) => (
                              <li key={`${c.type}_${c.courseId}_${c.day}_${idx}`}>
                                • {c.detail}
                              </li>
                            ))}
                            {editCourseConflicts.length > 4 && (
                              <li>
                                • +{editCourseConflicts.length - 4} additional conflict(s)
                              </li>
                            )}
                          </ul>
                        </div>
                      </div>
                      <label className="inline-flex items-center gap-2 pt-1 font-medium text-amber-950 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={allowEditConflictOverride}
                          onChange={(e) => setAllowEditConflictOverride(e.target.checked)}
                          className="rounded border-amber-400 text-amber-700 focus:ring-amber-600"
                        />
                        <span>Save despite room/teacher schedule conflict</span>
                      </label>
                    </div>
                  )}
                  {courseEditError && (
                    <p className="text-xs text-red-700">{courseEditError}</p>
                  )}
                  <div className="flex justify-end gap-3">
                    <button
                      type="button"
                      onClick={() => setEditingCourseId(null)}
                      className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={savingCourseEdit}
                      className="px-4 py-2 text-xs font-medium text-white bg-blue-800 rounded-lg hover:bg-blue-900 disabled:opacity-60"
                    >
                      {savingCourseEdit ? 'Saving...' : 'Save Course Changes'}
                    </button>
                  </div>
                </form>
              )}

              {courses.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500">
                  No courses created by faculty yet.
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {courses.map((c) => (
                    <div
                      key={c.id}
                      className="px-6 py-3.5 flex items-center justify-between gap-4"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-900 truncate">
                          {c.code} · {c.title}
                        </p>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {c.department}
                          {c.room ? ` · ${c.room}` : ''} · {c.teacherName} · {c.schedule}
                        </p>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <span className="font-mono-tabular text-xs text-slate-600">
                          Cap {c.capacity}
                        </span>
                        <button
                          type="button"
                          onClick={() => openEditCourse(c)}
                          aria-label={`Edit course ${c.code}`}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors"
                        >
                          <Pencil className="w-3 h-3" />
                          Edit
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-white border border-slate-200 rounded-xl">
              <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <ClipboardList className="w-4 h-4 text-slate-500" />
                  <h2 className="font-display text-base font-semibold text-slate-900">
                    Staff Operations Queue
                  </h2>
                </div>
                <span className="font-mono-tabular text-xs text-slate-500">
                  {tasks.length} tickets
                </span>
              </div>
              {tasks.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500">
                  No operational tickets logged.
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {tasks.map((t) => (
                    <div
                      key={t.id}
                      className="px-6 py-3.5 flex items-center justify-between gap-4"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-900 truncate">
                          {t.title}
                        </p>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {t.category} · {t.priority} · Due {t.dueDate}
                        </p>
                      </div>
                      <span className="text-xs font-medium text-slate-700 capitalize shrink-0">
                        {t.status.replace('_', ' ')}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
        </div>
      )}

      <AdminCsvImportModal
        open={showCsvImportModal}
        onClose={() => setShowCsvImportModal(false)}
        profile={profile}
        isDemoSession={isDemoSession}
        isBootstrappedAdmin={isBootstrappedAdmin}
        allowInvites={hasElevatedDirectoryAccess}
        existingCourses={courses}
        existingUsers={users}
        existingInvites={invites}
      />
    </DashboardShell>
  );
}
