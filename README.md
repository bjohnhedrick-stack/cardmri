# CMDI Campus Portal (`cardmri`)

**CARD - MRI Development Institute, Inc. (Bay, Laguna)**  
Role-based Institutional Academic & Campus Operations Web Application (`@cmdi.edu.ph`).

---

## Project Overview
The **CMDI Campus Portal** streamlines academic scheduling, student enrollment, daily attendance monitoring, grading, faculty evaluations, scholarship processing, and campus operations across four role-guarded workspaces (**Admin**, **Staff**, **Teacher**, and **Student**). Built with React 19, TypeScript, Tailwind CSS v4, Vite 8, and Google Firebase (Authentication & Cloud Firestore).

### Key Features
- **Role-Based Access Control (`AuthPortal` & `AuthContext`):** Enforces `@cmdi.edu.ph` institutional credentials with dedicated routes (`#/dashboard/admin`, `#/dashboard/staff`, `#/dashboard/teacher`, `#/dashboard/student`), Admin-provisioned Staff/Teacher role invites, and Student self-registration.
- **Weekly Schedule Board (`WeeklyScheduleBoard`):** Interactive 7-day, 30-minute interval timetable (`7:00 AM – 7:30 PM`) across 5 campus buildings and 75 rooms (`Building 1–5 - Room 1–15`) with live room and teacher double-booking detection.
- **Annual Attendance Calendar (`AnnualAttendanceCalendar`):** Jan–Dec attendance matrix filterable by year and subject, plus one-click `Mark All Present` batch recording for faculty.
- **Grades, Term GPA & Teacher Evaluations (`TeacherRatingStars`):** Real-time gradebook updates, 4.0-scale Term GPA calculation, and course-verified 5-criteria teacher ratings.
- **Scholarship & Campus Operations Workflows:** End-to-end scholarship applications with compressed document attachments and Registrar/Facilities/IT work-order queues.
- **CSV Reporting (`exportUtils`):** RFC-4180 compliant UTF-8 CSV exports for attendance logs, gradebooks, and student academic records.

---

## Supported College Programs
- `BSCrim` — BS in Criminology
- `BSIS` — BS in Information Systems
- `BSA` — BS in Accountancy
- `BSAIS` — BS in Accounting Information System
- `BSTM` — BS in Tourism Management
- `BSE` — BS in Entrepreneurship

---

## Data Structures & Algorithms Used
- **Hash Maps & Sets (`Map<K, V>` / `Set<T>`):** $O(1)$ average-time indexing for user directories, course-to-schedule lookups, enrollment/scholarship relational joins, and per-date attendance bucketing (`WeeklyScheduleBoard.tsx`, `AnnualAttendanceCalendar.tsx`, `StudentDashboard.tsx`, `TeacherDashboard.tsx`, `StaffDashboard.tsx`).
- **Sweep-Line Interval Merging (`buildDayScheduleMap`):** Sorts daily timetable slots in $O(k \log k)$ and merges overlapping blocks in $O(k)$ so multi-class intervals render cleanly in the weekly grid without cell collisions.
- **Half-Open Interval Overlap Detection (`findCourseScheduleConflicts`):** Checks `[startMin, endMin)` intersections against active room and teacher schedules to prevent classroom double-booking before publication.
- **Single-Pass Aggregations & Compression:** Linear $O(n)$ calculations for Term GPA (`computeStudentGpa`), weighted attendance (`computeAttendancePct`), 5-criteria evaluation summaries (`summarizeTeacherRatings`), and bounded canvas image compression (`imageUtils.ts`).

---

## Prerequisites
- **Node.js** v20.0.0 or higher ([Download Node.js](https://nodejs.org/))
- **npm** (included with Node.js) or **Bun** (`bun.lock` included)
- **Git** (for version control)
- A Google **Firebase** project with **Authentication** (Google Sign-In & Email/Password) and **Cloud Firestore** enabled

---

## Setup & Installation Instructions

1. **Clone the repository**
   ```bash
   git clone https://github.com/bjohnhedrick-stack/cardmri.git
   cd cardmri
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Configure Firebase & Environment**
   - Verify `firebase-applet-config.json` contains your Firebase Web App credentials (`projectId`, `appId`, `apiKey`, `authDomain`, `firestoreDatabaseId`).
   - Optionally copy `.env.example` to `.env` if needed for custom environment variables.
   - In Firebase Console → **Authentication** → **Sign-in method**, enable **Google** and **Email/Password**.
   - Deploy `firestore.rules` to your Cloud Firestore database.

4. **Run the development server**
   ```bash
   npm run dev
   ```
   Open `http://localhost:3000` in your browser.

---

## Available Scripts
- `npm run dev` — Start the Vite development server on port `3000`
- `npm run build` — Build the production bundle into `dist/`
- `npm run preview` — Preview the production build locally
- `npm run lint` — Run TypeScript type checking (`tsc --noEmit`)
- `npx eslint firestore.rules` — Audit Firestore security rules
