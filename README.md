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
