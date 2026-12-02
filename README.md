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
- **12 Protected Firestore Paths:** Enforces strict schema allowlists, bounded field sizes, server-side timestamps, and isolated PII storage (`users/{uid}/private/info` restricted to account owners and Administrators) across 11 root collections and 1 private subcollection.
- **75-Room Scheduling Capacity:** Models 5 campus buildings (`Building 1`–`Building 5`, 15 rooms each) across a 7-day (`Monday–Sunday`), 30-minute grid (`7:00 AM – 7:30 PM`) with automated room and instructor conflict detection.
- **High-Scale Bulk CSV Engine:** Parses RFC-4180 CSVs and executes two-phase chunked Firestore `writeBatch` commits (`400` operations/batch) to import **1,000+ student** and **1,000+ teacher** records with paginated directory views.
- **Zero-Cost On-Device Compression:** Resizes and compresses avatars and scholarship attachments client-side via HTML5 Canvas (`<= 32 KB` base64 budget) to eliminate external object storage overhead.
- **Strict Institutional Identity:** Restricts portal accounts to `@cmdi.edu.ph` emails with dedicated role routes (`#/dashboard/admin`, `#/dashboard/staff`, `#/dashboard/teacher`, `#/dashboard/student`) and a built-in offline `localStorage` fallback.

---

## Key Features
- **Administrator Console (`AdminDashboard` & `AdminCsvImportModal`):** Provision Staff/Teacher accounts, manage user roles and statuses, publish campus-wide or role-targeted announcements, edit course schedules, download 1,000-row Student/Teacher CSVs, and bulk import rosters.
- **Operations & Scholarships (`StaffDashboard`):** Create courses, assign students, review scholarship applications with uploaded requirement attachments, and resolve Facilities, Admissions, IT Support, and Registrar work orders.
- **Faculty Workbench (`TeacherDashboard` & `AnnualAttendanceCalendar`):** Approve enrollment requests, update student grades, record daily attendance (including one-click `Mark All Present`), view student rating summaries, and export attendance/grade CSVs.
- **Student Portal (`StudentDashboard` & `TeacherRatingStars`):** Browse and enroll in subjects, track live Term GPA (4.0 scale) and Jan–Dec attendance calendars, apply for scholarships, and submit 5-criteria teacher evaluations.
- **Interactive Weekly Schedule & User Manual (`WeeklyScheduleBoard` & `UserManualView`):** View filterable Monday–Sunday class timetables and access a searchable, 7-chapter in-app User Manual (with Print / Save PDF) before login or from any dashboard sidebar.

---

## Supported College Programs
- `BSCrim` — BS in Criminology
- `BSIS` — BS in Information Systems
- `BSA` — BS in Accountancy
- `BSAIS` — BS in Accounting Information System
- `BSTM` — BS in Tourism Management
- `BSE` — BS in Entrepreneurship

---

## Project Structure

```text
cardmri/
├── firestore.rules               # Hardened security rules across 12 Firestore paths
├── firebase-blueprint.json       # Canonical entity schemas & collection definitions
├── eslint.config.mjs             # Security rules audit configuration
├── index.html                    # Entry HTML & Google Fonts (Manrope, DM Sans, IBM Plex Mono)
├── public/
│   └── downloads/
│       └── CMDI_Campus_Portal_Technical_Documentation.docx
└── src/
    ├── App.tsx                   # Role-guarded hash router & dashboard entry
    ├── context/AuthContext.tsx   # Firebase Auth + @cmdi.edu.ph role provisioning state
    ├── types/portal.ts           # Domain types, validation bounds, GPA & conflict algorithms
    ├── lib/
    │   ├── firebase.ts           # Firestore/Auth initialization & secondary user provisioner
    │   ├── csvImport.ts          # RFC-4180 CSV validation & batch import planner
    │   ├── csvTemplates.ts       # 1,000-row student & teacher CSV generators
    │   ├── exportUtils.ts        # RFC-4180 CSV parser & UTF-8 BOM exporter
    │   ├── imageUtils.ts         # HTML5 Canvas image compression (<= 32 KB)
    │   └── demoStore.ts          # LocalStorage workspace fallback
    └── components/
        ├── AuthPortal.tsx        # Sign-in/sign-up portal + pre-login User Manual modal
        ├── DashboardShell.tsx    # Shared responsive sidebar, profile photo editor & manual view
        ├── WeeklyScheduleBoard.tsx
        ├── AnnualAttendanceCalendar.tsx
        ├── TeacherRatingStars.tsx
        ├── UserManualView.tsx    # Searchable 7-chapter interactive guide
        └── dashboards/
            ├── AdminDashboard.tsx
            ├── AdminCsvImportModal.tsx
            ├── StaffDashboard.tsx
            ├── TeacherDashboard.tsx
            └── StudentDashboard.tsx
```

---

## How We Built the Portal
1. **Schema-First Modeling (`firebase-blueprint.json` & `src/types/portal.ts`):** Defined canonical TypeScript interfaces and synchronized field-length/regex validation constants (`VALIDATION_LIMITS`) across all entities (users, private PII, role invites, courses, enrollments, attendance records, tasks, announcements, scholarships, and teacher ratings).
2. **Zero-Trust Security Layer (`firestore.rules` & `eslint.config.mjs`):** Authored role-gated Firestore rules protecting 12 collection/subcollection paths—isolating PII in `/users/{uid}/private/info`, enforcing `@cmdi.edu.ph` authentication, enforcing `status` query filters on collection reads, and auditing rules with `@firebase/eslint-plugin-security-rules`.
3. **Authentication & Shared Layout (`AuthContext.tsx`, `AuthPortal.tsx`, `DashboardShell.tsx`):** Implemented Google Sign-In and Email/Password authentication with automatic role routing (`#/dashboard/admin`, `staff`, `teacher`, `student`), secondary Firebase app provisioning so Admins can create Staff/Teacher accounts without signing themselves out, and a localStorage offline fallback (`demoStore.ts`).
4. **Role-Specific Workbenches (`src/components/dashboards/`):** Built dedicated interfaces for Admin, Staff, Teacher, and Student workflows sharing reusable schedule boards (`WeeklyScheduleBoard.tsx`), attendance matrices (`AnnualAttendanceCalendar.tsx`), star ratings (`TeacherRatingStars.tsx`), and an interactive 7-chapter User Manual (`UserManualView.tsx`).
5. **High-Scale CSV & On-Device Media Engines (`csvImport.ts`, `exportUtils.ts`, `imageUtils.ts`):** Built an RFC-4180 CSV parser/exporter, a two-phase chunked Firestore batch importer for 1,000+ student and teacher records, and HTML5 Canvas compression to keep uploads within Firestore's document limits.
6. **Testing & Build Verification:** Validated TypeScript types (`tsc --noEmit`), production bundling (`vite build`), Firestore security rules (`eslint firestore.rules`), and 1,000-row dataset parsing.

---

## Core Functions & Algorithms Used

| Function / Module | Algorithm / Data Structure | Complexity & Purpose |
| :--- | :--- | :--- |
| **`buildDayScheduleMap`** (`WeeklyScheduleBoard.tsx`) | **Sweep-Line Interval Merging** + `Map<number, DayCellEntry>` | Sorts daily 30-minute class intervals in $O(k \log k)$ and merges overlaps in $O(k)$ so multi-class slots render cleanly without grid collisions across 7 days. |
| **`findCourseScheduleConflicts`** (`src/types/portal.ts`) | **Half-Open Interval Intersection** (`[startMin, endMin)`) | Scans active courses in $O(n \cdot d)$ (`startA < endB && startB < endA`) to flag Building/Room and Teacher double-bookings before saving. |
| **`parseCsv` & `buildCsvImportPlan`** (`exportUtils.ts`, `csvImport.ts`) | **RFC-4180 Finite-State Parser** + `Map<K, V>` Deduplication | Parses quoted commas, escaped `""`, CRLF/LF, and UTF-8 BOM in $O(c)$ character time, normalizing courses, users, enrollments, invites, and scholarships with $O(1)$ map lookups. |
| **`commitBatchedOperations`** (`AdminCsvImportModal.tsx`) | **Two-Phase Chunked Batching** (`CHUNK_SIZE = 400`) | Commits users/courses/invites in Phase 1 before enrollments in Phase 2 so Firestore `exists(/courses/{id})` checks pass and 1,000+ records stay under Firestore's 500-write batch limit. |
| **`computeStudentGpa`, `computeAttendancePct`, `summarizeTeacherRatings`** (`src/types/portal.ts`) | **Single-Pass Linear Aggregation** | Computes 4.0-scale Term GPA, weighted attendance percentages (`present=1.0`, `late=0.5`, `absent=0`), and 5-criteria rating averages in $O(n)$ time. |
| **`compressProfileImage` & `compressDocumentImage`** (`imageUtils.ts`) | **Multi-Pass Iterative Downscaling** (HTML5 Canvas) | Steps down dimensions and JPEG quality until base64 payloads fit strictly under `32 KB` (`VALIDATION_LIMITS.PHOTO_DATA_URL_MAX`). |
| **Directory & Calendar Bucketing** (`AnnualAttendanceCalendar.tsx`, Dashboards) | **Hash Maps & Sets (`Map` / `Set`)** | $O(1)$ average-time joins for student rosters, per-date attendance cells (`YYYY-MM-DD`), and scholarship application status lookups. |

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

## How to Use the Portal

1. **Sign In or Register (`@cmdi.edu.ph` Required)**
   - **Students:** Click **Create Account** on the login page (or **Continue with Google** using an `@cmdi.edu.ph` email) and select your college program.
   - **Admin:** Sign in with the primary administrator account (`admin@cmdi.edu.ph`).
   - **Staff & Teachers:** Wait for the Admin to issue your `@cmdi.edu.ph` account/invite first, then sign in directly to land on your assigned workspace.

2. **Administrator Console (`#/dashboard/admin`)**
   - **Provision Staff/Teachers:** Open **Accounts & Roles** → **Create Staff / Teacher** to create faculty or staff credentials.
   - **Bulk Import 1,000+ Records:** Click **Upload CSV** in the top header (or under **Courses & Tasks**). You can download **`1k Students CSV`** or **`1k Teachers CSV`** directly inside the modal, upload/drop a `.csv` file, preview parsed rows, and click **Import** to write in batches to Cloud Firestore.
   - **Announcements & Course Edits:** Publish campus-wide or role-targeted notices and edit course schedules with live conflict warnings.

3. **Staff & Registrar Operations (`#/dashboard/staff`)**
   - **Room & Class Schedules:** Create college courses assigned to a Teacher, Building (`Building 1–5`), Room (`Room 1–15`), weekday slots, and enrolled students.
   - **Scholarships & Tickets:** Post open scholarship programs, inspect student-uploaded requirement proofs, update approval statuses, and track Facilities/Admissions/IT/Registrar tickets.

4. **Teacher Workbench (`#/dashboard/teacher`)**
   - **Weekly Schedule & Roster:** View your Monday–Sunday timetable, approve pending student enrollments, and update final grades.
   - **Daily Subject Attendance:** Select a subject and date, mark statuses (`Present`, `Late`, `Absent`) or click **Mark All Present**, and export attendance/grade CSVs.

5. **Student Portal (`#/dashboard/student`)**
   - **Enroll & Track Academics:** Request enrollment in **Course Catalog**, view your live **Term GPA** and **Weekly Schedule**, and inspect your **Jan–Dec Attendance Calendar**.
   - **Scholarships & Ratings:** Upload compressed requirement documents to apply for scholarships and submit 5-criteria evaluations for active/completed courses.
   - **User Manual & Tech Docs:** Click **User Manual** in the login header or sidebar anytime for the 7-chapter interactive guide, printable PDF export, or **Download Tech Docs (.docx)**.

---

## Available Scripts
- `npm run dev` — Start the Vite development server on port `3000`
- `npm run build` — Build the production bundle into `dist/`
- `npm run preview` — Preview the production build locally
- `npm run lint` — Run TypeScript type checking (`tsc --noEmit`)
- `npx eslint firestore.rules` — Audit Firestore security rules
