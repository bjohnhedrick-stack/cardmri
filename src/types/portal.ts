import type { Timestamp } from 'firebase/firestore';

export type AccountType = 'admin' | 'staff' | 'teacher' | 'student';
export type UserStatus = 'active' | 'pending' | 'suspended';
export type CourseStatus = 'active' | 'archived';
export type EnrollmentStatus = 'pending' | 'enrolled' | 'completed' | 'dropped';
export type AttendanceStatus = 'present' | 'late' | 'absent' | 'excused';
export type TaskCategory = 'Facilities' | 'Admissions' | 'IT Support' | 'Registrar';
export type TaskPriority = 'Low' | 'Normal' | 'High' | 'Urgent';
export type TaskStatus = 'open' | 'in_progress' | 'resolved';
export type AnnouncementTarget = 'all' | AccountType;
export type ScholarshipStatus = 'open' | 'closed';
export type ScholarshipApplicationStatus =
  | 'submitted'
  | 'under_review'
  | 'approved'
  | 'needs_revision'
  | 'rejected';

export const WEEKDAYS = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
] as const;

export type Weekday = (typeof WEEKDAYS)[number];

export const WEEKDAY_SHORT: Record<Weekday, string> = {
  Monday: 'Mon',
  Tuesday: 'Tue',
  Wednesday: 'Wed',
  Thursday: 'Thu',
  Friday: 'Fri',
  Saturday: 'Sat',
  Sunday: 'Sun',
};

export const COLLEGE_PROGRAMS = [
  'BSCrim - BS in Criminology',
  'BSIS - BS in Information Systems',
  'BSA - BS in Accountancy',
  'BSAIS - BS in Accounting Information System',
  'BSTM - BS in Tourism Management',
  'BSE - BS in Entrepreneurship',
] as const;

export const CAMPUS_BUILDINGS = [
  'Building 1',
  'Building 2',
  'Building 3',
  'Building 4',
  'Building 5',
] as const;

export type CampusBuilding = (typeof CAMPUS_BUILDINGS)[number];

export const BUILDING_ROOM_NUMBERS = Array.from(
  { length: 15 },
  (_, index) => `Room ${index + 1}`
);

export const ALL_CAMPUS_ROOMS: string[] = CAMPUS_BUILDINGS.flatMap((building) =>
  BUILDING_ROOM_NUMBERS.map((room) => `${building} - ${room}`)
);

export const BOOTSTRAPPED_ADMIN_EMAIL = 'admin@cmdi.edu.ph';
export const REQUIRED_EMAIL_DOMAIN = '@cmdi.edu.ph';

export const ADMIN_ACCOUNT_CONFIG = {
  email: BOOTSTRAPPED_ADMIN_EMAIL,
  defaultPasscode: 'CmdiAdmin2026',
  displayName: 'CMDI Administrator',
  department: 'Office of Administration',
} as const;

export function isValidInstitutionEmail(email: string): boolean {
  const clean = email.trim().toLowerCase();
  return /^[^@\s]+@cmdi\.edu\.ph$/.test(clean) && clean.length >= 13 && clean.length <= 120;
}

// Blueprint-synchronized validation constants
export const VALIDATION_LIMITS = {
  ID_PATTERN: /^[a-zA-Z0-9_-]+$/,
  ID_MAX: 128,
  DISPLAY_NAME_MIN: 2,
  DISPLAY_NAME_MAX: 80,
  DEPARTMENT_MIN: 1,
  DEPARTMENT_MAX: 80,
  EMAIL_MIN: 13,
  EMAIL_MAX: 120,
  PERSONAL_GMAIL_MAX: 120,
  CONTACT_NUMBER_MIN: 7,
  CONTACT_NUMBER_MAX: 24,
  TEACHER_INFO_MAX: 160,
  STUDENT_INFO_MAX: 160,
  PHOTO_DATA_URL_MAX: 32768,
  COURSE_CODE_MIN: 2,
  COURSE_CODE_MAX: 20,
  COURSE_TITLE_MIN: 2,
  COURSE_TITLE_MAX: 100,
  COURSE_DEPT_MIN: 2,
  COURSE_DEPT_MAX: 60,
  COURSE_ROOM_MAX: 60,
  COURSE_SCHEDULE_MIN: 2,
  COURSE_SCHEDULE_MAX: 400,
  COURSE_CAPACITY_MIN: 1,
  COURSE_CAPACITY_MAX: 500,
  GRADE_MIN: 1,
  GRADE_MAX: 16,
  TASK_TITLE_MIN: 2,
  TASK_TITLE_MAX: 120,
  TASK_DUE_MIN: 4,
  TASK_DUE_MAX: 20,
  ANNOUNCEMENT_TITLE_MIN: 2,
  ANNOUNCEMENT_TITLE_MAX: 120,
  ANNOUNCEMENT_BODY_MIN: 2,
  ANNOUNCEMENT_BODY_MAX: 1000,
  SCHOLARSHIP_TITLE_MIN: 2,
  SCHOLARSHIP_TITLE_MAX: 120,
  SCHOLARSHIP_DESC_MIN: 2,
  SCHOLARSHIP_DESC_MAX: 500,
  SCHOLARSHIP_PROGRAM_MIN: 2,
  SCHOLARSHIP_PROGRAM_MAX: 80,
  SCHOLARSHIP_BENEFIT_MIN: 2,
  SCHOLARSHIP_BENEFIT_MAX: 120,
  SCHOLARSHIP_DEADLINE_MIN: 4,
  SCHOLARSHIP_DEADLINE_MAX: 20,
  SCHOLARSHIP_REQ_MIN: 2,
  SCHOLARSHIP_REQ_MAX: 120,
  SCHOLARSHIP_REQ_COUNT_MAX: 10,
  SCHOLARSHIP_ATTACHMENT_NAME_MAX: 120,
  SCHOLARSHIP_REQ_NOTE_MAX: 300,
  SCHOLARSHIP_NOTES_MAX: 500,
  RATING_SCORE_MIN: 1,
  RATING_SCORE_MAX: 5,
  RATING_COMMENT_MAX: 500,
} as const;

export const ACCOUNT_TYPE_META: Record<
  AccountType,
  {
    label: string;
    shortTitle: string;
    description: string;
    defaultDepartment: string;
    departmentPlaceholder: string;
    departmentLabel: string;
    dashboardRoute: string;
  }
> = {
  admin: {
    label: 'Admin',
    shortTitle: 'Administration',
    description: 'Manage campus accounts, system announcements, and institutional oversight.',
    defaultDepartment: 'Office of Administration',
    departmentPlaceholder: 'e.g. Office of Administration',
    departmentLabel: 'Administrative Unit',
    dashboardRoute: '#/dashboard/admin',
  },
  staff: {
    label: 'Staff',
    shortTitle: 'Operations & Staff',
    description: 'Handle facilities, admissions, IT support, and registrar requests.',
    defaultDepartment: 'Campus Operations',
    departmentPlaceholder: 'e.g. Registrar Office or Facilities',
    departmentLabel: 'Operations Department',
    dashboardRoute: '#/dashboard/staff',
  },
  teacher: {
    label: 'Teacher',
    shortTitle: 'Faculty Portal',
    description: 'Create courses, manage student rosters, and record grades & attendance.',
    defaultDepartment: 'Mathematics & Sciences',
    departmentPlaceholder: 'e.g. Mathematics & Sciences',
    departmentLabel: 'Academic Department',
    dashboardRoute: '#/dashboard/teacher',
  },
  student: {
    label: 'Student',
    shortTitle: 'Student Portal',
    description: 'Enroll in courses, review academic grades, and track attendance.',
    defaultDepartment: 'BSIS - BS in Information Systems',
    departmentPlaceholder: 'e.g. BSIS - BS in Information Systems',
    departmentLabel: 'College Course / Program',
    dashboardRoute: '#/dashboard/student',
  },
};

export interface UserProfile {
  uid: string;
  displayName: string;
  accountType: AccountType;
  department: string;
  teacherInfo?: string;
  studentInfo?: string;
  photoDataUrl?: string;
  status: UserStatus;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface UserPrivateInfo {
  uid: string;
  email: string;
  personalGmail?: string;
  contactNumber?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Course {
  id: string;
  code: string;
  title: string;
  department: string;
  room?: string;
  schedule: string;
  teacherId: string;
  teacherName: string;
  teacherInfo?: string;
  teacherGmail?: string;
  teacherContact?: string;
  teacherPhoto?: string;
  capacity: number;
  status: CourseStatus;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Enrollment {
  id: string;
  courseId: string;
  courseCode: string;
  courseTitle: string;
  studentId: string;
  studentName: string;
  studentDepartment?: string;
  studentInfo?: string;
  studentGmail?: string;
  studentContact?: string;
  studentPhoto?: string;
  teacherId: string;
  grade: string;
  attendancePct: number;
  status: EnrollmentStatus;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface StaffTask {
  id: string;
  title: string;
  category: TaskCategory;
  priority: TaskPriority;
  status: TaskStatus;
  assigneeId: string;
  assigneeName: string;
  createdBy: string;
  dueDate: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Announcement {
  id: string;
  title: string;
  body: string;
  targetRole: AnnouncementTarget;
  authorId: string;
  authorName: string;
  authorRole: AccountType;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface RoleInvite {
  id: string;
  email: string;
  displayName: string;
  accountType: 'staff' | 'teacher';
  department: string;
  status: 'pending' | 'claimed';
  createdBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface AttendanceRecord {
  id: string;
  courseId: string;
  courseCode: string;
  courseTitle: string;
  studentId: string;
  studentName: string;
  teacherId: string;
  date: string;
  status: AttendanceStatus;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Scholarship {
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
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface ScholarshipRequirementSubmission {
  requirement: string;
  attachmentName?: string;
  attachmentDataUrl?: string;
  notes?: string;
}

export interface ScholarshipApplication {
  id: string;
  scholarshipId: string;
  scholarshipTitle: string;
  staffId: string;
  studentId: string;
  studentName: string;
  studentDepartment: string;
  studentGmail?: string;
  studentContact?: string;
  submittedRequirements: ScholarshipRequirementSubmission[];
  notes?: string;
  reviewNote?: string;
  reviewedBy?: string;
  status: ScholarshipApplicationStatus;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export const TEACHER_RATING_HIGHLIGHTS = [
  'High Teaching Effort',
  'Clear Explanations',
  'Very Supportive',
  'Fair & Approachable',
  'Engaging Classes',
  'Well-Prepared',
] as const;

export type TeacherRatingHighlight = (typeof TEACHER_RATING_HIGHLIGHTS)[number];

export type TeacherRatingCriterionKey =
  | 'effortRating'
  | 'clarityRating'
  | 'supportRating'
  | 'fairnessRating'
  | 'engagementRating';

export const TEACHER_RATING_CRITERIA: {
  key: TeacherRatingCriterionKey;
  label: string;
  shortLabel: string;
  description: string;
}[] = [
  {
    key: 'effortRating',
    label: 'Teaching Effort & Dedication',
    shortLabel: 'Effort',
    description: 'Preparation, enthusiasm, and willingness to go the extra mile for students',
  },
  {
    key: 'clarityRating',
    label: 'Lesson Clarity & Explanations',
    shortLabel: 'Clarity',
    description: 'Clear explanations, organized lessons, and helpful examples',
  },
  {
    key: 'supportRating',
    label: 'Student Support & Responsiveness',
    shortLabel: 'Support',
    description: 'Approachability for questions, consultations, and academic guidance',
  },
  {
    key: 'fairnessRating',
    label: 'Fairness & Punctuality',
    shortLabel: 'Fairness',
    description: 'Fair grading, consistent class punctuality, and respectful environment',
  },
  {
    key: 'engagementRating',
    label: 'Class Engagement & Motivation',
    shortLabel: 'Engagement',
    description: 'Interactive discussions, keeping classes lively, and encouraging learning',
  },
];

export interface TeacherRating {
  id: string;
  teacherId: string;
  teacherName: string;
  courseId: string;
  courseCode: string;
  courseTitle: string;
  studentId: string;
  studentName: string;
  effortRating: number;
  clarityRating: number;
  supportRating: number;
  fairnessRating: number;
  engagementRating: number;
  wouldRecommend: boolean;
  isAnonymous: boolean;
  highlight?: TeacherRatingHighlight | '';
  comment?: string;
  status: 'published';
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export function computeSingleRatingOverall(
  rating: Pick<
    TeacherRating,
    | 'effortRating'
    | 'clarityRating'
    | 'supportRating'
    | 'fairnessRating'
    | 'engagementRating'
  >
): number {
  const sum =
    rating.effortRating +
    rating.clarityRating +
    rating.supportRating +
    rating.fairnessRating +
    rating.engagementRating;
  return Number((sum / 5).toFixed(1));
}

export interface TeacherRatingSummary {
  count: number;
  overallAvg: number;
  effortAvg: number;
  clarityAvg: number;
  supportAvg: number;
  fairnessAvg: number;
  engagementAvg: number;
  recommendPct: number;
  topHighlights: { label: TeacherRatingHighlight; count: number }[];
}

export function summarizeTeacherRatings(
  ratings: TeacherRating[]
): TeacherRatingSummary {
  const count = ratings.length;
  if (count === 0) {
    return {
      count: 0,
      overallAvg: 0,
      effortAvg: 0,
      clarityAvg: 0,
      supportAvg: 0,
      fairnessAvg: 0,
      engagementAvg: 0,
      recommendPct: 0,
      topHighlights: [],
    };
  }
  let effortSum = 0;
  let claritySum = 0;
  let supportSum = 0;
  let fairnessSum = 0;
  let engagementSum = 0;
  let recCount = 0;
  const highlightCounts = new Map<TeacherRatingHighlight, number>();

  for (const r of ratings) {
    effortSum += r.effortRating;
    claritySum += r.clarityRating;
    supportSum += r.supportRating;
    fairnessSum += r.fairnessRating;
    engagementSum += r.engagementRating;
    if (r.wouldRecommend) recCount += 1;
    if (r.highlight) {
      highlightCounts.set(
        r.highlight,
        (highlightCounts.get(r.highlight) || 0) + 1
      );
    }
  }

  const round1 = (val: number) => Number((val / count).toFixed(1));
  const effortAvg = round1(effortSum);
  const clarityAvg = round1(claritySum);
  const supportAvg = round1(supportSum);
  const fairnessAvg = round1(fairnessSum);
  const engagementAvg = round1(engagementSum);
  const overallAvg = Number(
    ((effortSum + claritySum + supportSum + fairnessSum + engagementSum) / (count * 5)).toFixed(1)
  );
  const recommendPct = Math.round((recCount / count) * 100);
  const topHighlights = Array.from(highlightCounts.entries())
    .map(([label, hCount]) => ({ label, count: hCount }))
    .sort((a, b) => b.count - a.count);

  return {
    count,
    overallAvg,
    effortAvg,
    clarityAvg,
    supportAvg,
    fairnessAvg,
    engagementAvg,
    recommendPct,
    topHighlights,
  };
}

export function parseCourseDays(schedule: string): Weekday[] {
  const lower = schedule.toLowerCase();
  const matched: Weekday[] = [];
  for (const day of WEEKDAYS) {
    const full = day.toLowerCase();
    const short = WEEKDAY_SHORT[day].toLowerCase();
    const regex = new RegExp(`\\b(${full}|${short})\\b`, 'i');
    if (regex.test(lower)) {
      matched.push(day);
    }
  }
  return matched;
}

export function extractScheduleTime(schedule: string): string {
  const parts = schedule.split('·');
  if (parts.length > 1) {
    return parts.slice(1).join('·').trim();
  }
  return schedule.trim() || '9:00 AM - 10:30 AM';
}

export interface DayTimeSlot {
  day: Weekday;
  startMin: number;
  endMin: number;
}

export interface ParsedScheduleEntry extends DayTimeSlot {
  startSlot: number;
  endSlot: number;
  timeLabel: string;
}

export function formatScheduleString(days: Weekday[], time: string): string {
  const cleanTime = time.trim() || '9:00 AM - 10:30 AM';
  if (days.length === 0) {
    return cleanTime.slice(0, VALIDATION_LIMITS.COURSE_SCHEDULE_MAX);
  }
  const ordered = WEEKDAYS.filter((d) => days.includes(d));
  const dayStr =
    ordered.length <= 2
      ? ordered.join(', ')
      : ordered.map((d) => WEEKDAY_SHORT[d]).join(', ');
  const combined = `${dayStr} · ${cleanTime}`;
  if (combined.length <= VALIDATION_LIMITS.COURSE_SCHEDULE_MAX) {
    return combined;
  }
  const shortCombined = `${ordered.map((d) => WEEKDAY_SHORT[d]).join(',')} · ${cleanTime}`;
  return shortCombined.slice(0, VALIDATION_LIMITS.COURSE_SCHEDULE_MAX);
}

export function formatDayScheduleSlots(slots: DayTimeSlot[]): string {
  const byDay = new Map<Weekday, { startMin: number; endMin: number }[]>();
  const seen = new Set<string>();

  for (const slot of slots) {
    if (slot.endMin <= slot.startMin) continue;
    const key = `${slot.day}_${slot.startMin}_${slot.endMin}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const list = byDay.get(slot.day) ?? [];
    list.push({ startMin: slot.startMin, endMin: slot.endMin });
    byDay.set(slot.day, list);
  }

  const orderedDays = WEEKDAYS.filter((day) => (byDay.get(day)?.length ?? 0) > 0);
  if (orderedDays.length === 0) {
    return '';
  }

  const groups: {
    signature: string;
    ranges: { startMin: number; endMin: number }[];
    days: Weekday[];
  }[] = [];

  for (const day of orderedDays) {
    const ranges = (byDay.get(day) ?? []).sort(
      (a, b) => a.startMin - b.startMin || a.endMin - b.endMin
    );
    const signature = ranges.map((r) => `${r.startMin}-${r.endMin}`).join('|');
    const existing = groups.find((g) => g.signature === signature);
    if (existing) {
      existing.days.push(day);
    } else {
      groups.push({ signature, ranges, days: [day] });
    }
  }

  if (groups.length === 1 && groups[0].ranges.length === 1) {
    const only = groups[0];
    const r = only.ranges[0];
    return formatScheduleString(
      only.days,
      `${minutesToTimeLabel(r.startMin)} - ${minutesToTimeLabel(r.endMin)}`
    );
  }

  const parts = groups.map((g) => {
    const dayStr =
      groups.length === 1 && g.days.length <= 2
        ? g.days.join(', ')
        : g.days.map((d) => WEEKDAY_SHORT[d]).join(', ');
    const timeStr = g.ranges
      .map((r) => `${minutesToTimeLabel(r.startMin)} - ${minutesToTimeLabel(r.endMin)}`)
      .join(', ');
    return `${dayStr} · ${timeStr}`;
  });
  return parts.join('; ').slice(0, VALIDATION_LIMITS.COURSE_SCHEDULE_MAX);
}

export function computeAttendancePct(
  records: Pick<AttendanceRecord, 'status'>[]
): number {
  if (records.length === 0) return 100;
  const total = records.reduce((sum, rec) => {
    if (rec.status === 'present' || rec.status === 'excused') return sum + 100;
    if (rec.status === 'late') return sum + 75;
    return sum;
  }, 0);
  return Math.round(total / records.length);
}

export interface CmdiTimeSlot {
  index: number;
  startMin: number;
  endMin: number;
  label: string;
}

function formatShortHourMin(totalMin: number): string {
  const h24 = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(m).padStart(2, '0')}`;
}

export function minutesToTimeLabel(totalMin: number): string {
  const h24 = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  const period = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${period}`;
}

// 7:00 AM (420) to 7:30 PM (1170) in 30-minute intervals (25 slots matching CMDI timetable)
export const CMDI_TIME_SLOTS: CmdiTimeSlot[] = Array.from({ length: 25 }, (_, index) => {
  const startMin = 420 + index * 30;
  const endMin = startMin + 30;
  return {
    index,
    startMin,
    endMin,
    label: `${formatShortHourMin(startMin)}-${formatShortHourMin(endMin)}`,
  };
});

export const TIME_PICKER_OPTIONS: { minutes: number; label: string }[] = Array.from(
  { length: 26 },
  (_, index) => {
    const minutes = 420 + index * 30;
    return { minutes, label: minutesToTimeLabel(minutes) };
  }
);

function parseTimeToken(
  token: string,
  hintMeridiem?: 'AM' | 'PM',
  minAfter?: number
): number | null {
  const match = token.trim().match(/^(\d{1,2})(?::(\d{2}))?\s*(AM|PM)?$/i);
  if (!match) return null;
  let hours = Number(match[1]);
  const minutes = Number(match[2] ?? '0');
  if (hours < 1 || hours > 23 || minutes < 0 || minutes >= 60) return null;

  const explicitMeridiem = match[3]?.toUpperCase() as 'AM' | 'PM' | undefined;
  if (explicitMeridiem) {
    if (explicitMeridiem === 'AM' && hours === 12) hours = 0;
    if (explicitMeridiem === 'PM' && hours < 12) hours += 12;
  } else if (hours <= 12) {
    if (hintMeridiem === 'PM' && hours < 12) {
      hours += 12;
    } else if (!hintMeridiem) {
      // Infer CMDI class hours (7:00 AM - 7:30 PM)
      if (hours >= 1 && hours <= 6) {
        hours += 12;
      } else if (hours === 7 && typeof minAfter === 'number' && minAfter >= 720) {
        hours += 12;
      }
    }
  }
  return hours * 60 + minutes;
}

function normalizeParsedRange(
  startMin: number | null,
  endMin: number | null
): { startMin: number; endMin: number; startSlot: number; endSlot: number } | null {
  if (startMin === null || endMin === null || endMin <= startMin) {
    return null;
  }
  // Must overlap CMDI window 7:00 AM (420) to 7:30 PM (1170)
  if (endMin <= 420 || startMin >= 1170) {
    return null;
  }

  const clampedStart = Math.max(420, startMin);
  const clampedEnd = Math.min(1170, endMin);
  const startSlot = Math.max(0, Math.min(24, Math.floor((clampedStart - 420) / 30)));
  const endSlot = Math.max(startSlot + 1, Math.min(25, Math.ceil((clampedEnd - 420) / 30)));

  return {
    startMin: clampedStart,
    endMin: clampedEnd,
    startSlot,
    endSlot,
  };
}

function parseSegmentTimeRanges(
  segment: string
): { startMin: number; endMin: number; startSlot: number; endSlot: number }[] {
  const timePart = extractScheduleTime(segment);
  const matches = Array.from(
    timePart.matchAll(
      /(\d{1,2}(?::\d{2})?\s*(?:AM|PM)?)\s*[-–to]+\s*(\d{1,2}(?::\d{2})?\s*(?:AM|PM)?)/gi
    )
  );

  const ranges: {
    startMin: number;
    endMin: number;
    startSlot: number;
    endSlot: number;
  }[] = [];

  for (const rangeMatch of matches) {
    const startToken = rangeMatch[1];
    const endToken = rangeMatch[2];
    const startMeridiemMatch = startToken.match(/(AM|PM)/i);
    const endMeridiemMatch = endToken.match(/(AM|PM)/i);

    const inferredStartHint = startMeridiemMatch
      ? undefined
      : (endMeridiemMatch?.[1].toUpperCase() as 'AM' | 'PM' | undefined);

    const startMin = parseTimeToken(startToken, inferredStartHint);
    let endMin: number | null = null;
    if (startMin !== null) {
      const startH12 = Math.floor(startMin / 60) % 12 || 12;
      const endRawHour = Number(endToken.match(/^(\d{1,2})/)?.[1] ?? '0');
      const endHint =
        !endMeridiemMatch && startMin >= 720 && endRawHour >= 1 && endRawHour <= 7
          ? 'PM'
          : !endMeridiemMatch && startMin < 720 && endRawHour >= startH12 && endRawHour < 12
          ? 'AM'
          : undefined;
      endMin = parseTimeToken(endToken, endHint, startMin);
    }

    const normalized = normalizeParsedRange(startMin, endMin);
    if (normalized) {
      ranges.push(normalized);
    }
  }

  if (ranges.length === 0) {
    const singleMatch = timePart.match(/(\d{1,2}(?::\d{2})?\s*(?:AM|PM)?)/i);
    if (singleMatch) {
      const startMin = parseTimeToken(singleMatch[1]);
      const normalized = normalizeParsedRange(
        startMin,
        startMin !== null ? startMin + 60 : null
      );
      if (normalized) ranges.push(normalized);
    }
  }

  return ranges;
}

export function parseScheduleTimeRange(
  schedule: string
): { startMin: number; endMin: number; startSlot: number; endSlot: number } | null {
  const segments = schedule
    .split(/[;\n|]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  for (const segment of segments) {
    const ranges = parseSegmentTimeRanges(segment);
    if (ranges.length > 0) return ranges[0];
  }
  const fallback = parseSegmentTimeRanges(schedule);
  return fallback[0] ?? null;
}

export function parseScheduleEntries(schedule: string): ParsedScheduleEntry[] {
  const segments = schedule
    .split(/[;\n|]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const entries: ParsedScheduleEntry[] = [];
  const seenKeys = new Set<string>();

  for (const segment of segments) {
    const days = parseCourseDays(segment);
    const ranges = parseSegmentTimeRanges(segment);
    if (days.length === 0 || ranges.length === 0) continue;

    for (const range of ranges) {
      const timeLabel = `${minutesToTimeLabel(range.startMin)} - ${minutesToTimeLabel(range.endMin)}`;
      for (const day of days) {
        const key = `${day}_${range.startMin}_${range.endMin}`;
        if (seenKeys.has(key)) continue;
        seenKeys.add(key);
        entries.push({
          day,
          startMin: range.startMin,
          endMin: range.endMin,
          startSlot: range.startSlot,
          endSlot: range.endSlot,
          timeLabel,
        });
      }
    }
  }

  return entries;
}

export function getProgramShortLabel(program: string): string {
  const dashIdx = program.indexOf(' - ');
  if (dashIdx > 0) return program.slice(0, dashIdx).trim();
  return program;
}

export function formatBuildingRoom(building: string, roomNumber: string): string {
  return `${building} - ${roomNumber}`.slice(0, VALIDATION_LIMITS.COURSE_ROOM_MAX);
}

export function parseBuildingFromRoom(roomValue?: string): string {
  if (!roomValue) return CAMPUS_BUILDINGS[0];
  const matched = CAMPUS_BUILDINGS.find((b) =>
    roomValue.toLowerCase().startsWith(b.toLowerCase())
  );
  return matched || CAMPUS_BUILDINGS[0];
}

export function parseRoomNumberFromRoom(roomValue?: string): string {
  if (!roomValue) return BUILDING_ROOM_NUMBERS[0];
  const match = roomValue.match(/Room\s+(\d{1,2})/i);
  if (match) {
    const num = Number(match[1]);
    if (num >= 1 && num <= 15) return `Room ${num}`;
  }
  return BUILDING_ROOM_NUMBERS[0];
}

export function emailToInviteId(email: string): string {
  return email
    .trim()
    .toLowerCase()
    .replace(/[^a-zA-Z0-9]/g, '_')
    .slice(0, VALIDATION_LIMITS.ID_MAX);
}

export interface ScheduleConflict {
  type: 'room' | 'teacher';
  courseId: string;
  courseCode: string;
  courseTitle: string;
  day: Weekday;
  timeLabel: string;
  detail: string;
}

export function findCourseScheduleConflicts(params: {
  courses: Course[];
  candidateSlots: DayTimeSlot[];
  room: string;
  teacherId?: string;
  excludeCourseId?: string | null;
}): ScheduleConflict[] {
  const { courses, candidateSlots, room, teacherId, excludeCourseId } = params;
  if (candidateSlots.length === 0) return [];
  const cleanRoom = room.trim().toLowerCase();
  const conflicts: ScheduleConflict[] = [];
  const seen = new Set<string>();

  for (const existing of courses) {
    if (existing.status !== 'active') continue;
    if (excludeCourseId && existing.id === excludeCourseId) continue;

    const sameRoom = Boolean(
      cleanRoom && existing.room?.trim().toLowerCase() === cleanRoom
    );
    const sameTeacher = Boolean(teacherId && existing.teacherId === teacherId);
    if (!sameRoom && !sameTeacher) continue;

    const existingEntries = parseScheduleEntries(existing.schedule);
    for (const candidate of candidateSlots) {
      if (candidate.endMin <= candidate.startMin) continue;
      for (const entry of existingEntries) {
        if (entry.day !== candidate.day) continue;
        const overlaps =
          candidate.startMin < entry.endMin && entry.startMin < candidate.endMin;
        if (!overlaps) continue;

        if (sameRoom) {
          const key = `room_${existing.id}_${entry.day}_${entry.startMin}`;
          if (!seen.has(key)) {
            seen.add(key);
            conflicts.push({
              type: 'room',
              courseId: existing.id,
              courseCode: existing.code,
              courseTitle: existing.title,
              day: entry.day,
              timeLabel: entry.timeLabel,
              detail: `${room} is already booked by ${existing.code} (${existing.title}) on ${entry.day} ${entry.timeLabel}`,
            });
          }
        }
        if (sameTeacher) {
          const key = `teacher_${existing.id}_${entry.day}_${entry.startMin}`;
          if (!seen.has(key)) {
            seen.add(key);
            conflicts.push({
              type: 'teacher',
              courseId: existing.id,
              courseCode: existing.code,
              courseTitle: existing.title,
              day: entry.day,
              timeLabel: entry.timeLabel,
              detail: `${existing.teacherName} is already scheduled for ${existing.code} (${existing.title}) on ${entry.day} ${entry.timeLabel}`,
            });
          }
        }
      }
    }
  }

  return conflicts;
}

const GRADE_POINTS: Record<string, number> = {
  A: 4.0,
  'A-': 3.7,
  'B+': 3.3,
  B: 3.0,
  'B-': 2.7,
  'C+': 2.3,
  C: 2.0,
};

export function computeStudentGpa(
  enrollments: Pick<Enrollment, 'grade' | 'status'>[]
): { gpa: number | null; gradedCount: number } {
  let sum = 0;
  let gradedCount = 0;
  for (const enr of enrollments) {
    if (enr.status === 'dropped' || enr.status === 'pending') continue;
    const pts = GRADE_POINTS[enr.grade];
    if (typeof pts === 'number') {
      sum += pts;
      gradedCount += 1;
    }
  }
  if (gradedCount === 0) return { gpa: null, gradedCount: 0 };
  return { gpa: Number((sum / gradedCount).toFixed(2)), gradedCount };
}

