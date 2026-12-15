import { initializeApp, getApp, getApps, type FirebaseApp } from "firebase/app";
import {
  createUserWithEmailAndPassword,
  getAuth,
  getRedirectResult,
  GoogleAuthProvider,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  updateProfile,
  type Auth,
  type User,
} from "firebase/auth";

export interface FirebaseWebConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket?: string;
  messagingSenderId?: string;
  appId: string;
}

export const ENV_FIREBASE_CONFIG: FirebaseWebConfig | null = (() => {
  const apiKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY?.trim() ?? "";
  const authDomain = process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN?.trim() ?? "";
  const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.trim() ?? "";
  const storageBucket =
    process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET?.trim() ?? "";
  const messagingSenderId =
    process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID?.trim() ?? "";
  const appId = process.env.NEXT_PUBLIC_FIREBASE_APP_ID?.trim() ?? "";

  if (!apiKey || !authDomain || !projectId || !appId) {
    return null;
  }
  return {
    apiKey,
    authDomain,
    projectId,
    storageBucket,
    messagingSenderId,
    appId,
  };
})();

let cachedApp: FirebaseApp | null = null;
let cachedAuth: Auth | null = null;
const FORCE_FB_SIGNOUT_KEY = "socrates_force_fb_signout_v1";

export function markPendingFirebaseSignOut(pending: boolean): void {
  if (typeof window === "undefined") return;
  try {
    if (pending) {
      window.sessionStorage.setItem(FORCE_FB_SIGNOUT_KEY, "1");
    } else {
      window.sessionStorage.removeItem(FORCE_FB_SIGNOUT_KEY);
    }
  } catch {
    // Ignore storage unavailability
  }
}

export function hasPendingFirebaseSignOut(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.sessionStorage.getItem(FORCE_FB_SIGNOUT_KEY) === "1";
  } catch {
    return false;
  }
}

export function resolveFirebaseConfig(
  runtimeConfig?: FirebaseWebConfig | null,
): FirebaseWebConfig | null {
  if (
    runtimeConfig &&
    runtimeConfig.apiKey &&
    runtimeConfig.authDomain &&
    runtimeConfig.projectId &&
    runtimeConfig.appId
  ) {
    return runtimeConfig;
  }
  return ENV_FIREBASE_CONFIG;
}

export function getFirebaseAuthInstance(
  runtimeConfig?: FirebaseWebConfig | null,
): Auth | null {
  if (typeof window === "undefined") return null;
  if (cachedAuth) return cachedAuth;

  const cfg = resolveFirebaseConfig(runtimeConfig);
  if (!cfg) return null;

  try {
    cachedApp = getApps().length > 0 ? getApp() : initializeApp(cfg);
    cachedAuth = getAuth(cachedApp);
    return cachedAuth;
  } catch {
    return null;
  }
}

export function subscribeFirebaseAuthState(
  auth: Auth,
  onUser: (user: User | null) => void,
): () => void {
  void getRedirectResult(auth).catch(() => {
    // Redirect errors surfaced through sign-in flow
  });
  return onAuthStateChanged(auth, onUser);
}

export async function signInWithFirebaseGooglePopup(auth: Auth): Promise<User> {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });
  try {
    const cred = await signInWithPopup(auth, provider);
    return cred.user;
  } catch (err: unknown) {
    const code =
      typeof err === "object" && err && "code" in err
        ? String((err as { code?: unknown }).code)
        : "";
    if (code === "auth/popup-blocked") {
      await signInWithRedirect(auth, provider);
      throw new Error("Redirecting to Google Sign-In...");
    }
    throw err;
  }
}

export async function signInWithFirebaseEmailPassword(
  auth: Auth,
  email: string,
  password: string,
): Promise<User> {
  const cred = await signInWithEmailAndPassword(auth, email, password);
  return cred.user;
}

export async function registerWithFirebaseEmailPassword(
  auth: Auth,
  fullName: string,
  email: string,
  password: string,
): Promise<User> {
  const cred = await createUserWithEmailAndPassword(auth, email, password);
  if (fullName.trim()) {
    await updateProfile(cred.user, { displayName: fullName.trim() });
  }
  return cred.user;
}

export async function sendFirebasePasswordReset(
  auth: Auth,
  email: string,
): Promise<void> {
  await sendPasswordResetEmail(auth, email);
}

export async function signOutFirebaseIfActive(): Promise<void> {
  if (typeof window === "undefined") return;
  markPendingFirebaseSignOut(true);
  try {
    if (cachedAuth) {
      await signOut(cachedAuth);
      markPendingFirebaseSignOut(false);
    } else if (getApps().length > 0) {
      await signOut(getAuth(getApp()));
      markPendingFirebaseSignOut(false);
    }
  } catch {
    // Keep pending flag if signOut failed before init
  }
}
