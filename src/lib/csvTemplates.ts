import { COLLEGE_PROGRAMS } from '../types/portal';
import { downloadCsv } from './exportUtils';

const FIRST_NAMES = [
  'Jaiven', 'Camille', 'Hannah', 'Gabriel', 'Rafael', 'Sofia', 'Miguel', 'Marco',
  'Clarissa', 'Dante', 'Patricia', 'Alyssa', 'Daniel', 'Bianca', 'Joshua', 'Katrina',
  'Nathaniel', 'Angela', 'Christian', 'Beatrice', 'Lorenzo', 'Marielle', 'Paolo', 'Denise',
  'Rafaelo', 'Therese', 'Jericho', 'Mikaela', 'Vincent', 'Pauline', 'Francis', 'Samantha',
  'Andrei', 'Janine', 'Dominic', 'Kristine', 'Kenneth', 'Nicole', 'Sebastian', 'Cheska',
];

const LAST_NAMES = [
  'Burgos', 'Bautista', 'Villanueva', 'Soriano', 'Alcantara', 'Evangelista', 'Ramos', 'Pangilinan',
  'Mendoza', 'Navarro', 'Delos Reyes', 'Castillo', 'Fernandez', 'Mercado', 'Aquino', 'Santos',
  'Gonzales', 'Tolentino', 'Salazar', 'Valdez', 'Dizon', 'Pascual', 'Manalo', 'Vergara',
  'Magbanua', 'Ocampo', 'Cordero', 'Serrano', 'Rivera', 'Aguilar', 'Morales', 'Lim',
];

const STUDENT_YEAR_SECTIONS = [
  '1st Year · Section A',
  '1st Year · Section B',
  '2nd Year · Section A',
  '2nd Year · Section B',
  '3rd Year · Section A',
  '3rd Year · Section B',
  '4th Year · Section A',
  '4th Year · Section B',
];

const TEACHER_CREDENTIALS = [
  'Assistant Professor · MIT',
  'Associate Professor · CPA',
  'Senior Lecturer · MBA',
  'Instructor I · MSCS',
  'Professorial Lecturer · PhD',
  'Clinical / Field Instructor · RCrim',
  'Senior Faculty · CHP',
  'Faculty Adviser · LPT',
];

const TEACHER_DEPARTMENTS = [
  ...COLLEGE_PROGRAMS,
  'Mathematics & Sciences',
  'General Education & Humanities',
];

const SAMPLE_COURSES = [
  {
    program: 'BSIS - BS in Information Systems',
    code: 'IS201',
    title: 'Data Structures and Algorithms',
    room: 'Building 2 - Room 4',
    schedule: 'Mon, Wed · 8:00 AM - 9:30 AM',
    teacherName: 'Prof. Marco Villanueva',
    teacherEmail: 'marco.villanueva@cmdi.edu.ph',
  },
  {
    program: 'BSIS - BS in Information Systems',
    code: 'IS204',
    title: 'Information Management & Database Systems',
    room: 'Building 2 - Room 6',
    schedule: 'Tue, Thu · 10:00 AM - 11:30 AM',
    teacherName: 'Prof. Marco Villanueva',
    teacherEmail: 'marco.villanueva@cmdi.edu.ph',
  },
  {
    program: 'BSA - BS in Accountancy',
    code: 'ACC102',
    title: 'Intermediate Financial Accounting I',
    room: 'Building 1 - Room 2',
    schedule: 'Mon, Wed, Fri · 1:00 PM - 2:00 PM',
    teacherName: 'Prof. Clarissa Mendoza, CPA',
    teacherEmail: 'clarissa.mendoza@cmdi.edu.ph',
  },
  {
    program: 'BSAIS - BS in Accounting Information System',
    code: 'AIS201',
    title: 'Accounting Information Systems Controls',
    room: 'Building 3 - Room 8',
    schedule: 'Tue, Thu · 1:30 PM - 3:00 PM',
    teacherName: 'Prof. Clarissa Mendoza, CPA',
    teacherEmail: 'clarissa.mendoza@cmdi.edu.ph',
  },
  {
    program: 'BSCrim - BS in Criminology',
    code: 'CRIM105',
    title: 'Introduction to Criminology & Criminal Law',
    room: 'Building 4 - Room 10',
    schedule: 'Sat · 9:00 AM - 12:00 PM',
    teacherName: 'Prof. Dante Navarro',
    teacherEmail: 'dante.navarro@cmdi.edu.ph',
  },
  {
    program: 'BSTM - BS in Tourism Management',
    code: 'TM101',
    title: 'Macro Perspective of Tourism and Hospitality',
    room: 'Building 5 - Room 3',
    schedule: 'Fri · 9:00 AM - 12:00 PM',
    teacherName: 'Prof. Patricia Delos Reyes',
    teacherEmail: 'patricia.delosreyes@cmdi.edu.ph',
  },
  {
    program: 'BSE - BS in Entrepreneurship',
    code: 'ENT101',
    title: 'Entrepreneurial Mind & Venture Planning',
    room: 'Building 1 - Room 11',
    schedule: 'Tue, Thu · 8:00 AM - 9:30 AM',
    teacherName: 'Prof. Patricia Delos Reyes',
    teacherEmail: 'patricia.delosreyes@cmdi.edu.ph',
  },
  {
    program: 'BSIS - BS in Information Systems',
    code: 'IS301',
    title: 'Web Systems & Cloud Architecture',
    room: 'Building 2 - Room 5',
    schedule: 'Mon, Wed · 1:30 PM - 3:00 PM',
    teacherName: 'Prof. Marco Villanueva',
    teacherEmail: 'marco.villanueva@cmdi.edu.ph',
  },
  {
    program: 'BSA - BS in Accountancy',
    code: 'ACC205',
    title: 'Auditing & Assurance Principles',
    room: 'Building 1 - Room 7',
    schedule: 'Thu · 1:00 PM - 4:00 PM',
    teacherName: 'Prof. Clarissa Mendoza, CPA',
    teacherEmail: 'clarissa.mendoza@cmdi.edu.ph',
  },
  {
    program: 'BSCrim - BS in Criminology',
    code: 'CRIM202',
    title: 'Forensic Photography & Ballistics',
    room: 'Building 4 - Room 14',
    schedule: 'Wed, Fri · 3:00 PM - 4:30 PM',
    teacherName: 'Prof. Dante Navarro',
    teacherEmail: 'dante.navarro@cmdi.edu.ph',
  },
  {
    program: 'BSAIS - BS in Accounting Information System',
    code: 'AIS302',
    title: 'Enterprise Resource Planning & IT Audit',
    room: 'Building 3 - Room 4',
    schedule: 'Mon, Wed · 10:00 AM - 11:30 AM',
    teacherName: 'Prof. Clarissa Mendoza, CPA',
    teacherEmail: 'clarissa.mendoza@cmdi.edu.ph',
  },
  {
    program: 'BSTM - BS in Tourism Management',
    code: 'TM204',
    title: 'Sustainable Tourism & Destination Management',
    room: 'Building 5 - Room 9',
    schedule: 'Tue, Thu · 3:00 PM - 4:30 PM',
    teacherName: 'Prof. Patricia Delos Reyes',
    teacherEmail: 'patricia.delosreyes@cmdi.edu.ph',
  },
  {
    program: 'BSE - BS in Entrepreneurship',
    code: 'ENT203',
    title: 'Small Business Finance & Microenterprise',
    room: 'Building 1 - Room 9',
    schedule: 'Fri · 1:00 PM - 4:00 PM',
    teacherName: 'Prof. Patricia Delos Reyes',
    teacherEmail: 'patricia.delosreyes@cmdi.edu.ph',
  },
];

const GRADES = ['A', 'A-', 'B+', 'B', 'B-', 'A', 'A-', 'In Progress'];
const ENROLLMENT_STATUSES = [
  'enrolled',
  'enrolled',
  'enrolled',
  'enrolled',
  'enrolled',
  'completed',
  'pending',
  'enrolled',
];

function slugEmailPart(str: string): string {
  return str
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '')
    .slice(0, 18);
}

export function generateStudentsCsvData(count = 1000): {
  headers: string[];
  rows: (string | number)[][];
} {
  const headers = [
    'record_id',
    'account_type',
    'student_name',
    'student_email',
    'program',
    'student_info',
    'personal_gmail',
    'contact_number',
    'course_code',
    'course_title',
    'room',
    'schedule',
    'teacher_name',
    'teacher_email',
    'enrollment_status',
    'grade',
    'attendance_pct',
    'status',
  ];

  const rows: (string | number)[][] = [];
  for (let i = 0; i < count; i++) {
    const seq = String(i + 1).padStart(4, '0');
    const first = FIRST_NAMES[i % FIRST_NAMES.length];
    const last = LAST_NAMES[Math.floor(i / FIRST_NAMES.length) % LAST_NAMES.length];
    const fullName = `${first} ${last}`;
    const emailSlug = `${slugEmailPart(first)}.${slugEmailPart(last)}.s${seq}`;
    const studentEmail = `${emailSlug}@cmdi.edu.ph`;
    const personalGmail = `${emailSlug}@gmail.com`;
    const phoneSuffix = String(1000000 + ((i * 7919) % 8999999)).padStart(7, '0');
    const contactNumber = `+63 917 ${phoneSuffix.slice(0, 3)} ${phoneSuffix.slice(3)}`;

    const course = SAMPLE_COURSES[i % SAMPLE_COURSES.length];
    const enrollmentStatus = ENROLLMENT_STATUSES[i % ENROLLMENT_STATUSES.length];
    const grade = enrollmentStatus === 'pending' ? 'In Progress' : GRADES[i % GRADES.length];
    const attendancePct = enrollmentStatus === 'pending' ? 100 : 80 + ((i * 7) % 21);
    const studentInfo = STUDENT_YEAR_SECTIONS[i % STUDENT_YEAR_SECTIONS.length];

    rows.push([
      `stu_${seq}`,
      'student',
      fullName,
      studentEmail,
      course.program,
      studentInfo,
      personalGmail,
      contactNumber,
      course.code,
      course.title,
      course.room,
      course.schedule,
      course.teacherName,
      course.teacherEmail,
      enrollmentStatus,
      grade,
      attendancePct,
      'active',
    ]);
  }

  return { headers, rows };
}

export function generateTeachersCsvData(count = 1000): {
  headers: string[];
  rows: (string | number)[][];
} {
  const headers = [
    'record_id',
    'account_type',
    'teacher_name',
    'teacher_email',
    'department',
    'teacher_info',
    'personal_gmail',
    'contact_number',
    'status',
  ];

  const rows: (string | number)[][] = [];
  for (let i = 0; i < count; i++) {
    const seq = String(i + 1).padStart(4, '0');
    const first = FIRST_NAMES[(i + 7) % FIRST_NAMES.length];
    const last =
      LAST_NAMES[(Math.floor(i / FIRST_NAMES.length) + 11) % LAST_NAMES.length];
    const prefix = i % 5 === 0 ? 'Dr.' : 'Prof.';
    const fullName = `${prefix} ${first} ${last}`;
    const emailSlug = `${slugEmailPart(first)}.${slugEmailPart(last)}.t${seq}`;
    const teacherEmail = `${emailSlug}@cmdi.edu.ph`;
    const personalGmail = `${emailSlug}@gmail.com`;
    const phoneSuffix = String(1000000 + ((i * 6311) % 8999999)).padStart(7, '0');
    const contactNumber = `+63 918 ${phoneSuffix.slice(0, 3)} ${phoneSuffix.slice(3)}`;
    const department = TEACHER_DEPARTMENTS[i % TEACHER_DEPARTMENTS.length];
    const teacherInfo = TEACHER_CREDENTIALS[i % TEACHER_CREDENTIALS.length];

    rows.push([
      `fac_${seq}`,
      'teacher',
      fullName,
      teacherEmail,
      department,
      teacherInfo,
      personalGmail,
      contactNumber,
      'active',
    ]);
  }

  return { headers, rows };
}

export function downloadThousandStudentsCsv(): void {
  const { headers, rows } = generateStudentsCsvData(1000);
  downloadCsv('CMDI_Students_1000.csv', headers, rows);
}

export function downloadThousandTeachersCsv(): void {
  const { headers, rows } = generateTeachersCsvData(1000);
  downloadCsv('CMDI_Teachers_1000.csv', headers, rows);
}
