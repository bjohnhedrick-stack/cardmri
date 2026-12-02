import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Award,
  BookOpen,
  Building2,
  CalendarDays,
  Check,
  ClipboardCheck,
  Copy,
  Download,
  FileSpreadsheet,
  GraduationCap,
  HelpCircle,
  KeyRound,
  Megaphone,
  Printer,
  Search,
  ShieldCheck,
  Star,
  Terminal,
  Users,
} from 'lucide-react';
import { ADMIN_ACCOUNT_CONFIG, COLLEGE_PROGRAMS, REQUIRED_EMAIL_DOMAIN } from '../types/portal';
import { downloadTechnicalDocs } from '../lib/techDocsDownload';

export type ManualSectionId =
  | 'setup'
  | 'auth'
  | 'admin'
  | 'staff'
  | 'teacher'
  | 'student'
  | 'faq';

interface UserManualViewProps {
  defaultSection?: ManualSectionId;
  onClose?: () => void;
  closeLabel?: string;
}

interface ManualTab {
  id: ManualSectionId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

const MANUAL_TABS: ManualTab[] = [
  { id: 'setup', label: 'Install & Run', icon: Terminal },
  { id: 'auth', label: 'Login & Access', icon: KeyRound },
  { id: 'admin', label: 'Admin Guide', icon: ShieldCheck },
  { id: 'staff', label: 'Staff & Registrar', icon: Building2 },
  { id: 'teacher', label: 'Teacher Guide', icon: ClipboardCheck },
  { id: 'student', label: 'Student Guide', icon: GraduationCap },
  { id: 'faq', label: 'FAQ & Support', icon: HelpCircle },
];

const INSTALL_COMMANDS = [
  {
    step: '01',
    title: 'Clone the GitHub Repository',
    description: 'Download the CMDI Campus Portal source code and open the project directory.',
    command: 'git clone https://github.com/bjohnhedrick-stack/cardmri.git && cd cardmri',
  },
  {
    step: '02',
    title: 'Install Project Dependencies',
    description: 'Install React 19, TypeScript, Tailwind CSS v4, Vite 8, and Firebase SDK packages.',
    command: 'npm install',
  },
  {
    step: '03',
    title: 'Start the Local Development Server',
    description: 'Launch Vite on port 3000 and open http://localhost:3000 in your browser.',
    command: 'npm run dev',
  },
  {
    step: '04',
    title: 'Run Type Checks, Security Audit & Production Build',
    description: 'Verify zero TypeScript errors, audit Firestore rules, and generate the production bundle.',
    command: 'npm run lint && npx eslint firestore.rules && npm run build',
  },
];

const FAQ_ITEMS = [
  {
    issue: `Only ${REQUIRED_EMAIL_DOMAIN} email addresses are permitted`,
    cause: 'Sign-in or registration was attempted with a personal @gmail.com or external domain.',
    resolution: `Enter your official ${REQUIRED_EMAIL_DOMAIN} institutional email address.`,
  },
  {
    issue: 'Staff or Teacher account opened as Student',
    cause: 'An Administrator had not created a matching role invitation before first login.',
    resolution: 'Ask the Administrator to issue an invite in Accounts & Roles for your exact @cmdi.edu.ph email.',
  },
  {
    issue: 'Schedule conflict alert appears while creating a course',
    cause: 'The chosen Building/Room or Teacher already has an overlapping class on that weekday.',
    resolution: 'Select an available Building 1–5 / Room 1–15 slot or tick the intentional override checkbox if approved.',
  },
  {
    issue: 'Selected document image exceeds size limit',
    cause: 'Dense photo exceeded 32 KB even after automatic multi-pass JPEG downscaling.',
    resolution: 'Crop tightly around the document page or upload a lower-resolution photo.',
  },
  {
    issue: 'Resolved task or finalized scholarship cannot be edited',
    cause: 'Firestore security rules lock resolved tasks and approved/rejected scholarships for audit integrity.',
    resolution: 'Contact the Administrator if a finalized record requires administrative correction.',
  },
  {
    issue: 'Unable to submit a Teacher Rating for a subject',
    cause: 'Course-verified ratings require an active enrolled or completed status in that subject.',
    resolution: 'Wait for your subject teacher to approve your pending enrollment request first.',
  },
];

function CommandBlock({
  step,
  title,
  description,
  command,
}: {
  step: string;
  title: string;
  description: string;
  command: string;
}) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(command);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Fallback ignored if clipboard permissions restricted
    }
  };

  return (
    <div className="portal-surface rounded-xl p-5 space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="text-xs text-slate-500 font-mono-tabular">Step {step}</p>
          <h3 className="font-display text-sm font-semibold text-slate-900 mt-0.5">{title}</h3>
          <p className="text-xs text-slate-600 mt-1 leading-relaxed">{description}</p>
        </div>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 print:hidden"
        >
          {copied ? (
            <>
              <Check className="w-3.5 h-3.5 text-emerald-700" />
              <span className="text-emerald-700">Copied</span>
            </>
          ) : (
            <>
              <Copy className="w-3.5 h-3.5 text-slate-500" />
              <span>Copy</span>
            </>
          )}
        </button>
      </div>
      <pre className="bg-[#0B1426] text-slate-100 rounded-lg px-4 py-3 text-xs font-mono-tabular overflow-x-auto leading-relaxed">
        <code>{command}</code>
      </pre>
    </div>
  );
}

function StepList({
  steps,
}: {
  steps: { title: string; detail: string }[];
}) {
  return (
    <ol className="space-y-3.5">
      {steps.map((item, idx) => (
        <li key={item.title} className="flex items-start gap-3.5">
          <span className="w-6 h-6 rounded-md bg-blue-50 border border-blue-200 text-blue-800 font-mono-tabular text-xs font-semibold flex items-center justify-center shrink-0 mt-0.5">
            {String(idx + 1).padStart(2, '0')}
          </span>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-slate-900">{item.title}</p>
            <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">{item.detail}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}

function PreviewWindow({
  route,
  caption,
  children,
}: {
  route: string;
  caption: string;
  children: React.ReactNode;
}) {
  return (
    <figure className="portal-surface rounded-xl overflow-hidden">
      <div className="px-4 py-2.5 bg-slate-100/90 border-b border-slate-200 flex items-center justify-between gap-3">
        <span className="font-mono-tabular text-[11px] text-slate-600 truncate">
          cmdi-campus-portal/{route}
        </span>
        <span className="text-[11px] text-slate-500 whitespace-nowrap shrink-0">
          Interface Preview
        </span>
      </div>
      <div className="p-4 bg-[#F5F7FA]">{children}</div>
      <figcaption className="px-4 py-2.5 bg-white border-t border-slate-200/80 text-xs text-slate-600">
        {caption}
      </figcaption>
    </figure>
  );
}

export function UserManualView({
  defaultSection = 'setup',
  onClose,
  closeLabel = 'Back',
}: UserManualViewProps) {
  const [activeTab, setActiveTab] = useState<ManualSectionId>(defaultSection);
  const [searchQuery, setSearchQuery] = useState('');
  const [previewFailed, setPreviewFailed] = useState(false);
  const [downloadingDocx, setDownloadingDocx] = useState(false);

  const handleDownloadTechDocs = async () => {
    if (downloadingDocx) return;
    setDownloadingDocx(true);
    try {
      await downloadTechnicalDocs();
    } finally {
      setDownloadingDocx(false);
    }
  };

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const matchingTabs = useMemo(() => {
    if (!normalizedQuery) return new Set<ManualSectionId>([activeTab]);
    const keywords: Record<ManualSectionId, string> = {
      setup: 'install clone npm run dev build lint firebase config setup prerequisites port 3000 rules',
      auth: 'login sign up register google admin@cmdi.edu.ph CmdiAdmin2026 password account role',
      admin: 'admin invite staff teacher directory status suspend announcement target audience course edit',
      staff: 'staff registrar task facilities admissions it support schedule building room conflict scholarship review',
      teacher: 'teacher weekly schedule subjects attendance mark all present csv export gradebook ratings',
      student: 'student gpa catalog enroll calendar jan dec annual attendance teacher ratings scholarship upload csv',
      faq: 'error permission denied size limit 32kb resolved locked invite trouble domain cmdi.edu.ph',
    };
    const matches = new Set<ManualSectionId>();
    (Object.keys(keywords) as ManualSectionId[]).forEach((key) => {
      if (keywords[key].includes(normalizedQuery)) {
        matches.add(key);
      }
    });
    if (matches.size === 0) {
      FAQ_ITEMS.forEach((f) => {
        if (
          f.issue.toLowerCase().includes(normalizedQuery) ||
          f.cause.toLowerCase().includes(normalizedQuery) ||
          f.resolution.toLowerCase().includes(normalizedQuery)
        ) {
          matches.add('faq');
        }
      });
    }
    return matches;
  }, [activeTab, normalizedQuery]);

  const showSection = (id: ManualSectionId) =>
    normalizedQuery ? matchingTabs.has(id) : activeTab === id;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="portal-surface rounded-xl p-6">
        <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <span>CARD - MRI Development Institute, Inc.</span>
              <span aria-hidden="true">·</span>
              <span>Bay, Laguna</span>
              <span aria-hidden="true">·</span>
              <span>Deliverable 03</span>
            </div>
            <h1 className="font-display text-2xl font-semibold text-slate-900 tracking-tight">
              CMDI Campus Portal User Manual
            </h1>
            <p className="text-sm text-slate-600 max-w-xl">
              Step-by-step instructions for installing, running, and operating the Administrator, Staff, Teacher, and Student workspaces.
            </p>
          </div>

          <div className="flex flex-wrap lg:flex-nowrap items-center gap-2 shrink-0 print:hidden">
            <button
              type="button"
              onClick={handleDownloadTechDocs}
              disabled={downloadingDocx}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
            >
              <Download className="w-3.5 h-3.5 text-blue-800" />
              <span>{downloadingDocx ? 'Preparing .docx…' : 'Download Tech Docs (.docx)'}</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
            >
              <Printer className="w-3.5 h-3.5 text-slate-500" />
              <span>Print / Save PDF</span>
            </button>
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-blue-800 rounded-lg hover:bg-blue-900 transition-colors whitespace-nowrap shrink-0"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>{closeLabel}</span>
              </button>
            )}
          </div>
        </div>

        {/* Search & Chapter Navigation */}
        <div className="mt-5 pt-5 border-t border-slate-200/80 flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4 print:hidden">
          <div
            role="tablist"
            aria-label="User Manual Chapters"
            className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-xl"
          >
            {MANUAL_TABS.map(({ id, label, icon: Icon }) => {
              const isSelected = !normalizedQuery && activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => {
                    setSearchQuery('');
                    setActiveTab(id);
                  }}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                    isSelected
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>

          <div className="relative w-full xl:w-72 shrink-0">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search setup, roles, or FAQ..."
              aria-label="Search user manual"
              className="w-full pl-8 pr-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800/20 focus:border-blue-800"
            />
          </div>
        </div>
      </div>

      {normalizedQuery && matchingTabs.size === 0 && (
        <div className="portal-surface rounded-xl p-8 text-center">
          <BookOpen className="w-8 h-8 text-slate-400 mx-auto mb-2" />
          <p className="text-sm font-semibold text-slate-900">
            No manual sections matched &ldquo;{searchQuery}&rdquo;
          </p>
          <p className="text-xs text-slate-500 mt-1">
            Try searching for terms like &ldquo;schedule&rdquo;, &ldquo;attendance&rdquo;, &ldquo;scholarship&rdquo;, &ldquo;npm&rdquo;, or &ldquo;admin&rdquo;.
          </p>
          <button
            type="button"
            onClick={() => setSearchQuery('')}
            className="mt-4 px-3.5 py-2 text-xs font-medium text-blue-800 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors"
          >
            Clear Search
          </button>
        </div>
      )}

      {/* 1. Installing & Running */}
      {showSection('setup') && (
        <section className="space-y-5">
          <div className="grid lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-7 space-y-4">
              <div className="portal-surface rounded-xl p-6 space-y-5">
                <div>
                  <p className="text-xs text-blue-800 font-medium">Chapter 01 · Environment Setup</p>
                  <h2 className="font-display text-lg font-semibold text-slate-900 mt-0.5">
                    Installing & Running the System Locally
                  </h2>
                  <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                    Follow these steps to clone, configure Firebase, and launch the CMDI Campus Portal on port 3000.
                  </p>
                </div>

                <div className="grid sm:grid-cols-2 gap-3 pt-1">
                  {INSTALL_COMMANDS.map((cmd) => (
                    <CommandBlock
                      key={cmd.step}
                      step={cmd.step}
                      title={cmd.title}
                      description={cmd.description}
                      command={cmd.command}
                    />
                  ))}
                </div>
              </div>
            </div>

            <div className="lg:col-span-5 space-y-4">
              <div className="portal-surface rounded-xl p-6 space-y-4">
                <h3 className="font-display text-sm font-semibold text-slate-900">
                  Prerequisites & Firebase Checklist
                </h3>
                <StepList
                  steps={[
                    {
                      title: 'Install Node.js v20+ & Git',
                      detail: 'Verify Node.js (v20.0.0 or higher) and npm are available in your terminal.',
                    },
                    {
                      title: 'Verify firebase-applet-config.json',
                      detail: 'Confirm projectId, apiKey, authDomain, and firestoreDatabaseId match your Firebase project.',
                    },
                    {
                      title: 'Enable Auth Sign-In Providers',
                      detail: 'In Firebase Console → Authentication → Sign-in method, enable Google Sign-In and Email/Password.',
                    },
                    {
                      title: 'Deploy Firestore Security Rules',
                      detail: 'Ensure firestore.rules is deployed so @cmdi.edu.ph domain verification and RBAC rules are active.',
                    },
                  ]}
                />
              </div>

              <div className="portal-surface rounded-xl overflow-hidden">
                <div className="px-5 py-3.5 border-b border-slate-200/80 bg-slate-50/70">
                  <h3 className="font-display text-sm font-semibold text-slate-900">
                    Supported Campus Scope
                  </h3>
                </div>
                <div className="p-5 space-y-3 text-xs">
                  <div className="flex justify-between gap-4 py-1 border-b border-slate-100">
                    <span className="text-slate-500">Institutional Domain</span>
                    <span className="font-mono-tabular font-semibold text-slate-900">{REQUIRED_EMAIL_DOMAIN}</span>
                  </div>
                  <div className="flex justify-between gap-4 py-1 border-b border-slate-100">
                    <span className="text-slate-500">Campus Classrooms</span>
                    <span className="font-mono-tabular font-semibold text-slate-900">Building 1–5 · Room 1–15 (75)</span>
                  </div>
                  <div className="flex justify-between gap-4 py-1 border-b border-slate-100">
                    <span className="text-slate-500">Schedule Grid Window</span>
                    <span className="font-mono-tabular font-semibold text-slate-900">Mon–Sun · 7:00 AM–7:30 PM</span>
                  </div>
                  <div className="pt-1">
                    <p className="text-slate-500 mb-1.5">Covered College Programs ({COLLEGE_PROGRAMS.length})</p>
                    <ul className="space-y-1 text-slate-700">
                      {COLLEGE_PROGRAMS.map((p) => (
                        <li key={p}>{p}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* 2. Login & Registration */}
      {showSection('auth') && (
        <section className="grid lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-6 portal-surface rounded-xl p-6 space-y-5">
            <div>
              <p className="text-xs text-blue-800 font-medium">Chapter 02 · Authentication & Onboarding</p>
              <h2 className="font-display text-lg font-semibold text-slate-900 mt-0.5">
                Signing In & Student Registration
              </h2>
            </div>

            <StepList
              steps={[
                {
                  title: `Student Self-Registration (#/signup)`,
                  detail: `Switch to the Sign Up tab, enter your Full Name, an institutional ${REQUIRED_EMAIL_DOMAIN} email, and a password (6+ characters). External personal domains are automatically rejected.`,
                },
                {
                  title: `Google Sign-In (${REQUIRED_EMAIL_DOMAIN})`,
                  detail: 'Click Continue with Google to sign in with your CMDI workspace account. Invited Staff and Teachers automatically receive their assigned workspace.',
                },
                {
                  title: 'Administrator Console Access',
                  detail: `Use the Administrator Account card on the login screen or sign in manually with ${ADMIN_ACCOUNT_CONFIG.email} (default passcode: ${ADMIN_ACCOUNT_CONFIG.defaultPasscode}).`,
                },
                {
                  title: 'Automatic Role-Guarded Routing',
                  detail: 'Once signed in, the portal locks your session to your authorized route (#/dashboard/admin, /staff, /teacher, or /student).',
                },
              ]}
            />
          </div>

          <div className="lg:col-span-6">
            <PreviewWindow
              route="#/login"
              caption="Split-screen Authentication Portal showing CMDI campus backdrop, institutional email form, Google Sign-In, and Administrator Console access."
            >
              <div className="grid grid-cols-12 rounded-xl overflow-hidden border border-slate-200 bg-white">
                <div className="col-span-5 relative min-h-[210px] bg-[#0B1426] p-4 flex flex-col justify-between text-white">
                  {!previewFailed ? (
                    <img
                      src="/assets/aistudio/image_15fec258.png"
                      alt="CMDI Bay Campus entrance preview"
                      referrerPolicy="no-referrer"
                      onError={() => setPreviewFailed(true)}
                      className="absolute inset-0 w-full h-full object-cover opacity-55"
                    />
                  ) : null}
                  <div className="relative z-10 flex items-center justify-between text-[11px] font-semibold">
                    <span>CMDI Campus Portal</span>
                    <span className="font-mono-tabular text-blue-200">cmdi.edu.ph</span>
                  </div>
                  <div className="relative z-10 space-y-1">
                    <p className="text-[10px] text-blue-200">CARD - MRI Development Institute, Inc.</p>
                    <p className="font-display text-sm font-semibold leading-snug">
                      One unified portal tailored to every campus role.
                    </p>
                    <p className="text-[10px] text-slate-300">Admin · Staff · Teacher · Student</p>
                  </div>
                </div>
                <div className="col-span-7 p-4 space-y-2.5">
                  <div className="grid grid-cols-2 gap-1 p-0.5 bg-slate-100 rounded-lg text-[11px] font-medium text-center">
                    <span className="bg-white text-slate-900 py-1 rounded-md shadow-2xs">Log In</span>
                    <span className="text-slate-600 py-1">Sign Up</span>
                  </div>
                  <div className="space-y-1.5 text-[11px]">
                    <div className="px-2.5 py-1.5 rounded-md border border-slate-200 text-slate-400 font-mono-tabular">
                      username@cmdi.edu.ph
                    </div>
                    <div className="px-2.5 py-1.5 rounded-md border border-slate-200 text-slate-400">
                      ••••••••
                    </div>
                    <div className="px-3 py-1.5 rounded-md bg-blue-800 text-white font-medium text-center">
                      Log In to Dashboard
                    </div>
                  </div>
                  <div className="pt-2 border-t border-slate-200 flex items-center justify-between text-[10px]">
                    <span className="font-semibold text-slate-800">Sign In as Administrator</span>
                    <span className="font-mono-tabular text-blue-800">{ADMIN_ACCOUNT_CONFIG.email}</span>
                  </div>
                </div>
              </div>
            </PreviewWindow>
          </div>
        </section>
      )}

      {/* 3. Administrator Guide */}
      {showSection('admin') && (
        <section className="grid lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-6 portal-surface rounded-xl p-6 space-y-5">
            <div>
              <p className="text-xs text-blue-800 font-medium">Chapter 03 · Administrator Console</p>
              <h2 className="font-display text-lg font-semibold text-slate-900 mt-0.5">
                Managing Accounts, Notices & Courses
              </h2>
            </div>

            <StepList
              steps={[
                {
                  title: 'Invite Staff & Faculty Accounts',
                  detail: 'Click Create Staff / Teacher (or open Accounts & Roles), enter their full name, @cmdi.edu.ph email, role, and unit. Their role activates automatically upon first login.',
                },
                {
                  title: 'Manage Directory & Account Statuses',
                  detail: 'Filter campus members by role or search query, and switch account status between Active, Pending, or Suspended.',
                },
                {
                  title: 'Broadcast Targeted Announcements',
                  detail: 'Open Announcements, compose your notice, and select Target Audience: All Roles, Students Only, Teachers Only, Staff Only, or Admins Only.',
                },
                {
                  title: 'Course Oversight & Conflict Override',
                  detail: 'Under Courses & Tasks, inspect operational queues and edit course rooms/times. If an edit overlaps an existing room or faculty slot, review the live conflict warning.',
                },
              ]}
            />
          </div>

          <div className="lg:col-span-6">
            <PreviewWindow
              route="#/dashboard/admin"
              caption="Administrator workspace displaying sidebar navigation badges, campus KPIs, and role-targeted announcement publishing."
            >
              <div className="grid grid-cols-12 rounded-xl overflow-hidden border border-slate-200 bg-white">
                <div className="col-span-4 bg-[#0B1426] text-slate-200 p-3 space-y-1.5 text-[11px]">
                  <p className="font-semibold text-white pb-2 border-b border-white/10">Administration</p>
                  <div className="px-2 py-1 rounded bg-white/12 text-white font-medium">Overview</div>
                  <div className="px-2 py-1 rounded flex justify-between text-slate-300">
                    <span>Accounts & Roles</span>
                    <span className="font-mono-tabular text-blue-300">2</span>
                  </div>
                  <div className="px-2 py-1 rounded text-slate-300">Announcements</div>
                  <div className="px-2 py-1 rounded flex justify-between text-slate-300">
                    <span>Courses & Tasks</span>
                    <span className="font-mono-tabular text-blue-300">3</span>
                  </div>
                </div>
                <div className="col-span-8 p-4 space-y-3">
                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div className="p-2 rounded-lg border border-slate-200 bg-slate-50/70">
                      <p className="text-[10px] text-slate-500">Users</p>
                      <p className="font-mono-tabular text-sm font-semibold text-slate-900">24</p>
                    </div>
                    <div className="p-2 rounded-lg border border-slate-200 bg-slate-50/70">
                      <p className="text-[10px] text-slate-500">Courses</p>
                      <p className="font-mono-tabular text-sm font-semibold text-slate-900">18</p>
                    </div>
                    <div className="p-2 rounded-lg border border-slate-200 bg-slate-50/70">
                      <p className="text-[10px] text-slate-500">Open Tasks</p>
                      <p className="font-mono-tabular text-sm font-semibold text-slate-900">3</p>
                    </div>
                  </div>
                  <div className="p-3 rounded-lg border border-slate-200 space-y-2 text-[11px]">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-slate-900 flex items-center gap-1.5">
                        <Megaphone className="w-3.5 h-3.5 text-blue-800" />
                        Campus Announcements
                      </span>
                      <span className="text-[10px] text-slate-500">Target: Teachers Only</span>
                    </div>
                    <p className="text-[11px] text-slate-600">
                      Final grade submission deadline · Dec 21 across Buildings 1–5.
                    </p>
                  </div>
                </div>
              </div>
            </PreviewWindow>
          </div>
        </section>
      )}

      {/* 4. Staff & Registrar Guide */}
      {showSection('staff') && (
        <section className="grid lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-6 portal-surface rounded-xl p-6 space-y-5">
            <div>
              <p className="text-xs text-blue-800 font-medium">Chapter 04 · Staff & Registrar Desk</p>
              <h2 className="font-display text-lg font-semibold text-slate-900 mt-0.5">
                Operations Queue, Scheduling & Scholarships
              </h2>
            </div>

            <StepList
              steps={[
                {
                  title: 'Track Operations & Registrar Tickets',
                  detail: 'Create tickets under Facilities, Admissions, IT Support, or Registrar with priority (Low to Urgent). Move status from Open → In Progress → Resolved (locked once resolved).',
                },
                {
                  title: 'Publish Multi-Building Class Schedules',
                  detail: 'Under Room & Class Schedules, pick the College Program, Building (1–5), Room (1–15), Instructor, and 30-minute time slots (7:00 AM–7:30 PM).',
                },
                {
                  title: 'Prevent Room & Teacher Double-Bookings',
                  detail: 'Live conflict detection flags overlapping rooms or teachers immediately before publishing. Pre-assign enrolled students directly if needed.',
                },
                {
                  title: 'Manage Scholarships & Review Submissions',
                  detail: 'Create open grants with 1–10 required documents. Review student attachments and set status to Under Review, Needs Revision (with notes), Approved, or Rejected.',
                },
              ]}
            />
          </div>

          <div className="lg:col-span-6">
            <PreviewWindow
              route="#/dashboard/staff"
              caption="Staff Schedule Builder with live room/teacher double-booking detection and Scholarship review status workflow."
            >
              <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100">
                  <span className="font-semibold text-slate-900 flex items-center gap-1.5">
                    <CalendarDays className="w-3.5 h-3.5 text-blue-800" />
                    IS201 · Data Structures and Algorithms
                  </span>
                  <span className="font-mono-tabular text-[11px] text-slate-600">
                    Building 2 - Room 4
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2 text-[11px]">
                  <div className="p-2 rounded-lg bg-slate-50 border border-slate-200">
                    <p className="text-slate-500">Program</p>
                    <p className="font-medium text-slate-900">BSIS</p>
                  </div>
                  <div className="p-2 rounded-lg bg-slate-50 border border-slate-200">
                    <p className="text-slate-500">Time Window</p>
                    <p className="font-mono-tabular font-medium text-slate-900">Mon, Wed · 8:00–9:30 AM</p>
                  </div>
                </div>
                <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-[11px] text-amber-900">
                  Conflict Check Active: Verifies zero overlap across all 75 rooms & faculty loads before publishing.
                </div>
                <div className="pt-1 flex items-center justify-between text-[11px] text-slate-600">
                  <span className="inline-flex items-center gap-1.5 font-medium text-slate-800">
                    <Award className="w-3.5 h-3.5 text-blue-800" />
                    CARD-MRI Academic Grant
                  </span>
                  <span>Submitted · Under Review · Approved</span>
                </div>
              </div>
            </PreviewWindow>
          </div>
        </section>
      )}

      {/* 5. Teacher Guide */}
      {showSection('teacher') && (
        <section className="grid lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-6 portal-surface rounded-xl p-6 space-y-5">
            <div>
              <p className="text-xs text-blue-800 font-medium">Chapter 05 · Teacher Workspace</p>
              <h2 className="font-display text-lg font-semibold text-slate-900 mt-0.5">
                Attendance, Roster Approvals, Grades & CSV Exports
              </h2>
            </div>

            <StepList
              steps={[
                {
                  title: 'Inspect Weekly Teaching Load',
                  detail: 'Open Weekly Schedule to view your Monday–Sunday classes, rooms, and student counts on the timetable board.',
                },
                {
                  title: 'Record Daily Attendance & Mark All Present',
                  detail: 'Under Subject Attendance, choose a course and date. Click Mark All Present for one-click batch recording, adjust Late/Excused/Absent entries, or click Export Attendance CSV.',
                },
                {
                  title: 'Approve Requests & Maintain Gradebook',
                  detail: 'Open Student Roster & Grades (badge shows pending requests). Approve or decline enrollments, enter course grades, and click Export Gradebook CSV.',
                },
                {
                  title: 'Review Evaluation Analytics & Post Notices',
                  detail: 'Inspect aggregated 5-criteria scores (Effort, Clarity, Support, Fairness, Engagement) under Student Ratings, and publish updates under Class Notices.',
                },
              ]}
            />
          </div>

          <div className="lg:col-span-6">
            <PreviewWindow
              route="#/dashboard/teacher"
              caption="Subject Attendance workspace featuring one-click Mark All Present batch save and Export Attendance CSV."
            >
              <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100">
                  <div>
                    <p className="font-semibold text-slate-900">IS201 · Subject Attendance</p>
                    <p className="font-mono-tabular text-[11px] text-slate-500">Session Date: 2026-12-02</p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="px-2.5 py-1 rounded-md bg-emerald-700 text-white text-[11px] font-medium">
                      Mark All Present
                    </span>
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-300 text-slate-700 text-[11px] font-medium">
                      <FileSpreadsheet className="w-3 h-3" />
                      Export CSV
                    </span>
                  </div>
                </div>
                <div className="space-y-1.5 text-[11px]">
                  <div className="flex items-center justify-between py-1.5 border-b border-slate-100">
                    <span className="font-medium text-slate-900">Jaiven Burgos · BSIS</span>
                    <span className="text-emerald-700 font-medium">Present · 95%</span>
                  </div>
                  <div className="flex items-center justify-between py-1.5 border-b border-slate-100">
                    <span className="font-medium text-slate-900">Camille Bautista · BSA</span>
                    <span className="text-amber-700 font-medium">Late · 92%</span>
                  </div>
                  <div className="flex items-center justify-between pt-1 text-slate-600">
                    <span className="inline-flex items-center gap-1">
                      <Star className="w-3.5 h-3.5 text-amber-500" />
                      Faculty Rating Overview
                    </span>
                    <span className="font-mono-tabular font-semibold text-slate-900">4.8 / 5.0 · 96% Recommend</span>
                  </div>
                </div>
              </div>
            </PreviewWindow>
          </div>
        </section>
      )}

      {/* 6. Student Guide */}
      {showSection('student') && (
        <section className="grid lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-6 portal-surface rounded-xl p-6 space-y-5">
            <div>
              <p className="text-xs text-blue-800 font-medium">Chapter 06 · Student Academic Portal</p>
              <h2 className="font-display text-lg font-semibold text-slate-900 mt-0.5">
                Courses, Term GPA, Calendar, Ratings & Scholarships
              </h2>
            </div>

            <StepList
              steps={[
                {
                  title: 'Track Grades, Term GPA & Export Records',
                  detail: 'Open My Courses & Grades to view enrolled classes, cumulative attendance %, Term GPA (4.0 scale), and click Export Grades CSV.',
                },
                {
                  title: 'Inspect Jan–Dec Attendance Calendar',
                  detail: 'Under Attendance (Jan–Dec), filter by year and subject. Click any highlighted date to view exact Present, Late, Excused, or Absent logs.',
                },
                {
                  title: 'Enroll in Courses & Evaluate Faculty',
                  detail: 'Browse active offerings in Course Catalog to submit enrollment requests. Once enrolled or completed, submit a 5-criteria evaluation under Teacher Ratings (anonymous option available).',
                },
                {
                  title: 'Apply for Campus Scholarships',
                  detail: 'Open Scholarships, upload requirement images (auto-compressed to fit securely), monitor review notes, and resubmit revisions if marked Needs Revision.',
                },
              ]}
            />
          </div>

          <div className="lg:col-span-6">
            <PreviewWindow
              route="#/dashboard/student"
              caption="Student Academic Summary displaying Term GPA KPI, Export Grades CSV button, and Jan–Dec attendance color legend."
            >
              <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3 text-xs">
                <div className="grid grid-cols-4 gap-2 text-center">
                  <div className="p-2 rounded-lg border border-slate-200 bg-slate-50/70">
                    <p className="text-[10px] text-slate-500">Enrolled</p>
                    <p className="font-mono-tabular text-sm font-semibold text-slate-900">4</p>
                  </div>
                  <div className="p-2 rounded-lg border border-slate-200 bg-slate-50/70">
                    <p className="text-[10px] text-slate-500">Attendance</p>
                    <p className="font-mono-tabular text-sm font-semibold text-emerald-700">97%</p>
                  </div>
                  <div className="p-2 rounded-lg border border-slate-200 bg-slate-50/70">
                    <p className="text-[10px] text-slate-500">Term GPA</p>
                    <p className="font-mono-tabular text-sm font-semibold text-blue-800">3.85</p>
                  </div>
                  <div className="p-2 rounded-lg border border-slate-200 bg-slate-50/70">
                    <p className="text-[10px] text-slate-500">Notices</p>
                    <p className="font-mono-tabular text-sm font-semibold text-slate-900">2</p>
                  </div>
                </div>
                <div className="flex items-center justify-between py-2 border-y border-slate-100">
                  <span className="font-medium text-slate-800">Annual Attendance Calendar (2026)</span>
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-300 text-slate-700 text-[11px] font-medium">
                    <FileSpreadsheet className="w-3 h-3" />
                    Export Grades CSV
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-600">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-xs bg-emerald-600" />
                    Present
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-xs bg-amber-500" />
                    Late
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-xs bg-sky-600" />
                    Excused
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-xs bg-rose-600" />
                    Absent
                  </span>
                </div>
              </div>
            </PreviewWindow>
          </div>
        </section>
      )}

      {/* 7. FAQ & Troubleshooting */}
      {showSection('faq') && (
        <section className="portal-surface rounded-xl overflow-hidden">
          <div className="px-6 py-5 border-b border-slate-200/80">
            <p className="text-xs text-blue-800 font-medium">Chapter 07 · Troubleshooting</p>
            <h2 className="font-display text-lg font-semibold text-slate-900 mt-0.5">
              Common Issues & Quick Resolutions
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-700">
                  <th className="py-3 px-6">Issue / Message</th>
                  <th className="py-3 px-6">Cause</th>
                  <th className="py-3 px-6">Recommended Resolution</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/80 text-xs">
                {FAQ_ITEMS.map((row) => (
                  <tr key={row.issue} className="hover:bg-slate-50/70">
                    <td className="py-3.5 px-6 font-medium text-slate-900 align-top">
                      {row.issue}
                    </td>
                    <td className="py-3.5 px-6 text-slate-600 align-top leading-relaxed">
                      {row.cause}
                    </td>
                    <td className="py-3.5 px-6 text-slate-700 align-top leading-relaxed">
                      {row.resolution}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Quick Role Switch Footer */}
      {!normalizedQuery && (
        <div className="portal-surface rounded-xl px-6 py-4 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600 print:hidden">
          <span className="inline-flex items-center gap-2">
            <Users className="w-3.5 h-3.5 text-slate-400" />
            <span>Need another section? Switch chapters above or use Search to jump directly to any topic.</span>
          </span>
          <span className="font-mono-tabular text-slate-500">
            CMDI Campus Portal · {REQUIRED_EMAIL_DOMAIN}
          </span>
        </div>
      )}
    </div>
  );
}
