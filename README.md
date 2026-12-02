# CMDI Campus Portal (`cardmri`)

**CARD - MRI Development Institute, Inc. (Bay, Laguna)**  
Role-based Institutional Academic & Campus Operations Web Application (`@cmdi.edu.ph`).

---

## Project Team & Contributors

| Name | Assigned Role | Responsibilities |
| :--- | :--- | :--- |
| **Johnhedrick** | **Project Leader** | Overall project coordination, system architecture direction, milestone delivery, and repository stewardship |
| **Jaiven Burgos** | **UI/UX Designer** | Interface architecture, institutional design system, responsive dashboard layouts, and role-specific user workflows |
| **Ralp Benedic** | **QA & Testing Lead** | Functional validation, cross-role test case execution, edge-case verification, and security rule regression testing |

---

## Project Overview
The **CMDI Campus Portal** streamlines academic scheduling, student enrollment, daily attendance monitoring, grading, faculty evaluations, scholarship processing, bulk CSV directory management, and campus operations across four role-guarded workspaces (**Admin**, **Staff**, **Teacher**, and **Student**).

---

## Technology Stack

| Layer | Technologies & Versions |
| :--- | :--- |
| **Frontend UI** | React `19.0.1`, React DOM `19.0.1`, TypeScript (`~7.0.2`), Hash-based SPA Routing |
| **Styling, Fonts & Icons** | Tailwind CSS v4 (`@tailwindcss/vite` `4.3.3`), Lucide React (`0.546.0`), Google Fonts (`Manrope`, `DM Sans`, `IBM Plex Mono`) |
| **Build & Tooling** | Vite `8.3.0`, `@vitejs/plugin-react` `6.1.1`, TypeScript Compiler (`tsc`), `tsx` `4.21.0` |
| **Authentication** | Firebase Authentication (`firebase` `13.4.0` — Google Sign-In & Email/Password with `@cmdi.edu.ph` enforcement) |
| **Database & Security** | Cloud Firestore (`onSnapshot` real-time sync & `writeBatch`), `firestore.rules`, `firebase-blueprint.json`, ESLint + `@firebase/eslint-plugin-security-rules` |
| **Client Media, CSV & Offline** | HTML5 Canvas API (client-side image compression), File/Blob APIs (RFC-4180 CSV parser & exporter), `localStorage` fallback (`demoStore.ts`) |

---

## Product Facts & Engineering Highlights
- **Four Role-Guarded Workspaces:** Enforces strict institutional domain checks (`@cmdi.edu.ph`) with dedicated hash routes (`#/dashboard/admin`, `#/dashboard/staff`, `#/dashboard/teacher`, `#/dashboard/student`), Admin-provisioned Staff/Teacher invitations, and Student self-registration.
- **Hardened Cloud Firestore Rules:** Secures 10 Firestore collections and subcollections with schema allowlists, bounded string/integer validation, server-side timestamps, and isolated PII storage (`users/{uid}/private/info`) restricted to the account owner and Administrators.
- **75-Room Interactive Weekly Timetable:** Schedules classes across **5 campus buildings** (`Building 1`–`Building 5`, 15 rooms each) over a **Monday–Sunday**, 30-minute interval grid (`7:00 AM – 7:30 PM`) with automated room and instructor double-booking detection.
- **High-Scale Bulk CSV Import & Export:** Features an RFC-4180 CSV parser and two-phase chunked Firestore batch writer (`400` operations/batch) capable of importing **1,000+ student records** and **1,000+ teacher records**, paired with paginated Admin directory tables and one-click CSV exports.
- **On-Device Media Compression:** Compresses profile photos and scholarship document attachments client-side via HTML5 Canvas (`<= 32 KB` payload ceiling) to eliminate external storage costs while keeping Firestore documents fast.
- **Integrated Interactive User Manual:** Ships with a searchable, 7-chapter in-app User Manual accessible both before sign-in and from every role's navigation sidebar, complete with print/PDF export support.

---

## Key Features
- **Accounts, Invitations & CSV Import (`AdminDashboard` & `AdminCsvImportModal`):** Provision Staff/Teacher accounts, manage user roles and statuses, download 1,000-row sample Student/Teacher CSVs, and bulk import rosters into Cloud Firestore.
- **Weekly Schedule Board (`WeeklyScheduleBoard`):** Conflict-aware timetable visualization across all six CMDI college programs.
- **Annual Attendance Calendar (`AnnualAttendanceCalendar`):** January–December attendance tracking filterable by academic year and course, plus one-click `Mark All Present` batch recording for faculty.
- **Grades, Term GPA & Teacher Evaluations (`TeacherRatingStars`):** Real-time grade updates, 4.0-scale Term GPA calculation, and enrollment-verified 5-criteria teacher ratings.
- **Scholarships & Campus Operations (`StaffDashboard` & `StudentDashboard`):** End-to-end scholarship applications with requirement attachments and Registrar/Facilities/IT work-order tracking queues.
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
