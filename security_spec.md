# Security Specification: Alderbrook Campus Portal

## 1. Data Invariants
1. **Identity Integrity**: Every document created by a user must bind its owner/author field (`uid`, `studentId`, `teacherId`, `createdBy`, `authorId`) to `request.auth.uid` (unless performed by an authorized `isAdmin()`).
2. **Institutional Domain Gate**: All standard writes require an authenticated session with an `@cmdi.edu.ph` institutional email address.
3. **Strict Role Provisioning**: Public self-registration is strictly limited to `accountType == 'student'` (`@cmdi.edu.ph`). Only an Administrator (`admin@cmdi.edu.ph` or `/admins/{uid}`) may provision or authorize `staff` and `teacher` accounts via `/users/{uid}` or `/roleInvites/{inviteId}`. Non-admins cannot alter `accountType` or `status` on update.
4. **Trusted Admin Authority**: Administrative privileges (`isAdmin()`) never trust self-written `users/{uid}.accountType`. `isAdmin()` checks exclusively `admin@cmdi.edu.ph` or `/admins/{request.auth.uid}`. Staff schedule management (`isStaff()`) checks an admin-issued `/roleInvites/{emailToInviteId}` record with `accountType == 'staff'`.
5. **PII Isolation**: User email addresses are stored exclusively in `/users/{userId}/private/info`, never in `/users/{userId}`, and are readable only by the owner or an Admin.
6. **Relational Integrity**: Enrollments and AttendanceRecords must reference an existing `/courses/{courseId}` document via `exists(...)` and match its `teacherId`.
7. **Temporal Integrity & Immutability**: `createdAt` must equal `request.time` on creation and remain immutable on update; `updatedAt` must equal `request.time` on creation and update.
8. **Terminal State Locking**: Once a `staffTasks` ticket reaches `status == 'resolved'`, non-admin users cannot reopen or modify it.
9. **Path Variable Hardening**: All document IDs are validated against `^[a-zA-Z0-9_\\-]+$` and bounded to `<= 128` characters.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Shadow Ghost Field on User Create**: `{ uid: "u1", displayName: "Jane", accountType: "student", department: "Math", status: "active", isAdmin: true, createdAt: serverTimestamp, updatedAt: serverTimestamp }` -> `PERMISSION_DENIED` (`hasOnly` rejects `isAdmin`).
2. **Role Self-Escalation on Update**: Student updates `/users/u1` with `{ accountType: "admin", updatedAt: serverTimestamp }` -> `PERMISSION_DENIED` (`accountType` immutable for non-admins).
3. **Admin Collection Spoofing**: Non-admin attempts `setDoc(/admins/u1, { uid: "u1", grantedBy: "u1", createdAt: serverTimestamp })` -> `PERMISSION_DENIED`.
4. **PII Read Leak**: Non-admin user `u2` calls `getDoc(/users/u1/private/info)` -> `PERMISSION_DENIED`.
5. **External Domain Spoof**: User with `email: "user@gmail.com"` attempts read/write -> `PERMISSION_DENIED`.
6. **Orphan Enrollment**: Student creates `/enrollments/bad_u1` with `courseId: "nonexistent_course"` -> `PERMISSION_DENIED` (`exists()` fails).
7. **Student Grade Tampering**: Student updates `/enrollments/c1_u1` with `{ grade: "A+", updatedAt: serverTimestamp }` -> `PERMISSION_DENIED` (`affectedKeys().hasOnly(['status', 'updatedAt'])` and `status == 'dropped'` enforced for students).
8. **Teacher Ownership Hijack**: Teacher `t2` updates course owned by `t1` -> `PERMISSION_DENIED`.
9. **Closed Ticket Mutation**: Staff user attempts to modify a `staffTasks` doc whose existing `status == 'resolved'` -> `PERMISSION_DENIED`.
10. **ID Poisoning**: Write to `/courses/${"a".repeat(200)}` or `/courses/bad$id` -> `PERMISSION_DENIED` (`isValidId` fails).
11. **Backdated Timestamp**: Create `/courses/c1` with `createdAt: Timestamp(2020-01-01)` -> `PERMISSION_DENIED` (`createdAt == request.time`).
12. **Blanket List Query**: Unauthenticated or cross-owner `list` query on `/enrollments` without matching `studentId` or `teacherId` -> `PERMISSION_DENIED`.
