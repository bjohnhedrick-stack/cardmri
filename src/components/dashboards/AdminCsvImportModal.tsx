import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  collection,
  doc,
  type DocumentData,
  type DocumentReference,
  type DocumentSnapshot,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Upload,
  X,
} from 'lucide-react';
import {
  buildCsvImportPlan,
  type CsvImportPlan,
  downloadSampleAdminCsv,
} from '../../lib/csvImport';
import {
  downloadThousandStudentsCsv,
  downloadThousandTeachersCsv,
} from '../../lib/csvTemplates';
import { demoStoreActions } from '../../lib/demoStore';
import { db } from '../../lib/firebase';
import {
  ACCOUNT_TYPE_META,
  type Course,
  type RoleInvite,
  type UserProfile,
} from '../../types/portal';

interface AdminCsvImportModalProps {
  open: boolean;
  onClose: () => void;
  profile: UserProfile;
  isDemoSession: boolean;
  isBootstrappedAdmin: boolean;
  allowInvites: boolean;
  existingCourses: Course[];
  existingUsers: UserProfile[];
  existingInvites: RoleInvite[];
}

interface BatchOperation {
  type: 'set' | 'update';
  ref: DocumentReference<DocumentData>;
  data: Record<string, unknown>;
}

interface ImportSummary {
  usersSaved: number;
  coursesSaved: number;
  enrollmentsSaved: number;
  invitesSaved: number;
  scholarshipsSaved: number;
}

const PREVIEW_LIMIT = 25;

async function getDocsInChunks(
  refs: DocumentReference<DocumentData>[],
  chunkSize = 40
): Promise<DocumentSnapshot<DocumentData>[]> {
  const results: DocumentSnapshot<DocumentData>[] = [];
  for (let i = 0; i < refs.length; i += chunkSize) {
    const slice = refs.slice(i, i + chunkSize);
    const snaps = await Promise.all(slice.map((r) => getDoc(r)));
    results.push(...snaps);
  }
  return results;
}

async function commitBatchedOperations(
  ops: BatchOperation[],
  onProgress?: (batchIndex: number, totalBatches: number) => void
): Promise<void> {
  const CHUNK_SIZE = 400;
  const totalBatches = Math.max(1, Math.ceil(ops.length / CHUNK_SIZE));
  for (let i = 0; i < ops.length; i += CHUNK_SIZE) {
    const batchNumber = Math.floor(i / CHUNK_SIZE) + 1;
    onProgress?.(batchNumber, totalBatches);
    const chunk = ops.slice(i, i + CHUNK_SIZE);
    const batch = writeBatch(db);
    for (const op of chunk) {
      if (op.type === 'set') {
        batch.set(op.ref, op.data);
      } else {
        batch.update(op.ref, op.data);
      }
    }
    await batch.commit();
  }
}

export function AdminCsvImportModal({
  open,
  onClose,
  profile,
  isDemoSession,
  isBootstrappedAdmin,
  allowInvites,
  existingCourses,
  existingUsers,
  existingInvites,
}: AdminCsvImportModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [selectedFileName, setSelectedFileName] = useState<string>('');
  const [plan, setPlan] = useState<CsvImportPlan | null>(null);
  const [previewTab, setPreviewTab] = useState<
    'users' | 'enrollments' | 'courses' | 'invites'
  >('users');
  const [isDragging, setIsDragging] = useState(false);
  const [importing, setImporting] = useState(false);
  const [progressText, setProgressText] = useState<string>('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [importSummary, setImportSummary] = useState<ImportSummary | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !importing) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, importing, onClose]);

  const totalActionableRecords = useMemo(() => {
    if (!plan) return 0;
    return (
      plan.users.length +
      plan.courses.length +
      plan.enrollments.length +
      plan.invites.length +
      plan.scholarships.length
    );
  }, [plan]);

  if (!open) return null;

  const processFile = async (file: File) => {
    setErrorMessage(null);
    setImportSummary(null);
    setProgressText('');

    if (!file.name.toLowerCase().endsWith('.csv') && !file.type.includes('csv')) {
      setErrorMessage('Please upload a valid .csv file.');
      return;
    }

    try {
      const text = await file.text();
      const built = buildCsvImportPlan(text, {
        existingCourses,
        existingUsers,
        existingInvites,
        adminUid: profile.uid,
        adminName: profile.displayName,
        allowInvites,
      });
      setSelectedFileName(file.name);
      setPlan(built);

      if (built.users.length > 0) {
        setPreviewTab('users');
      } else if (built.enrollments.length > 0) {
        setPreviewTab('enrollments');
      } else if (built.courses.length > 0) {
        setPreviewTab('courses');
      } else if (built.invites.length > 0) {
        setPreviewTab('invites');
      }
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Unable to read the selected CSV file.'
      );
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      void processFile(file);
    }
    e.target.value = '';
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void processFile(file);
    }
  };

  const handleReset = () => {
    setSelectedFileName('');
    setPlan(null);
    setErrorMessage(null);
    setImportSummary(null);
    setProgressText('');
  };

  const handleCommitImport = async () => {
    if (!plan || totalActionableRecords === 0) return;
    setImporting(true);
    setErrorMessage(null);
    setProgressText('Preparing records...');

    try {
      if (isDemoSession) {
        const res = demoStoreActions.importAdminCsvData({
          users: plan.users,
          privateInfos: plan.privateInfos,
          courses: plan.courses,
          enrollments: plan.enrollments,
          invites: plan.invites,
          scholarships: plan.scholarships,
        });
        setImportSummary({
          usersSaved: res.createdUsers + res.updatedUsers,
          coursesSaved: res.createdCourses + res.updatedCourses,
          enrollmentsSaved: res.createdEnrollments + res.updatedEnrollments,
          invitesSaved: res.createdInvites + res.updatedInvites,
          scholarshipsSaved: res.createdScholarships,
        });
        return;
      }

      // Resolve existing document sets efficiently
      setProgressText('Checking existing records...');

      const existingCourseSet = new Set(existingCourses.map((c) => c.id));
      const existingUserSet = new Set(existingUsers.map((u) => u.uid));
      const existingInviteMap = new Map(existingInvites.map((inv) => [inv.id, inv]));

      let existingScholarshipSet = new Set<string>();
      let existingEnrollmentSet = new Set<string>();

      if (isBootstrappedAdmin) {
        const [schSnap, enrSnap] = await Promise.all([
          plan.scholarships.length > 0
            ? getDocs(
                query(
                  collection(db, 'scholarships'),
                  where('status', 'in', ['open', 'closed'])
                )
              )
            : Promise.resolve(null),
          plan.enrollments.length > 0
            ? getDocs(collection(db, 'enrollments'))
            : Promise.resolve(null),
        ]);
        if (schSnap) {
          existingScholarshipSet = new Set(schSnap.docs.map((d) => d.id));
        }
        if (enrSnap) {
          existingEnrollmentSet = new Set(enrSnap.docs.map((d) => d.id));
        }
      } else {
        const [courseSnaps, userSnaps, inviteSnaps, schSnaps, enrSnaps] =
          await Promise.all([
            getDocsInChunks(plan.courses.map((c) => doc(db, 'courses', c.id))),
            getDocsInChunks(plan.users.map((u) => doc(db, 'users', u.uid))),
            getDocsInChunks(plan.invites.map((inv) => doc(db, 'roleInvites', inv.id))),
            getDocsInChunks(plan.scholarships.map((s) => doc(db, 'scholarships', s.id))),
            getDocsInChunks(plan.enrollments.map((e) => doc(db, 'enrollments', e.id))),
          ]);
        courseSnaps.forEach((s) => s.exists() && existingCourseSet.add(s.id));
        userSnaps.forEach((s) => s.exists() && existingUserSet.add(s.id));
        inviteSnaps.forEach((s) => {
          if (s.exists()) existingInviteMap.set(s.id, s.data() as RoleInvite);
        });
        schSnaps.forEach((s) => s.exists() && existingScholarshipSet.add(s.id));
        enrSnaps.forEach((s) => s.exists() && existingEnrollmentSet.add(s.id));
      }

      // Only check private/info for users that already exist in /users
      const privatesForExistingUsers = plan.privateInfos.filter((p) =>
        existingUserSet.has(p.uid)
      );
      const existingPrivateSet = new Set<string>();
      if (privatesForExistingUsers.length > 0) {
        const privSnaps = await getDocsInChunks(
          privatesForExistingUsers.map((p) => doc(db, 'users', p.uid, 'private', 'info'))
        );
        privSnaps.forEach((s, idx) => {
          if (s.exists()) {
            existingPrivateSet.add(privatesForExistingUsers[idx].uid);
          }
        });
      }

      // Phase 1: Users, Private Info, RoleInvites, Courses, and Scholarships
      const phase1Ops: BatchOperation[] = [];

      for (const u of plan.users) {
        const ref = doc(db, 'users', u.uid);
        if (existingUserSet.has(u.uid)) {
          phase1Ops.push({
            type: 'update',
            ref,
            data: {
              displayName: u.displayName,
              accountType: u.accountType,
              department: u.department,
              ...(u.teacherInfo !== undefined ? { teacherInfo: u.teacherInfo } : {}),
              ...(u.studentInfo !== undefined ? { studentInfo: u.studentInfo } : {}),
              status: u.status,
              updatedAt: serverTimestamp(),
            },
          });
        } else {
          phase1Ops.push({
            type: 'set',
            ref,
            data: {
              uid: u.uid,
              displayName: u.displayName,
              accountType: u.accountType,
              department: u.department,
              ...(u.teacherInfo ? { teacherInfo: u.teacherInfo } : {}),
              ...(u.studentInfo ? { studentInfo: u.studentInfo } : {}),
              status: 'active',
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            },
          });
        }
      }

      for (const priv of plan.privateInfos) {
        const ref = doc(db, 'users', priv.uid, 'private', 'info');
        if (existingPrivateSet.has(priv.uid)) {
          phase1Ops.push({
            type: 'update',
            ref,
            data: {
              email: priv.email,
              ...(priv.personalGmail !== undefined
                ? { personalGmail: priv.personalGmail }
                : {}),
              ...(priv.contactNumber !== undefined
                ? { contactNumber: priv.contactNumber }
                : {}),
              updatedAt: serverTimestamp(),
            },
          });
        } else {
          phase1Ops.push({
            type: 'set',
            ref,
            data: {
              uid: priv.uid,
              email: priv.email,
              ...(priv.personalGmail ? { personalGmail: priv.personalGmail } : {}),
              ...(priv.contactNumber ? { contactNumber: priv.contactNumber } : {}),
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            },
          });
        }
      }

      for (const course of plan.courses) {
        const ref = doc(db, 'courses', course.id);
        const baseFields: Record<string, unknown> = {
          code: course.code,
          title: course.title,
          department: course.department,
          ...(course.room ? { room: course.room } : {}),
          schedule: course.schedule,
          teacherId: course.teacherId,
          teacherName: course.teacherName,
          capacity: course.capacity,
          status: course.status,
          updatedAt: serverTimestamp(),
        };

        if (existingCourseSet.has(course.id)) {
          phase1Ops.push({ type: 'update', ref, data: baseFields });
        } else {
          phase1Ops.push({
            type: 'set',
            ref,
            data: {
              id: course.id,
              ...baseFields,
              createdAt: serverTimestamp(),
            },
          });
        }
      }

      for (const invite of plan.invites) {
        const ref = doc(db, 'roleInvites', invite.id);
        const existingInv = existingInviteMap.get(invite.id);
        if (existingInv) {
          phase1Ops.push({
            type: 'update',
            ref,
            data: {
              displayName: invite.displayName,
              accountType: invite.accountType,
              department: invite.department,
              status: existingInv.status === 'claimed' ? 'claimed' : invite.status,
              updatedAt: serverTimestamp(),
            },
          });
        } else {
          phase1Ops.push({
            type: 'set',
            ref,
            data: {
              id: invite.id,
              email: invite.email,
              displayName: invite.displayName,
              accountType: invite.accountType,
              department: invite.department,
              status: invite.status,
              createdBy: profile.uid,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            },
          });
        }
      }

      let createdScholarshipsCount = 0;
      for (const sch of plan.scholarships) {
        if (!existingScholarshipSet.has(sch.id)) {
          createdScholarshipsCount++;
          phase1Ops.push({
            type: 'set',
            ref: doc(db, 'scholarships', sch.id),
            data: {
              ...sch,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            },
          });
        }
      }

      if (phase1Ops.length > 0) {
        await commitBatchedOperations(phase1Ops, (batchNum, totalBatches) => {
          setProgressText(
            `Writing accounts, invites & courses (batch ${batchNum} of ${totalBatches})...`
          );
        });
      }

      // Phase 2: Enrollments (requires courses/{courseId} to already exist in Firestore)
      if (plan.enrollments.length > 0) {
        const phase2Ops: BatchOperation[] = [];

        for (const enrollment of plan.enrollments) {
          const ref = doc(db, 'enrollments', enrollment.id);
          const mutableFields: Record<string, unknown> = {
            courseCode: enrollment.courseCode,
            courseTitle: enrollment.courseTitle,
            studentName: enrollment.studentName,
            studentDepartment: enrollment.studentDepartment,
            teacherId: enrollment.teacherId,
            grade: enrollment.grade,
            attendancePct: enrollment.attendancePct,
            status: enrollment.status,
            updatedAt: serverTimestamp(),
          };

          if (existingEnrollmentSet.has(enrollment.id)) {
            phase2Ops.push({ type: 'update', ref, data: mutableFields });
          } else {
            phase2Ops.push({
              type: 'set',
              ref,
              data: {
                id: enrollment.id,
                courseId: enrollment.courseId,
                studentId: enrollment.studentId,
                ...mutableFields,
                createdAt: serverTimestamp(),
              },
            });
          }
        }

        await commitBatchedOperations(phase2Ops, (batchNum, totalBatches) => {
          setProgressText(
            `Writing student enrollments (batch ${batchNum} of ${totalBatches})...`
          );
        });
      }

      setProgressText('');
      setImportSummary({
        usersSaved: plan.users.length,
        coursesSaved: plan.courses.length,
        enrollmentsSaved: plan.enrollments.length,
        invitesSaved: plan.invites.length,
        scholarshipsSaved: createdScholarshipsCount,
      });
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Failed to import CSV records to Cloud Firestore.';
      setErrorMessage(
        `Import failed: ${msg}. Verify administrator privileges and that your CSV columns follow the CMDI template.`
      );
      setProgressText('');
    } finally {
      setImporting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="csv-import-modal-title"
    >
      <div className="bg-white border border-slate-200 rounded-2xl shadow-xl w-full max-w-5xl max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-blue-50 text-blue-800 flex items-center justify-center shrink-0">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2
                id="csv-import-modal-title"
                className="font-display text-base font-semibold text-slate-900"
              >
                Import Campus Records from CSV
              </h2>
              <p className="text-xs text-slate-500 mt-0.5 truncate">
                Bulk import 1,000+ students, 1,000+ teachers, courses, enrollments, and role authorizations
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={downloadThousandStudentsCsv}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              1k Students CSV
            </button>
            <button
              type="button"
              onClick={downloadThousandTeachersCsv}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              1k Teachers CSV
            </button>
            <button
              type="button"
              onClick={downloadSampleAdminCsv}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Template
            </button>
            <button
              type="button"
              onClick={onClose}
              disabled={importing}
              aria-label="Close CSV importer"
              className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg transition-colors disabled:opacity-50"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-5 flex-1">
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,text/csv"
            onChange={handleFileChange}
            className="sr-only"
            aria-label="Select CSV file to import"
          />

          {!plan ? (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              className={`border-2 border-dashed rounded-xl p-10 text-center transition-colors ${
                isDragging
                  ? 'border-blue-700 bg-blue-50/70'
                  : 'border-slate-300 bg-slate-50/60 hover:border-slate-400'
              }`}
            >
              <Upload className="w-8 h-8 text-blue-800 mx-auto mb-3" />
              <p className="text-sm font-semibold text-slate-900">
                Drop your CMDI CSV file here, or browse from your device
              </p>
              <p className="text-xs text-slate-500 mt-1.5 max-w-xl mx-auto leading-relaxed">
                Supports bulk student rosters (1,000+ rows), bulk teacher directories (1,000+ rows), and combined course/enrollment sheets. Download <span className="font-medium text-slate-700">1k Students CSV</span> or <span className="font-medium text-slate-700">1k Teachers CSV</span> above to test immediately.
              </p>
              <div className="mt-5 flex items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-blue-800 hover:bg-blue-900 rounded-lg transition-colors"
                >
                  <Upload className="w-4 h-4" />
                  Select CSV File
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-5">
              {/* Selected File Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl">
                <div className="flex items-center gap-2.5 min-w-0">
                  <FileSpreadsheet className="w-4 h-4 text-blue-800 shrink-0" />
                  <span className="text-sm font-medium text-slate-900 truncate">
                    {selectedFileName}
                  </span>
                  <span className="font-mono-tabular text-xs text-slate-500 shrink-0">
                    ({plan.totalRows.toLocaleString()} rows · {plan.headers.length} columns)
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={importing}
                    onClick={() => fileInputRef.current?.click()}
                    className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg transition-colors disabled:opacity-50"
                  >
                    Choose Another File
                  </button>
                  <button
                    type="button"
                    disabled={importing}
                    onClick={handleReset}
                    className="px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 disabled:opacity-50"
                  >
                    Clear
                  </button>
                </div>
              </div>

              {/* Parsed Breakdown Counts */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                <div className="border border-slate-200 rounded-xl p-3.5 bg-white">
                  <p className="text-xs font-medium text-slate-500">Accounts</p>
                  <p className="font-mono-tabular text-xl font-semibold text-slate-900 mt-1">
                    {plan.users.length.toLocaleString()}
                  </p>
                </div>
                <div className="border border-slate-200 rounded-xl p-3.5 bg-white">
                  <p className="text-xs font-medium text-slate-500">Courses</p>
                  <p className="font-mono-tabular text-xl font-semibold text-slate-900 mt-1">
                    {plan.courses.length.toLocaleString()}
                  </p>
                </div>
                <div className="border border-slate-200 rounded-xl p-3.5 bg-white">
                  <p className="text-xs font-medium text-slate-500">Enrollments</p>
                  <p className="font-mono-tabular text-xl font-semibold text-slate-900 mt-1">
                    {plan.enrollments.length.toLocaleString()}
                  </p>
                </div>
                <div className="border border-slate-200 rounded-xl p-3.5 bg-white">
                  <p className="text-xs font-medium text-slate-500">Role Invites</p>
                  <p className="font-mono-tabular text-xl font-semibold text-slate-900 mt-1">
                    {plan.invites.length.toLocaleString()}
                  </p>
                </div>
                <div className="border border-slate-200 rounded-xl p-3.5 bg-white">
                  <p className="text-xs font-medium text-slate-500">Scholarships</p>
                  <p className="font-mono-tabular text-xl font-semibold text-slate-900 mt-1">
                    {plan.scholarships.length.toLocaleString()}
                  </p>
                </div>
              </div>

              {plan.skippedNotesCount > 0 && !isDemoSession && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-700">
                  Student profiles, faculty profiles, courses, enrollments, role authorizations, and scholarship programs will be saved directly. Student-submitted ratings and applications must be created from signed-in student sessions.
                </div>
              )}

              {plan.issues.length > 0 && (
                <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950 space-y-1.5">
                  <div className="flex items-center gap-2 font-semibold">
                    <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
                    <span>Validation Notes ({plan.issues.length})</span>
                  </div>
                  <ul className="space-y-1 max-h-28 overflow-y-auto pl-6 list-disc">
                    {plan.issues.slice(0, 30).map((issue, idx) => (
                      <li key={`${issue.rowNumber}_${idx}`}>
                        Row {issue.rowNumber}: {issue.message}
                      </li>
                    ))}
                    {plan.issues.length > 30 && (
                      <li>+{plan.issues.length - 30} additional validation notes</li>
                    )}
                  </ul>
                </div>
              )}

              {/* Preview Tabs */}
              {totalActionableRecords > 0 && (
                <div className="border border-slate-200 rounded-xl overflow-hidden">
                  <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setPreviewTab('users')}
                        className={`px-3 py-1 text-xs font-medium rounded-md transition-colors ${
                          previewTab === 'users'
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        Accounts ({plan.users.length.toLocaleString()})
                      </button>
                      <button
                        type="button"
                        onClick={() => setPreviewTab('enrollments')}
                        className={`px-3 py-1 text-xs font-medium rounded-md transition-colors ${
                          previewTab === 'enrollments'
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        Enrollments ({plan.enrollments.length.toLocaleString()})
                      </button>
                      <button
                        type="button"
                        onClick={() => setPreviewTab('courses')}
                        className={`px-3 py-1 text-xs font-medium rounded-md transition-colors ${
                          previewTab === 'courses'
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        Courses ({plan.courses.length.toLocaleString()})
                      </button>
                      <button
                        type="button"
                        onClick={() => setPreviewTab('invites')}
                        className={`px-3 py-1 text-xs font-medium rounded-md transition-colors ${
                          previewTab === 'invites'
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        Invites ({plan.invites.length.toLocaleString()})
                      </button>
                    </div>
                    <span className="text-xs text-slate-500">
                      Showing up to {PREVIEW_LIMIT} preview rows
                    </span>
                  </div>

                  <div className="overflow-x-auto max-h-60">
                    {previewTab === 'users' && (
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="border-b border-slate-200 bg-slate-50/50 text-slate-500">
                            <th className="py-2 px-4 font-medium">Name</th>
                            <th className="py-2 px-4 font-medium">Role</th>
                            <th className="py-2 px-4 font-medium">Program / Department</th>
                            <th className="py-2 px-4 font-medium">Details</th>
                            <th className="py-2 px-4 font-medium">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {plan.users.length === 0 ? (
                            <tr>
                              <td colSpan={5} className="py-6 text-center text-slate-500">
                                No student or teacher profile rows detected in this CSV.
                              </td>
                            </tr>
                          ) : (
                            plan.users.slice(0, PREVIEW_LIMIT).map((u) => (
                              <tr key={u.uid}>
                                <td className="py-2 px-4 font-medium text-slate-900">
                                  {u.displayName}
                                </td>
                                <td className="py-2 px-4 text-slate-700">
                                  {ACCOUNT_TYPE_META[u.accountType].label}
                                </td>
                                <td className="py-2 px-4 text-slate-600">{u.department}</td>
                                <td className="py-2 px-4 text-slate-600">
                                  {u.studentInfo || u.teacherInfo || '—'}
                                </td>
                                <td className="py-2 px-4 capitalize text-slate-700">
                                  {u.status}
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    )}

                    {previewTab === 'enrollments' && (
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="border-b border-slate-200 bg-slate-50/50 text-slate-500">
                            <th className="py-2 px-4 font-medium">Course</th>
                            <th className="py-2 px-4 font-medium">Student</th>
                            <th className="py-2 px-4 font-medium">Status</th>
                            <th className="py-2 px-4 font-medium">Grade</th>
                            <th className="py-2 px-4 font-medium text-right">Attendance</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {plan.enrollments.length === 0 ? (
                            <tr>
                              <td colSpan={5} className="py-6 text-center text-slate-500">
                                No student enrollment rows detected in this CSV.
                              </td>
                            </tr>
                          ) : (
                            plan.enrollments.slice(0, PREVIEW_LIMIT).map((e) => (
                              <tr key={e.id}>
                                <td className="py-2 px-4 font-medium text-slate-900">
                                  {e.courseCode} · {e.courseTitle}
                                </td>
                                <td className="py-2 px-4 text-slate-700">{e.studentName}</td>
                                <td className="py-2 px-4 capitalize text-slate-700">
                                  {e.status}
                                </td>
                                <td className="py-2 px-4 font-mono-tabular text-slate-700">
                                  {e.grade}
                                </td>
                                <td className="py-2 px-4 font-mono-tabular text-right text-slate-700">
                                  {e.attendancePct}%
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    )}

                    {previewTab === 'courses' && (
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="border-b border-slate-200 bg-slate-50/50 text-slate-500">
                            <th className="py-2 px-4 font-medium">Code</th>
                            <th className="py-2 px-4 font-medium">Title</th>
                            <th className="py-2 px-4 font-medium">Program</th>
                            <th className="py-2 px-4 font-medium">Room & Schedule</th>
                            <th className="py-2 px-4 font-medium">Instructor</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {plan.courses.length === 0 ? (
                            <tr>
                              <td colSpan={5} className="py-6 text-center text-slate-500">
                                No course rows detected in this CSV.
                              </td>
                            </tr>
                          ) : (
                            plan.courses.slice(0, PREVIEW_LIMIT).map((c) => (
                              <tr key={c.id}>
                                <td className="py-2 px-4 font-mono-tabular font-semibold text-slate-900">
                                  {c.code}
                                </td>
                                <td className="py-2 px-4 font-medium text-slate-900">
                                  {c.title}
                                </td>
                                <td className="py-2 px-4 text-slate-600">{c.department}</td>
                                <td className="py-2 px-4 text-slate-600">
                                  {c.room ? `${c.room} · ` : ''}
                                  {c.schedule}
                                </td>
                                <td className="py-2 px-4 text-slate-700">{c.teacherName}</td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    )}

                    {previewTab === 'invites' && (
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="border-b border-slate-200 bg-slate-50/50 text-slate-500">
                            <th className="py-2 px-4 font-medium">Name</th>
                            <th className="py-2 px-4 font-medium">Email</th>
                            <th className="py-2 px-4 font-medium">Role</th>
                            <th className="py-2 px-4 font-medium">Department</th>
                            <th className="py-2 px-4 font-medium">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {plan.invites.length === 0 ? (
                            <tr>
                              <td colSpan={5} className="py-6 text-center text-slate-500">
                                No staff or teacher invite rows detected in this CSV.
                              </td>
                            </tr>
                          ) : (
                            plan.invites.slice(0, PREVIEW_LIMIT).map((inv) => (
                              <tr key={inv.id}>
                                <td className="py-2 px-4 font-medium text-slate-900">
                                  {inv.displayName}
                                </td>
                                <td className="py-2 px-4 font-mono-tabular text-slate-600">
                                  {inv.email}
                                </td>
                                <td className="py-2 px-4 capitalize text-slate-700">
                                  {inv.accountType}
                                </td>
                                <td className="py-2 px-4 text-slate-600">{inv.department}</td>
                                <td className="py-2 px-4 capitalize text-slate-700">
                                  {inv.status}
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {progressText && (
            <div className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-xs text-blue-900 font-medium">
              {progressText}
            </div>
          )}

          {errorMessage && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800">
              {errorMessage}
            </div>
          )}

          {importSummary && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3.5 text-xs text-emerald-900 flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <p className="font-semibold">CSV Import Completed Successfully</p>
                <p>
                  Saved{' '}
                  <span className="font-mono-tabular font-semibold">
                    {importSummary.usersSaved.toLocaleString()}
                  </span>{' '}
                  account profile(s),{' '}
                  <span className="font-mono-tabular font-semibold">
                    {importSummary.coursesSaved.toLocaleString()}
                  </span>{' '}
                  course(s),{' '}
                  <span className="font-mono-tabular font-semibold">
                    {importSummary.enrollmentsSaved.toLocaleString()}
                  </span>{' '}
                  enrollment(s),{' '}
                  <span className="font-mono-tabular font-semibold">
                    {importSummary.invitesSaved.toLocaleString()}
                  </span>{' '}
                  role authorization(s), and{' '}
                  <span className="font-mono-tabular font-semibold">
                    {importSummary.scholarshipsSaved.toLocaleString()}
                  </span>{' '}
                  new scholarship catalog program(s).
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-slate-200 bg-slate-50/70 flex items-center justify-end gap-3">
          <button
            type="button"
            disabled={importing}
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors disabled:opacity-50"
          >
            {importSummary ? 'Done' : 'Cancel'}
          </button>
          {plan && !importSummary && (
            <button
              type="button"
              disabled={importing || totalActionableRecords === 0}
              onClick={handleCommitImport}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-blue-800 hover:bg-blue-900 rounded-lg transition-colors disabled:opacity-50 whitespace-nowrap"
            >
              <Upload className="w-3.5 h-3.5" />
              {importing
                ? 'Importing Records...'
                : `Import ${totalActionableRecords.toLocaleString()} Record${totalActionableRecords === 1 ? '' : 's'}`}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
