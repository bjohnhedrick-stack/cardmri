import React, { useEffect, useState } from 'react';
import { BookOpen, Camera, LogOut, Menu, Pencil, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { compressProfileImage, getInitials } from '../lib/imageUtils';
import { UserManualView } from './UserManualView';
import {
  ACCOUNT_TYPE_META,
  COLLEGE_PROGRAMS,
  VALIDATION_LIMITS,
} from '../types/portal';

export interface NavSection {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: number;
}

interface DashboardShellProps {
  sections: NavSection[];
  activeSection: string;
  onSelectSection: (id: string) => void;
  primaryAction?: {
    label: string;
    onClick: () => void;
  };
  children: React.ReactNode;
}

export function DashboardShell({
  sections,
  activeSection,
  onSelectSection,
  primaryAction,
  children,
}: DashboardShellProps) {
  const { profile, privateInfo, signOut, updateMyProfile } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [showManual, setShowManual] = useState(false);

  // Edit profile modal state
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [editName, setEditName] = useState('');
  const [editDepartment, setEditDepartment] = useState('');
  const [editPersonalGmail, setEditPersonalGmail] = useState('');
  const [editContactNumber, setEditContactNumber] = useState('');
  const [editTeacherInfo, setEditTeacherInfo] = useState('');
  const [editStudentInfo, setEditStudentInfo] = useState('');
  const [editPhotoDataUrl, setEditPhotoDataUrl] = useState('');
  const [processingPhoto, setProcessingPhoto] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);

  useEffect(() => {
    const handleOpen = () => setProfileModalOpen(true);
    window.addEventListener('cmdi-open-profile-modal', handleOpen);
    return () => window.removeEventListener('cmdi-open-profile-modal', handleOpen);
  }, []);

  useEffect(() => {
    if (profile && profileModalOpen) {
      setEditName(profile.displayName);
      setEditDepartment(profile.department);
      setEditPersonalGmail(privateInfo?.personalGmail || '');
      setEditContactNumber(privateInfo?.contactNumber || '');
      setEditTeacherInfo(profile.teacherInfo || '');
      setEditStudentInfo(profile.studentInfo || '');
      setEditPhotoDataUrl(profile.photoDataUrl || '');
      setProfileError(null);
    }
  }, [profile, privateInfo, profileModalOpen]);

  if (!profile) return null;

  const isTeacher = profile.accountType === 'teacher';
  const isStudent = profile.accountType === 'student';
  const meta = ACCOUNT_TYPE_META[profile.accountType];
  const activeLabel = showManual
    ? 'User Manual'
    : sections.find((s) => s.id === activeSection)?.label || 'Overview';

  const handlePhotoFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setProfileError(null);
    setProcessingPhoto(true);
    try {
      const compressed = await compressProfileImage(file);
      setEditPhotoDataUrl(compressed);
    } catch (err) {
      setProfileError(
        err instanceof Error ? err.message : 'Unable to process selected image.'
      );
    } finally {
      setProcessingPhoto(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileError(null);
    setSavingProfile(true);
    try {
      if (isTeacher) {
        await updateMyProfile({
          displayName: editName,
          personalGmail: editPersonalGmail,
          contactNumber: editContactNumber,
          teacherInfo: editTeacherInfo,
          photoDataUrl: editPhotoDataUrl,
        });
      } else if (isStudent) {
        await updateMyProfile({
          displayName: editName,
          department: editDepartment,
          personalGmail: editPersonalGmail,
          contactNumber: editContactNumber,
          studentInfo: editStudentInfo,
          photoDataUrl: editPhotoDataUrl,
        });
      } else {
        await updateMyProfile({
          displayName: editName,
          department: editDepartment,
          photoDataUrl: editPhotoDataUrl,
        });
      }
      setProfileModalOpen(false);
    } catch (err) {
      setProfileError(
        err instanceof Error ? err.message : 'Unable to save profile changes.'
      );
    } finally {
      setSavingProfile(false);
    }
  };

  const sidebarContent = (
    <div className="flex flex-col h-full bg-[#0B1426] text-slate-100">
      <div className="h-16 px-5 flex items-center gap-3 border-b border-white/[0.08] shrink-0">
        <div
          aria-hidden="true"
          className="w-8 h-8 rounded-lg bg-blue-500/15 border border-blue-400/25 flex items-center justify-center shrink-0"
        >
          <svg
            viewBox="0 0 24 24"
            className="w-4 h-4 text-blue-300"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M12 3L3 7.5L12 12L21 7.5L12 3Z" />
            <path d="M5.5 10.5V16.5C5.5 18.2 8.4 20 12 20C15.6 20 18.5 18.2 18.5 16.5V10.5" />
          </svg>
        </div>
        <span className="font-display text-[15px] font-semibold tracking-tight text-white whitespace-nowrap truncate">
          CMDI Campus Portal
        </span>
      </div>

      <div className="px-5 py-3.5 border-b border-white/[0.08]">
        <p className="text-xs font-semibold text-blue-300">
          {meta.shortTitle}
        </p>
        <p className="text-xs text-slate-400 mt-0.5 truncate">
          {isTeacher
            ? privateInfo?.personalGmail || 'Faculty Profile'
            : profile.department}
        </p>
      </div>

      <nav aria-label="Dashboard navigation" className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
        {sections.map(({ id, label, icon: Icon, badge }) => {
          const isActive = !showManual && activeSection === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => {
                setShowManual(false);
                onSelectSection(id);
                setMobileMenuOpen(false);
              }}
              className={`w-full flex items-center gap-3 px-3 py-2.5 text-[13px] font-medium rounded-lg transition-colors duration-150 whitespace-nowrap ${
                isActive
                  ? 'bg-white/12 text-white'
                  : 'text-slate-300 hover:bg-white/[0.06] hover:text-white'
              }`}
            >
              <Icon
                className={`w-4 h-4 shrink-0 ${
                  isActive ? 'text-blue-300' : 'text-slate-400'
                }`}
              />
              <span className="truncate">{label}</span>
              {typeof badge === 'number' && badge > 0 && (
                <span className="ml-auto font-mono-tabular text-[11px] font-medium text-blue-200 shrink-0">
                  {badge}
                </span>
              )}
            </button>
          );
        })}

        <div className="pt-3 mt-3 border-t border-white/[0.08]">
          <button
            type="button"
            onClick={() => {
              setShowManual(true);
              setMobileMenuOpen(false);
            }}
            className={`w-full flex items-center gap-3 px-3 py-2.5 text-[13px] font-medium rounded-lg transition-colors duration-150 whitespace-nowrap ${
              showManual
                ? 'bg-white/12 text-white'
                : 'text-slate-300 hover:bg-white/[0.06] hover:text-white'
            }`}
          >
            <BookOpen
              className={`w-4 h-4 shrink-0 ${
                showManual ? 'text-blue-300' : 'text-slate-400'
              }`}
            />
            <span className="truncate">User Manual</span>
          </button>
        </div>
      </nav>

      <div className="p-4 border-t border-white/[0.08] space-y-2.5">
        <div className="px-1 flex items-center gap-3">
          {profile.photoDataUrl ? (
            <img
              src={profile.photoDataUrl}
              alt={profile.displayName}
              className="w-9 h-9 rounded-full object-cover border border-white/20 shrink-0"
            />
          ) : (
            <div className="w-9 h-9 rounded-full bg-blue-500/20 border border-blue-400/30 flex items-center justify-center text-xs font-semibold text-blue-200 shrink-0">
              {getInitials(profile.displayName)}
            </div>
          )}
          <div className="min-w-0">
            <p className="text-sm font-medium text-white truncate">
              {profile.displayName}
            </p>
            <p className="text-xs text-slate-400 truncate">
              {meta.label}
              {privateInfo?.email ? ` · ${privateInfo.email}` : ''}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            setMobileMenuOpen(false);
            setProfileModalOpen(true);
          }}
          className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-slate-200 bg-white/[0.06] border border-white/10 hover:bg-white/10 hover:text-white rounded-lg transition-colors whitespace-nowrap"
        >
          <Pencil className="w-3.5 h-3.5 shrink-0 text-slate-400" />
          <span>
            {isTeacher
              ? 'Edit Teacher Profile'
              : isStudent
              ? 'Edit Student Profile'
              : 'Edit Profile'}
          </span>
        </button>
        <button
          type="button"
          onClick={signOut}
          className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-slate-300 hover:text-white hover:bg-white/[0.06] rounded-lg transition-colors whitespace-nowrap"
        >
          <LogOut className="w-3.5 h-3.5 shrink-0 text-slate-400" />
          <span>Sign Out</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F5F7FA] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-[#0B1426] border-r border-slate-900/20 z-20 print:hidden">
        {sidebarContent}
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-[2px]"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-64 max-w-full bg-[#0B1426] z-50 shadow-xl">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              aria-label="Close navigation menu"
              className="absolute top-4 right-4 p-1.5 text-slate-400 hover:text-white"
            >
              <X className="w-5 h-5" />
            </button>
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 print:pl-0 flex flex-col min-w-0">
        <header className="h-16 bg-white/95 backdrop-blur-sm border-b border-slate-200/80 px-6 lg:px-8 flex items-center justify-between gap-8 sticky top-0 z-10 print:hidden">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900"
            >
              <Menu className="w-5 h-5" />
            </button>
            <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-sm truncate">
              <span className="text-slate-500 hidden sm:inline">CMDI Campus Portal</span>
              <span className="text-slate-300 hidden sm:inline" aria-hidden="true">/</span>
              <span className="text-slate-600 font-medium">{meta.shortTitle}</span>
              <span className="text-slate-300" aria-hidden="true">/</span>
              <span className="text-slate-900 font-semibold truncate">{activeLabel}</span>
            </nav>
          </div>

          {primaryAction && !showManual && (
            <button
              type="button"
              onClick={primaryAction.onClick}
              className="px-4 py-2 text-xs font-medium text-white bg-blue-800 rounded-lg hover:bg-blue-900 transition-colors whitespace-nowrap shrink-0"
            >
              {primaryAction.label}
            </button>
          )}
        </header>

        <main className="flex-1 px-6 py-8 lg:px-8 max-w-7xl w-full mx-auto">
          {showManual ? (
            <UserManualView
              defaultSection={profile.accountType}
              onClose={() => setShowManual(false)}
              closeLabel={`Back to ${meta.shortTitle}`}
            />
          ) : (
            children
          )}
        </main>
      </div>

      {/* Edit Profile Modal */}
      {profileModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-profile-heading"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-[2px]"
        >
          <div className="w-full max-w-md portal-surface-elevated rounded-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50/60">
              <h2
                id="edit-profile-heading"
                className="font-display text-base font-semibold text-slate-900"
              >
                {isTeacher
                  ? 'Edit Teacher Profile'
                  : isStudent
                  ? 'Edit Student Profile'
                  : 'Edit Profile & Department'}
              </h2>
              <button
                type="button"
                onClick={() => setProfileModalOpen(false)}
                aria-label="Close profile editor"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveProfile} className="p-6 space-y-4 max-h-[82vh] overflow-y-auto">
              <div className="flex items-center gap-4 pb-2 border-b border-slate-100">
                {editPhotoDataUrl ? (
                  <img
                    src={editPhotoDataUrl}
                    alt={editName || profile.displayName}
                    className="w-16 h-16 rounded-full object-cover border border-slate-200 shrink-0"
                  />
                ) : (
                  <div className="w-16 h-16 rounded-full bg-blue-50 border border-blue-200 flex items-center justify-center text-base font-semibold text-blue-800 shrink-0">
                    {getInitials(editName || profile.displayName)}
                  </div>
                )}
                <div className="space-y-1.5 min-w-0">
                  <p className="text-xs font-medium text-slate-700">Profile Picture</p>
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg cursor-pointer transition-colors">
                      <Camera className="w-3.5 h-3.5 text-slate-500" />
                      <span>{processingPhoto ? 'Processing...' : 'Upload Photo'}</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        onChange={handlePhotoFileChange}
                        disabled={processingPhoto}
                        className="sr-only"
                      />
                    </label>
                    {editPhotoDataUrl && (
                      <button
                        type="button"
                        onClick={() => setEditPhotoDataUrl('')}
                        className="px-2.5 py-1.5 text-xs font-medium text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 rounded-lg transition-colors"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  minLength={VALIDATION_LIMITS.DISPLAY_NAME_MIN}
                  maxLength={VALIDATION_LIMITS.DISPLAY_NAME_MAX}
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800"
                />
              </div>

              {isTeacher ? (
                <>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Gmail Address (@gmail.com)
                    </label>
                    <input
                      type="email"
                      maxLength={VALIDATION_LIMITS.PERSONAL_GMAIL_MAX}
                      value={editPersonalGmail}
                      onChange={(e) => setEditPersonalGmail(e.target.value)}
                      placeholder="name@gmail.com"
                      className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Contact Number
                    </label>
                    <input
                      type="tel"
                      maxLength={VALIDATION_LIMITS.CONTACT_NUMBER_MAX}
                      value={editContactNumber}
                      onChange={(e) => setEditContactNumber(e.target.value)}
                      placeholder="0917-555-0148"
                      className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-xs font-medium text-slate-700">
                        Teacher Info (Limited Info)
                      </label>
                      <span className="font-mono-tabular text-[11px] text-slate-500">
                        {editTeacherInfo.length} / {VALIDATION_LIMITS.TEACHER_INFO_MAX}
                      </span>
                    </div>
                    <textarea
                      rows={3}
                      maxLength={VALIDATION_LIMITS.TEACHER_INFO_MAX}
                      value={editTeacherInfo}
                      onChange={(e) => setEditTeacherInfo(e.target.value)}
                      placeholder="Short faculty bio, subjects handled, or consultation hours (max 160 chars)"
                      className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800 resize-none"
                    />
                    <p className="text-[11px] text-slate-500 mt-1">
                      Visible to students when they open subjects they are enrolled in.
                    </p>
                  </div>
                </>
              ) : (
                <>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Quick Select College Course / Program
                    </label>
                    <select
                      value={
                        COLLEGE_PROGRAMS.includes(
                          editDepartment as (typeof COLLEGE_PROGRAMS)[number]
                        )
                          ? editDepartment
                          : ''
                      }
                      onChange={(e) => {
                        if (e.target.value) setEditDepartment(e.target.value);
                      }}
                      className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800"
                    >
                      <option value="">Choose a college course or type custom below...</option>
                      {COLLEGE_PROGRAMS.map((program) => (
                        <option key={program} value={program}>
                          {program}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      {meta.departmentLabel} (Custom or Selected)
                    </label>
                    <input
                      type="text"
                      required
                      minLength={VALIDATION_LIMITS.DEPARTMENT_MIN}
                      maxLength={VALIDATION_LIMITS.DEPARTMENT_MAX}
                      value={editDepartment}
                      onChange={(e) => setEditDepartment(e.target.value)}
                      placeholder={meta.departmentPlaceholder}
                      className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800"
                    />
                  </div>

                  {isStudent && (
                    <>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Gmail Address (@gmail.com)
                        </label>
                        <input
                          type="email"
                          maxLength={VALIDATION_LIMITS.PERSONAL_GMAIL_MAX}
                          value={editPersonalGmail}
                          onChange={(e) => setEditPersonalGmail(e.target.value)}
                          placeholder="name@gmail.com"
                          className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Contact Number
                        </label>
                        <input
                          type="tel"
                          maxLength={VALIDATION_LIMITS.CONTACT_NUMBER_MAX}
                          value={editContactNumber}
                          onChange={(e) => setEditContactNumber(e.target.value)}
                          placeholder="0918-555-0192"
                          className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800"
                        />
                      </div>

                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <label className="block text-xs font-medium text-slate-700">
                            Student Info (Limited Info)
                          </label>
                          <span className="font-mono-tabular text-[11px] text-slate-500">
                            {editStudentInfo.length} / {VALIDATION_LIMITS.STUDENT_INFO_MAX}
                          </span>
                        </div>
                        <textarea
                          rows={3}
                          maxLength={VALIDATION_LIMITS.STUDENT_INFO_MAX}
                          value={editStudentInfo}
                          onChange={(e) => setEditStudentInfo(e.target.value)}
                          placeholder="Short student bio, year level, or academic focus (max 160 chars)"
                          className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800 resize-none"
                        />
                        <p className="text-[11px] text-slate-500 mt-1">
                          Visible to your teachers in the student roster.
                        </p>
                      </div>
                    </>
                  )}
                </>
              )}

              {profileError && (
                <p className="text-xs text-red-700">{profileError}</p>
              )}

              <div className="pt-2 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setProfileModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingProfile}
                  className="px-4 py-2 text-xs font-medium text-white bg-blue-800 rounded-lg hover:bg-blue-900 disabled:opacity-60"
                >
                  {savingProfile ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
