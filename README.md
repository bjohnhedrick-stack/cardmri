# CMDI Main Campus Portal (`cardmri`)

## Project Overview
The **CMDI Main Campus Portal** is a role-based web application designed to streamline academic and administrative operations for students, teachers, staff, and administrators. Built with React, TypeScript, Vite, and Firebase/Firestore (with a local demo data store fallback), the system centralizes class scheduling, annual attendance tracking, teacher ratings, and data export workflows.

### Key Features
- **Role-Based Access Control (`AuthPortal` & `AuthContext`):** Dedicated dashboards and permissions for **Admin**, **Staff**, **Teacher**, and **Student** accounts.
- **Weekly Schedule Board (`WeeklyScheduleBoard`):** Interactive timetable management for class schedules, rooms, and instructors.
- **Annual Attendance Calendar (`AnnualAttendanceCalendar`):** Calendar-based attendance tracking and status visualization across the academic year.
- **Teacher Evaluation (`TeacherRatingStars`):** Student feedback and rating aggregation module.
- **Data Export (`exportUtils`):** Structured export support for academic records and reports.

---

## Data Structures & Algorithms Used
To satisfy the Data Structures and Algorithms (DSA) project requirements, the application implements:
- **Hash Maps / Key-Value Lookup Tables (`Record<string, T>` & `Map`):** Used in `demoStore.ts`, `AuthContext.tsx`, and Firestore document indexing to achieve $O(1)$ average-time retrieval of user profiles, roles, and course records by ID.
- **Arrays & Multi-Dimensional Matrix Mapping:** Used in `WeeklyScheduleBoard.tsx` and `AnnualAttendanceCalendar.tsx` to organize time-slot grids and monthly/annual date matrices.
- **Filtering, Searching & Sorting Algorithms:** Used across `AdminDashboard.tsx`, `StaffDashboard.tsx`, `TeacherDashboard.tsx`, and `StudentDashboard.tsx` to filter records by role/status, search student/faculty entries ($O(n)$), and sort schedules chronologically ($O(n \log n)$).

---

## Prerequisites
Before running this project locally, ensure you have the following installed:
- **Node.js** (v18.0.0 or higher) — [Download Node.js](https://nodejs.org/)
- **npm** (included with Node.js) or **Bun** (optional, `bun.lock` included)
- **Git** (for version control)

---

## Setup & Installation Instructions

1. **Clone the repository:**
   ```bash
   git clone [https://github.com/bjohnhedrick-stack/cardmri.git](https://github.com/bjohnhedrick-stack/cardmri.git)
   cd cardmri
