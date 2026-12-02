import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut as firebaseSignOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  authenticateDemoCredentials,
  demoStoreActions,
  getAdminSession,
  getDemoSessionByUid,
} from '../lib/demoStore';
import {
  auth,
  db,
  FIREBASE_CONSOLE_AUTH_URL,
  googleProvider,
  handleFirestoreError,
  OperationType,
  sanitizeBoundedText,
} from '../lib/firebase';
import {
  ACCOUNT_TYPE_META,
  type AccountType,
  ADMIN_ACCOUNT_CONFIG,
  BOOTSTRAPPED_ADMIN_EMAIL,
  isValidInstitutionEmail,
  REQUIRED_EMAIL_DOMAIN,
  type RoleInvite,
  type UserPrivateInfo,
  type UserProfile,
  VALIDATION_LIMITS,
} from '../types/portal';

const ACTIVE_DEMO_UID_KEY = 'cmdi_active_local_uid';

interface PendingSignupDraft {
  displayName: string;
  accountType: AccountType;
}

interface EmailSignupPayload {
  email: string;
  password: string;
  displayName: string;
}

interface AuthContextValue {
  firebaseUser: User | null;
  profile: UserProfile | null;
  privateInfo: UserPrivateInfo | null;
  isLoading: boolean;
  isDemoSession: boolean;
  needsProfileSetup: boolean;
  isGrantedAdmin: boolean;
  isBootstrappedAdmin: boolean;
  authError: string | null;
  providerNotEnabledHint: string | null;
  clearAuthErrors: () => void;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  signInWithGoogle: () => Promise<void>;
  signUpAsStudent: (payload: EmailSignupPayload) => Promise<void>;
  loginAdminAccount: () => Promise<void>;
  completeStudentProfileSetup: (displayName: string) => Promise<void>;
  updateMyProfile: (payload: {
    displayName: string;
    department?: string;
    personalGmail?: string;
    contactNumber?: string;
    teacherInfo?: string;
    studentInfo?: string;
    photoDataUrl?: string;
  }) => Promise<void>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const PENDING_DRAFT_KEY_PREFIX = 'cmdi_pending_signup_';

function saveDraft(uid: string, draft: PendingSignupDraft) {
  try {
    localStorage.setItem(`${PENDING_DRAFT_KEY_PREFIX}${uid}`, JSON.stringify(draft));
  } catch {
    // Ignore storage errors
  }
}

function loadDraft(uid: string): PendingSignupDraft | null {
  try {
    const raw = localStorage.getItem(`${PENDING_DRAFT_KEY_PREFIX}${uid}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PendingSignupDraft;
    if (
      parsed &&
      typeof parsed.displayName === 'string' &&
      ['admin', 'staff', 'teacher', 'student'].includes(parsed.accountType)
    ) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

function clearDraft(uid: string) {
  try {
    localStorage.removeItem(`${PENDING_DRAFT_KEY_PREFIX}${uid}`);
  } catch {
    // Ignore
  }
}

function mapFirebaseAuthError(err: unknown): { message: string; consoleHint: string | null } {
  const code = (err as { code?: string })?.code || '';
  switch (code) {
    case 'auth/operation-not-allowed':
      return {
        message: 'Email/Password authentication is not yet enabled in Firebase Console.',
        consoleHint: FIREBASE_CONSOLE_AUTH_URL,
      };
    case 'auth/email-already-in-use':
      return {
        message: 'An account with this @cmdi.edu.ph email already exists. Switch to Log In to sign in.',
        consoleHint: null,
      };
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return {
        message: 'Invalid @cmdi.edu.ph email or password. Please verify your credentials.',
        consoleHint: null,
      };
    case 'auth/weak-password':
      return {
        message: 'Password must be at least 6 characters long.',
        consoleHint: null,
      };
    default:
      return {
        message: err instanceof Error ? err.message : 'Authentication failed. Please try again.',
        consoleHint: null,
      };
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [privateInfo, setPrivateInfo] = useState<UserPrivateInfo | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isDemoSession, setIsDemoSession] = useState(false);
  const [needsProfileSetup, setNeedsProfileSetup] = useState(false);
  const [isGrantedAdmin, setIsGrantedAdmin] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [providerNotEnabledHint, setProviderNotEnabledHint] = useState<string | null>(null);

  const isCompletingSignupRef = useRef(false);

  const clearAuthErrors = useCallback(() => {
    setAuthError(null);
    setProviderNotEnabledHint(null);
  }, []);

  const redirectToDashboard = useCallback((accountType: AccountType) => {
    window.location.hash = ACCOUNT_TYPE_META[accountType].dashboardRoute;
  }, []);

  const activateDemoSession = useCallback(
    (session: { profile: UserProfile; privateInfo: UserPrivateInfo }) => {
      try {
        sessionStorage.setItem(ACTIVE_DEMO_UID_KEY, session.profile.uid);
      } catch {
        // Ignore storage errors
      }
      setIsDemoSession(true);
      setProfile(session.profile);
      setPrivateInfo(session.privateInfo);
      setNeedsProfileSetup(false);
      setIsGrantedAdmin(session.profile.accountType === 'admin');
      setIsLoading(false);
      clearAuthErrors();
      redirectToDashboard(session.profile.accountType);
    },
    [clearAuthErrors, redirectToDashboard]
  );

  const createUserDocuments = useCallback(
    async (
      user: User,
      payload: {
        displayName: string;
        accountType: AccountType;
        department: string;
        inviteIdToClaim?: string;
      }
    ): Promise<UserProfile> => {
      const email = sanitizeBoundedText(
        (user.email || '').toLowerCase(),
        VALIDATION_LIMITS.EMAIL_MAX
      );
      if (!isValidInstitutionEmail(email)) {
        throw new Error(`Only ${REQUIRED_EMAIL_DOMAIN} email addresses are allowed.`);
      }

      const displayName = sanitizeBoundedText(
        payload.displayName || user.displayName || 'CMDI Member',
        VALIDATION_LIMITS.DISPLAY_NAME_MAX
      );
      const safeName =
        displayName.length >= VALIDATION_LIMITS.DISPLAY_NAME_MIN
          ? displayName
          : 'CMDI Member';
      const department = sanitizeBoundedText(
        payload.department || ACCOUNT_TYPE_META[payload.accountType].defaultDepartment,
        VALIDATION_LIMITS.DEPARTMENT_MAX
      );

      const batch = writeBatch(db);
      const userRef = doc(db, 'users', user.uid);
      const privateRef = doc(db, 'users', user.uid, 'private', 'info');

      const userDocPayload = {
        uid: user.uid,
        displayName: safeName,
        accountType: payload.accountType,
        department,
        status: 'active' as const,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      const privatePayload = {
        uid: user.uid,
        email,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      batch.set(userRef, userDocPayload);
      batch.set(privateRef, privatePayload);

      if (payload.inviteIdToClaim) {
        const inviteRef = doc(db, 'roleInvites', payload.inviteIdToClaim);
        batch.update(inviteRef, {
          status: 'claimed',
          updatedAt: serverTimestamp(),
        });
      }

      try {
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}`);
      }

      const createdProfile: UserProfile = {
        uid: user.uid,
        displayName: safeName,
        accountType: payload.accountType,
        department,
        status: 'active',
      };

      setProfile(createdProfile);
      setPrivateInfo({ uid: user.uid, email });
      setNeedsProfileSetup(false);
      clearDraft(user.uid);
      return createdProfile;
    },
    []
  );

  const loadUserRecords = useCallback(
    async (user: User) => {
      if (!user.email || !isValidInstitutionEmail(user.email)) {
        await firebaseSignOut(auth);
        setAuthError(`Only ${REQUIRED_EMAIL_DOMAIN} accounts are permitted.`);
        setProfile(null);
        setIsLoading(false);
        return;
      }

      const lowerEmail = user.email.toLowerCase();

      let userSnap;
      try {
        userSnap = await getDoc(doc(db, 'users', user.uid));
      } catch (err) {
        handleFirestoreError(err, OperationType.GET, `users/${user.uid}`);
      }

      if (!userSnap.exists()) {
        // 1. Bootstrapped Admin auto-provisioning
        if (lowerEmail === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()) {
          const adminProfile = await createUserDocuments(user, {
            displayName: user.displayName || ADMIN_ACCOUNT_CONFIG.displayName,
            accountType: 'admin',
            department: ADMIN_ACCOUNT_CONFIG.department,
          });
          redirectToDashboard(adminProfile.accountType);
          setIsLoading(false);
          return;
        }

        // 2. Check for an Admin-created Staff or Teacher role invite matching email
        try {
          const invitesSnap = await getDocs(
            query(
              collection(db, 'roleInvites'),
              where('email', '==', lowerEmail),
              where('status', '==', 'pending')
            )
          );
          if (!invitesSnap.empty) {
            const invite = invitesSnap.docs[0].data() as RoleInvite;
            const invitedProfile = await createUserDocuments(user, {
              displayName: invite.displayName || user.displayName || 'CMDI Faculty / Staff',
              accountType: invite.accountType,
              department: invite.department,
              inviteIdToClaim: invite.id,
            });
            redirectToDashboard(invitedProfile.accountType);
            setIsLoading(false);
            return;
          }
        } catch (err) {
          handleFirestoreError(err, OperationType.LIST, 'roleInvites');
        }

        // 4. Check for pending student signup draft
        const draft = loadDraft(user.uid);
        if (draft) {
          const created = await createUserDocuments(user, {
            displayName: draft.displayName,
            accountType: draft.accountType,
            department: ACCOUNT_TYPE_META[draft.accountType].defaultDepartment,
          });
          redirectToDashboard(created.accountType);
          setIsLoading(false);
          return;
        }

        // 5. Fallback student profile setup
        setProfile(null);
        setPrivateInfo(null);
        setNeedsProfileSetup(true);
        setIsLoading(false);
        return;
      }

      const loadedProfile = userSnap.data() as UserProfile;
      setProfile(loadedProfile);
      setNeedsProfileSetup(false);

      try {
        const privSnap = await getDoc(doc(db, 'users', user.uid, 'private', 'info'));
        if (privSnap.exists()) {
          setPrivateInfo(privSnap.data() as UserPrivateInfo);
        }
      } catch {
        // Non-fatal
      }

      try {
        const adminSnap = await getDoc(doc(db, 'admins', user.uid));
        setIsGrantedAdmin(adminSnap.exists());
      } catch {
        setIsGrantedAdmin(false);
      }

      const currentHash = window.location.hash;
      const expectedHash = ACCOUNT_TYPE_META[loadedProfile.accountType].dashboardRoute;
      if (
        !currentHash ||
        currentHash === '#/login' ||
        currentHash === '#/signup' ||
        (currentHash.startsWith('#/dashboard/') && currentHash !== expectedHash)
      ) {
        redirectToDashboard(loadedProfile.accountType);
      }

      setIsLoading(false);
    },
    [createUserDocuments, redirectToDashboard]
  );

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (!user) {
        try {
          sessionStorage.removeItem('cmdi_active_demo_uid');
          const savedDemoUid = sessionStorage.getItem(ACTIVE_DEMO_UID_KEY);
          if (savedDemoUid) {
            const restored = getDemoSessionByUid(savedDemoUid);
            if (restored) {
              setIsDemoSession(true);
              setProfile(restored.profile);
              setPrivateInfo(restored.privateInfo);
              setNeedsProfileSetup(false);
              setIsGrantedAdmin(restored.profile.accountType === 'admin');
              setIsLoading(false);
              return;
            }
          }
        } catch {
          // Ignore storage errors
        }
        setIsDemoSession(false);
        setProfile(null);
        setPrivateInfo(null);
        setNeedsProfileSetup(false);
        setIsGrantedAdmin(false);
        setIsLoading(false);
        return;
      }

      try {
        sessionStorage.removeItem(ACTIVE_DEMO_UID_KEY);
      } catch {
        // Ignore
      }
      setIsDemoSession(false);

      if (isCompletingSignupRef.current) {
        return;
      }

      await loadUserRecords(user);
    });

    return () => unsubscribe();
  }, [loadUserRecords]);

  const signInWithEmail = useCallback(
    async (email: string, password: string) => {
      clearAuthErrors();
      const cleanEmail = email.trim().toLowerCase();
      if (!isValidInstitutionEmail(cleanEmail)) {
        setAuthError(`Only ${REQUIRED_EMAIL_DOMAIN} email addresses are allowed.`);
        return;
      }
      isCompletingSignupRef.current = true;
      try {
        const result = await signInWithEmailAndPassword(auth, cleanEmail, password);
        await loadUserRecords(result.user);
      } catch (err) {
        const code = (err as { code?: string })?.code || '';
        if (
          (code === 'auth/user-not-found' || code === 'auth/invalid-credential') &&
          cleanEmail === ADMIN_ACCOUNT_CONFIG.email.toLowerCase() &&
          password === ADMIN_ACCOUNT_CONFIG.defaultPasscode
        ) {
          try {
            const createdAuth = await createUserWithEmailAndPassword(
              auth,
              cleanEmail,
              password
            );
            await updateProfile(createdAuth.user, {
              displayName: ADMIN_ACCOUNT_CONFIG.displayName,
            });
            await loadUserRecords(createdAuth.user);
            return;
          } catch (createErr) {
            const createCode = (createErr as { code?: string })?.code || '';
            if (createCode === 'auth/operation-not-allowed') {
              activateDemoSession(getAdminSession());
              return;
            }
          }
        }
        if (code === 'auth/operation-not-allowed') {
          const localAttempt = authenticateDemoCredentials(cleanEmail, password);
          if (localAttempt.matchedAccount) {
            if (localAttempt.validPassword && localAttempt.session) {
              activateDemoSession(localAttempt.session);
              return;
            }
            setAuthError(
              `Invalid password for ${cleanEmail}. Please verify your password and try again.`
            );
            return;
          }
        }
        const mapped = mapFirebaseAuthError(err);
        setAuthError(mapped.message);
        setProviderNotEnabledHint(mapped.consoleHint);
      } finally {
        isCompletingSignupRef.current = false;
        setIsLoading(false);
      }
    },
    [activateDemoSession, clearAuthErrors, loadUserRecords]
  );

  const signInWithGoogle = useCallback(async () => {
    clearAuthErrors();
    isCompletingSignupRef.current = true;
    try {
      const result = await signInWithPopup(auth, googleProvider);
      await loadUserRecords(result.user);
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setAuthError('Google sign-in was cancelled before completion.');
        return;
      }
      if (code === 'auth/popup-blocked') {
        setAuthError('Browser popup was blocked. Allow popups for this site and try Google Sign-In again.');
        return;
      }
      if (code === 'auth/unauthorized-domain') {
        setAuthError('This domain is not yet authorized in Firebase Authentication settings.');
        setProviderNotEnabledHint(FIREBASE_CONSOLE_AUTH_URL);
        return;
      }
      const mapped = mapFirebaseAuthError(err);
      setAuthError(mapped.message);
      setProviderNotEnabledHint(mapped.consoleHint);
    } finally {
      isCompletingSignupRef.current = false;
      setIsLoading(false);
    }
  }, [clearAuthErrors, loadUserRecords]);

  const signUpAsStudent = useCallback(
    async (payload: EmailSignupPayload) => {
      clearAuthErrors();
      const cleanEmail = payload.email.trim().toLowerCase();
      if (!isValidInstitutionEmail(cleanEmail)) {
        setAuthError(`All accounts must use a valid ${REQUIRED_EMAIL_DOMAIN} email address.`);
        return;
      }
      if (cleanEmail === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()) {
        setAuthError('This email is reserved for the Administrator account.');
        return;
      }

      isCompletingSignupRef.current = true;
      try {
        const result = await createUserWithEmailAndPassword(
          auth,
          cleanEmail,
          payload.password
        );
        const cleanName = sanitizeBoundedText(
          payload.displayName,
          VALIDATION_LIMITS.DISPLAY_NAME_MAX
        );
        await updateProfile(result.user, { displayName: cleanName });

        saveDraft(result.user.uid, { displayName: cleanName, accountType: 'student' });

        const created = await createUserDocuments(result.user, {
          displayName: cleanName,
          accountType: 'student',
          department: ACCOUNT_TYPE_META.student.defaultDepartment,
        });
        redirectToDashboard(created.accountType);
      } catch (err) {
        const code = (err as { code?: string })?.code || '';
        if (code === 'auth/operation-not-allowed') {
          const fallback = demoStoreActions.signUpStudent({
            displayName: payload.displayName,
            email: cleanEmail,
            password: payload.password,
          });
          if (fallback.ok && fallback.session) {
            activateDemoSession(fallback.session);
            return;
          }
          setAuthError(
            fallback.error || 'Unable to register this student account. Please try again.'
          );
          return;
        }
        const mapped = mapFirebaseAuthError(err);
        setAuthError(mapped.message);
        setProviderNotEnabledHint(mapped.consoleHint);
      } finally {
        isCompletingSignupRef.current = false;
        setIsLoading(false);
      }
    },
    [activateDemoSession, clearAuthErrors, createUserDocuments, redirectToDashboard]
  );

  const loginAdminAccount = useCallback(async () => {
    clearAuthErrors();
    isCompletingSignupRef.current = true;
    try {
      let user: User;
      try {
        const signInRes = await signInWithEmailAndPassword(
          auth,
          ADMIN_ACCOUNT_CONFIG.email,
          ADMIN_ACCOUNT_CONFIG.defaultPasscode
        );
        user = signInRes.user;
      } catch (signInErr) {
        const code = (signInErr as { code?: string })?.code || '';
        if (code === 'auth/operation-not-allowed') {
          activateDemoSession(getAdminSession());
          return;
        }
        if (
          code === 'auth/user-not-found' ||
          code === 'auth/invalid-credential'
        ) {
          try {
            const createRes = await createUserWithEmailAndPassword(
              auth,
              ADMIN_ACCOUNT_CONFIG.email,
              ADMIN_ACCOUNT_CONFIG.defaultPasscode
            );
            await updateProfile(createRes.user, {
              displayName: ADMIN_ACCOUNT_CONFIG.displayName,
            });
            user = createRes.user;
          } catch (createErr) {
            const createCode = (createErr as { code?: string })?.code || '';
            if (createCode === 'auth/operation-not-allowed') {
              activateDemoSession(getAdminSession());
              return;
            }
            throw createErr;
          }
        } else {
          throw signInErr;
        }
      }

      const existingSnap = await getDoc(doc(db, 'users', user.uid));
      if (existingSnap.exists()) {
        await loadUserRecords(user);
      } else {
        const created = await createUserDocuments(user, {
          displayName: ADMIN_ACCOUNT_CONFIG.displayName,
          accountType: 'admin',
          department: ADMIN_ACCOUNT_CONFIG.department,
        });
        redirectToDashboard(created.accountType);
      }
    } catch (err) {
      const mapped = mapFirebaseAuthError(err);
      setAuthError(mapped.message);
      setProviderNotEnabledHint(mapped.consoleHint);
    } finally {
      isCompletingSignupRef.current = false;
      setIsLoading(false);
    }
  }, [
    activateDemoSession,
    clearAuthErrors,
    createUserDocuments,
    loadUserRecords,
    redirectToDashboard,
  ]);

  const completeStudentProfileSetup = useCallback(
    async (displayName: string) => {
      clearAuthErrors();
      if (!auth.currentUser) {
        setAuthError('Please sign in first.');
        return;
      }
      try {
        const created = await createUserDocuments(auth.currentUser, {
          displayName,
          accountType: 'student',
          department: ACCOUNT_TYPE_META.student.defaultDepartment,
        });
        redirectToDashboard(created.accountType);
      } catch (err) {
        setAuthError(err instanceof Error ? err.message : 'Unable to save student profile.');
      }
    },
    [clearAuthErrors, createUserDocuments, redirectToDashboard]
  );

  const signOut = useCallback(async () => {
    clearAuthErrors();
    try {
      sessionStorage.removeItem(ACTIVE_DEMO_UID_KEY);
    } catch {
      // Ignore
    }
    setIsDemoSession(false);
    if (auth.currentUser) {
      await firebaseSignOut(auth);
    }
    setProfile(null);
    setPrivateInfo(null);
    setNeedsProfileSetup(false);
    setIsGrantedAdmin(false);
    window.location.hash = '#/login';
  }, [clearAuthErrors]);

  const refreshProfile = useCallback(async () => {
    if (auth.currentUser) {
      await loadUserRecords(auth.currentUser);
    } else if (isDemoSession && profile) {
      const latest = getDemoSessionByUid(profile.uid);
      if (latest) {
        setProfile(latest.profile);
        setPrivateInfo(latest.privateInfo);
      }
    }
  }, [isDemoSession, loadUserRecords, profile]);

  const updateMyProfile = useCallback(
    async (payload: {
      displayName: string;
      department?: string;
      personalGmail?: string;
      contactNumber?: string;
      teacherInfo?: string;
      studentInfo?: string;
      photoDataUrl?: string;
    }) => {
      if (!profile) {
        throw new Error('No active profile to update.');
      }
      const cleanName = sanitizeBoundedText(
        payload.displayName,
        VALIDATION_LIMITS.DISPLAY_NAME_MAX
      );
      if (cleanName.length < VALIDATION_LIMITS.DISPLAY_NAME_MIN) {
        throw new Error(
          `Full name must be at least ${VALIDATION_LIMITS.DISPLAY_NAME_MIN} characters.`
        );
      }

      const nextPhoto =
        payload.photoDataUrl !== undefined
          ? payload.photoDataUrl
          : profile.photoDataUrl;
      if (
        nextPhoto !== undefined &&
        nextPhoto !== '' &&
        (nextPhoto.length > VALIDATION_LIMITS.PHOTO_DATA_URL_MAX ||
          !/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(nextPhoto))
      ) {
        throw new Error('Invalid profile picture format or size.');
      }

      if (profile.accountType === 'teacher') {
        const cleanGmail = sanitizeBoundedText(
          (payload.personalGmail || '').toLowerCase(),
          VALIDATION_LIMITS.PERSONAL_GMAIL_MAX
        );
        if (cleanGmail && !/^[^@\s]+@gmail\.com$/i.test(cleanGmail)) {
          throw new Error(
            'Please enter a valid @gmail.com email address (e.g. name@gmail.com).'
          );
        }

        const cleanContact = sanitizeBoundedText(
          payload.contactNumber || '',
          VALIDATION_LIMITS.CONTACT_NUMBER_MAX
        );
        if (
          cleanContact &&
          !/^[0-9+\-\s()]{7,24}$/.test(cleanContact)
        ) {
          throw new Error(
            'Contact number must be 7–24 characters using digits, +, -, or spaces.'
          );
        }

        const cleanTeacherInfo = sanitizeBoundedText(
          payload.teacherInfo || '',
          VALIDATION_LIMITS.TEACHER_INFO_MAX
        );

        if (isDemoSession) {
          demoStoreActions.updateOwnProfile(profile.uid, {
            displayName: cleanName,
            teacherInfo: cleanTeacherInfo,
            ...(nextPhoto !== undefined ? { photoDataUrl: nextPhoto } : {}),
            personalGmail: cleanGmail,
            contactNumber: cleanContact,
          });
          setProfile((prev) =>
            prev
              ? {
                  ...prev,
                  displayName: cleanName,
                  teacherInfo: cleanTeacherInfo,
                  ...(nextPhoto !== undefined ? { photoDataUrl: nextPhoto } : {}),
                }
              : prev
          );
          setPrivateInfo((prev) =>
            prev
              ? {
                  ...prev,
                  personalGmail: cleanGmail,
                  contactNumber: cleanContact,
                }
              : {
                  uid: profile.uid,
                  email: `${profile.uid}@cmdi.edu.ph`,
                  personalGmail: cleanGmail,
                  contactNumber: cleanContact,
                }
          );
          return;
        }

        try {
          const batch = writeBatch(db);
          batch.update(doc(db, 'users', profile.uid), {
            displayName: cleanName,
            teacherInfo: cleanTeacherInfo,
            ...(nextPhoto !== undefined ? { photoDataUrl: nextPhoto } : {}),
            updatedAt: serverTimestamp(),
          });

          const privateRef = doc(db, 'users', profile.uid, 'private', 'info');
          const privSnap = await getDoc(privateRef);
          const resolvedEmail = sanitizeBoundedText(
            (privateInfo?.email || firebaseUser?.email || '').toLowerCase(),
            VALIDATION_LIMITS.EMAIL_MAX
          );
          if (privSnap.exists()) {
            batch.update(privateRef, {
              personalGmail: cleanGmail,
              contactNumber: cleanContact,
              updatedAt: serverTimestamp(),
            });
          } else {
            batch.set(privateRef, {
              uid: profile.uid,
              email: resolvedEmail,
              personalGmail: cleanGmail,
              contactNumber: cleanContact,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }

          // Sync teacher profile card onto courses taught by this teacher
          try {
            const ownedCoursesSnap = await getDocs(
              query(
                collection(db, 'courses'),
                where('status', 'in', ['active', 'archived']),
                where('teacherId', '==', profile.uid)
              )
            );
            for (const cDoc of ownedCoursesSnap.docs) {
              batch.update(cDoc.ref, {
                teacherName: cleanName,
                teacherInfo: cleanTeacherInfo,
                teacherGmail: cleanGmail,
                teacherContact: cleanContact,
                ...(nextPhoto !== undefined ? { teacherPhoto: nextPhoto } : {}),
                updatedAt: serverTimestamp(),
              });
            }
          } catch {
            // Non-fatal if course sync fails
          }

          await batch.commit();
          if (auth.currentUser) {
            await updateProfile(auth.currentUser, { displayName: cleanName });
          }
          setProfile((prev) =>
            prev
              ? {
                  ...prev,
                  displayName: cleanName,
                  teacherInfo: cleanTeacherInfo,
                  ...(nextPhoto !== undefined ? { photoDataUrl: nextPhoto } : {}),
                }
              : prev
          );
          setPrivateInfo((prev) =>
            prev
              ? {
                  ...prev,
                  personalGmail: cleanGmail,
                  contactNumber: cleanContact,
                }
              : {
                  uid: profile.uid,
                  email: resolvedEmail,
                  personalGmail: cleanGmail,
                  contactNumber: cleanContact,
                }
          );
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `users/${profile.uid}`);
        }
        return;
      }

      const cleanDept = sanitizeBoundedText(
        payload.department || '',
        VALIDATION_LIMITS.DEPARTMENT_MAX
      );
      if (cleanDept.length < VALIDATION_LIMITS.DEPARTMENT_MIN) {
        throw new Error('Please enter or select your college course / department.');
      }

      if (profile.accountType === 'student') {
        const cleanGmail = sanitizeBoundedText(
          (payload.personalGmail || '').toLowerCase(),
          VALIDATION_LIMITS.PERSONAL_GMAIL_MAX
        );
        if (cleanGmail && !/^[^@\s]+@gmail\.com$/i.test(cleanGmail)) {
          throw new Error(
            'Please enter a valid @gmail.com email address (e.g. name@gmail.com).'
          );
        }

        const cleanContact = sanitizeBoundedText(
          payload.contactNumber || '',
          VALIDATION_LIMITS.CONTACT_NUMBER_MAX
        );
        if (
          cleanContact &&
          !/^[0-9+\-\s()]{7,24}$/.test(cleanContact)
        ) {
          throw new Error(
            'Contact number must be 7–24 characters using digits, +, -, or spaces.'
          );
        }

        const cleanStudentInfo = sanitizeBoundedText(
          payload.studentInfo || '',
          VALIDATION_LIMITS.STUDENT_INFO_MAX
        );

        if (isDemoSession) {
          demoStoreActions.updateOwnProfile(profile.uid, {
            displayName: cleanName,
            department: cleanDept,
            studentInfo: cleanStudentInfo,
            ...(nextPhoto !== undefined ? { photoDataUrl: nextPhoto } : {}),
            personalGmail: cleanGmail,
            contactNumber: cleanContact,
          });
          setProfile((prev) =>
            prev
              ? {
                  ...prev,
                  displayName: cleanName,
                  department: cleanDept,
                  studentInfo: cleanStudentInfo,
                  ...(nextPhoto !== undefined ? { photoDataUrl: nextPhoto } : {}),
                }
              : prev
          );
          setPrivateInfo((prev) =>
            prev
              ? {
                  ...prev,
                  personalGmail: cleanGmail,
                  contactNumber: cleanContact,
                }
              : {
                  uid: profile.uid,
                  email: `${profile.uid}@cmdi.edu.ph`,
                  personalGmail: cleanGmail,
                  contactNumber: cleanContact,
                }
          );
          return;
        }

        try {
          const batch = writeBatch(db);
          batch.update(doc(db, 'users', profile.uid), {
            displayName: cleanName,
            department: cleanDept,
            studentInfo: cleanStudentInfo,
            ...(nextPhoto !== undefined ? { photoDataUrl: nextPhoto } : {}),
            updatedAt: serverTimestamp(),
          });

          const privateRef = doc(db, 'users', profile.uid, 'private', 'info');
          const privSnap = await getDoc(privateRef);
          const resolvedEmail = sanitizeBoundedText(
            (privateInfo?.email || firebaseUser?.email || '').toLowerCase(),
            VALIDATION_LIMITS.EMAIL_MAX
          );
          if (privSnap.exists()) {
            batch.update(privateRef, {
              personalGmail: cleanGmail,
              contactNumber: cleanContact,
              updatedAt: serverTimestamp(),
            });
          } else {
            batch.set(privateRef, {
              uid: profile.uid,
              email: resolvedEmail,
              personalGmail: cleanGmail,
              contactNumber: cleanContact,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }

          // Sync student profile card onto enrollments for teachers/staff
          try {
            const ownEnrollmentsSnap = await getDocs(
              query(
                collection(db, 'enrollments'),
                where('studentId', '==', profile.uid)
              )
            );
            for (const eDoc of ownEnrollmentsSnap.docs) {
              batch.update(eDoc.ref, {
                studentName: cleanName,
                studentDepartment: cleanDept,
                studentInfo: cleanStudentInfo,
                studentGmail: cleanGmail,
                studentContact: cleanContact,
                ...(nextPhoto !== undefined ? { studentPhoto: nextPhoto } : {}),
                updatedAt: serverTimestamp(),
              });
            }
          } catch {
            // Non-fatal if enrollment sync fails
          }

          await batch.commit();
          if (auth.currentUser) {
            await updateProfile(auth.currentUser, { displayName: cleanName });
          }
          setProfile((prev) =>
            prev
              ? {
                  ...prev,
                  displayName: cleanName,
                  department: cleanDept,
                  studentInfo: cleanStudentInfo,
                  ...(nextPhoto !== undefined ? { photoDataUrl: nextPhoto } : {}),
                }
              : prev
          );
          setPrivateInfo((prev) =>
            prev
              ? {
                  ...prev,
                  personalGmail: cleanGmail,
                  contactNumber: cleanContact,
                }
              : {
                  uid: profile.uid,
                  email: resolvedEmail,
                  personalGmail: cleanGmail,
                  contactNumber: cleanContact,
                }
          );
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `users/${profile.uid}`);
        }
        return;
      }

      if (isDemoSession) {
        demoStoreActions.updateOwnProfile(profile.uid, {
          displayName: cleanName,
          department: cleanDept,
          ...(nextPhoto !== undefined ? { photoDataUrl: nextPhoto } : {}),
        });
        setProfile((prev) =>
          prev
            ? {
                ...prev,
                displayName: cleanName,
                department: cleanDept,
                ...(nextPhoto !== undefined ? { photoDataUrl: nextPhoto } : {}),
              }
            : prev
        );
        return;
      }

      try {
        await updateDoc(doc(db, 'users', profile.uid), {
          displayName: cleanName,
          department: cleanDept,
          ...(nextPhoto !== undefined ? { photoDataUrl: nextPhoto } : {}),
          updatedAt: serverTimestamp(),
        });
        if (auth.currentUser) {
          await updateProfile(auth.currentUser, { displayName: cleanName });
        }
        setProfile((prev) =>
          prev
            ? {
                ...prev,
                displayName: cleanName,
                department: cleanDept,
                ...(nextPhoto !== undefined ? { photoDataUrl: nextPhoto } : {}),
              }
            : prev
        );
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `users/${profile.uid}`);
      }
    },
    [firebaseUser?.email, isDemoSession, privateInfo?.email, profile]
  );

  const isBootstrappedAdmin =
    Boolean(privateInfo?.email || firebaseUser?.email) &&
    (privateInfo?.email || firebaseUser?.email || '').toLowerCase() ===
      BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase();

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        profile,
        privateInfo,
        isLoading,
        isDemoSession,
        needsProfileSetup,
        isGrantedAdmin,
        isBootstrappedAdmin,
        authError,
        providerNotEnabledHint,
        clearAuthErrors,
        signInWithEmail,
        signInWithGoogle,
        signUpAsStudent,
        loginAdminAccount,
        completeStudentProfileSetup,
        updateMyProfile,
        signOut,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
