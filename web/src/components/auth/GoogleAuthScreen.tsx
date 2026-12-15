"use client";

import React, { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Eye, EyeOff, Loader2 } from "lucide-react";
import {
  ENV_FIREBASE_CONFIG,
  getFirebaseAuthInstance,
  markPendingFirebaseSignOut,
  registerWithFirebaseEmailPassword,
  sendFirebasePasswordReset,
  signInWithFirebaseEmailPassword,
  signInWithFirebaseGooglePopup,
  type FirebaseWebConfig,
} from "@/lib/auth/firebaseClient";
import {
  checkAuthIdentifier,
  fetchAuthConfig,
  GOOGLE_CLIENT_ID,
  loginWithCredentials,
  registerWithCredentials,
  syncFirebaseTokenWithBackend,
  syncGradePreference,
  verifyGoogleCredential,
  type GradeLevel,
} from "@/lib/auth/googleAuth";
import { useStudioStore } from "@/store/useStudioStore";

declare global {
  interface Window {
    google?: {
      accounts: {
        id?: {
          initialize: (cfg: {
            client_id: string;
            callback: (resp: { credential: string }) => void;
          }) => void;
        };
        oauth2?: {
          initTokenClient: (cfg: {
            client_id: string;
            scope: string;
            prompt?: string;
            callback: (resp: {
              access_token?: string;
              error?: string;
            }) => void;
          }) => {
            requestAccessToken: (overrideConfig?: { prompt?: string }) => void;
          };
        };
      };
    };
  }
}

function SocratesMark({ className = "h-7 w-7" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 36 28"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <path
        d="M3 4.5C9.5 3.5 18.8 3.2 25.5 6.8C29.4 8.9 28.5 13.6 22.8 14.3C28.8 15.1 30.2 20.3 25.2 23.2C20.2 26.1 13.8 25.5 10.6 22.8L14.5 19.2C16.8 20.6 20.6 20.6 21.8 18.8C22.9 17.1 20.2 15.8 14.2 15.8H11.5L13.2 11.4H16.2C20.2 11.4 22.1 10.2 21.4 8.9C20.6 7.5 15.4 7.7 7.2 8.9L3 4.5Z"
        fill="currentColor"
      />
    </svg>
  );
}

function GoogleLogo() {
  return (
    <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#EA4335"
        d="M12 5c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 1.19 14.97 0 12 0 7.31 0 3.25 2.69 1.27 6.61l3.66 2.84C5.8 6.84 8.65 5 12 5z"
      />
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.55-.19-2.27H12v4.51h6.47c-.29 1.52-1.14 2.8-2.43 3.66l3.73 2.89c2.18-2.01 3.72-4.97 3.72-8.79z"
      />
      <path
        fill="#FBBC05"
        d="M4.93 14.55A7.18 7.18 0 0 1 4.55 12c0-.88.15-1.74.38-2.55L1.27 6.61A11.97 11.97 0 0 0 0 12c0 1.94.46 3.77 1.27 5.39l3.66-2.84z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.73-2.89c-1.07.72-2.44 1.15-4.2 1.15-3.35 0-6.2-1.84-7.07-4.45l-3.66 2.84C3.25 21.31 7.31 24 12 24z"
      />
    </svg>
  );
}

function formatFirebaseError(err: unknown): string {
  const code =
    typeof err === "object" && err && "code" in err
      ? String((err as { code?: unknown }).code)
      : "";
  switch (code) {
    case "auth/invalid-credential":
    case "auth/wrong-password":
    case "auth/user-not-found":
      return "Incorrect email or password. Try again or reset your password.";
    case "auth/email-already-in-use":
      return "An account with this email already exists. Switch to Sign in.";
    case "auth/weak-password":
      return "Choose a stronger password (at least 6 characters).";
    case "auth/invalid-email":
      return "Enter a valid email address for Firebase sign-in.";
    case "auth/popup-closed-by-user":
      return "Google sign-in popup was closed before finishing.";
    case "auth/unauthorized-domain": {
      const host =
        typeof window !== "undefined" && window.location.hostname
          ? window.location.hostname
          : "this domain";
      return `Add "${host}" (and "localhost") to Authorized Domains in Firebase Console -> Authentication -> Settings.`;
    }
    default:
      return err instanceof Error ? err.message : "Authentication failed.";
  }
}

type AuthStep = "identifier" | "login_password" | "register";

export function GoogleAuthScreen() {
  const signInWithSession = useStudioStore((s) => s.signInWithSession);
  const identifierInputRef = useRef<HTMLInputElement>(null);

  const [firebaseConfig, setFirebaseConfig] =
    useState<FirebaseWebConfig | null>(ENV_FIREBASE_CONFIG);
  const [googleClientId, setGoogleClientId] = useState(GOOGLE_CLIENT_ID);
  const [gsiReady, setGsiReady] = useState(false);

  const [step, setStep] = useState<AuthStep>("identifier");
  const [matchedName, setMatchedName] = useState<string | null>(null);
  const [identifier, setIdentifier] = useState("");
  const [fullName, setFullName] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [selectedGrade, setSelectedGrade] = useState<GradeLevel | null>(null);
  const [busy, setBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [infoNotice, setInfoNotice] = useState<string | null>(null);

  const firebaseActive = Boolean(firebaseConfig);

  useEffect(() => {
    let active = true;
    void fetchAuthConfig().then((cfg) => {
      if (!active) return;
      if (cfg.firebase_config) {
        setFirebaseConfig(cfg.firebase_config);
      }
      if (cfg.google_client_id) {
        setGoogleClientId(cfg.google_client_id);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!googleClientId || firebaseActive) return;

    const markReady = () => {
      if (window.google?.accounts?.oauth2) {
        setGsiReady(true);
      }
    };

    if (window.google?.accounts?.oauth2) {
      markReady();
      return;
    }

    const script = document.createElement("script");
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    script.defer = true;
    script.onload = markReady;
    document.head.appendChild(script);
  }, [firebaseActive, googleClientId]);

  const completeFirebaseUserLogin = async (
    idToken: string,
    gradeChoice: GradeLevel | null = null,
    fallbackUser?: { uid: string; email: string; name: string; avatar: string | null; provider: "google" | "firebase" },
  ) => {
    try {
      const session = await syncFirebaseTokenWithBackend(idToken);
      if (gradeChoice && session.access_token) {
        await syncGradePreference(session.access_token, gradeChoice);
        session.selected_grade = gradeChoice;
      }
      signInWithSession(session);
    } catch {
      if (fallbackUser) {
        signInWithSession({
          access_token: "",
          user: {
            id: fallbackUser.uid,
            name: fallbackUser.name,
            email: fallbackUser.email,
            avatar_url: fallbackUser.avatar,
            provider: fallbackUser.provider,
          },
          selected_grade: gradeChoice,
          progress: {},
        });
      }
    }
  };

  const handleGoogleContinue = async () => {
    setAuthError(null);
    setInfoNotice(null);
    markPendingFirebaseSignOut(false);

    if (firebaseConfig) {
      const fbAuth = getFirebaseAuthInstance(firebaseConfig);
      if (!fbAuth) {
        setAuthError("Unable to initialize Firebase Auth.");
        return;
      }
      setBusy(true);
      try {
        const fbUser = await signInWithFirebaseGooglePopup(fbAuth);
        const token = await fbUser.getIdToken();
        await completeFirebaseUserLogin(token, null, {
          uid: fbUser.uid,
          email: fbUser.email ?? `${fbUser.uid}@gmail.com`,
          name: fbUser.displayName ?? "Student",
          avatar: fbUser.photoURL,
          provider: "google",
        });
      } catch (err) {
        setAuthError(formatFirebaseError(err));
      } finally {
        setBusy(false);
      }
      return;
    }

    if (!googleClientId) {
      setInfoNotice(
        "To open a live Google popup, add your Firebase Web App keys (NEXT_PUBLIC_FIREBASE_API_KEY, AUTH_DOMAIN, PROJECT_ID, APP_ID) in web/.env.local — or sign in/create a real-time account below.",
      );
      identifierInputRef.current?.focus();
      return;
    }

    const oauth2 = window.google?.accounts?.oauth2;
    if (!oauth2 || !gsiReady) {
      setAuthError("Google sign-in SDK is still loading. Try again in a moment.");
      return;
    }

    setBusy(true);
    try {
      const client = oauth2.initTokenClient({
        client_id: googleClientId,
        scope: "openid email profile",
        prompt: "select_account",
        callback: async (resp) => {
          if (resp.error || !resp.access_token) {
            setBusy(false);
            setAuthError("Google sign-in was cancelled or denied.");
            return;
          }
          try {
            const session = await verifyGoogleCredential({
              access_token: resp.access_token,
            });
            signInWithSession(session);
          } catch (err) {
            setAuthError(
              err instanceof Error
                ? err.message
                : "Could not verify Google account with backend.",
            );
          } finally {
            setBusy(false);
          }
        },
      });
      client.requestAccessToken({ prompt: "select_account" });
    } catch {
      setBusy(false);
      setAuthError("Unable to open Google account chooser.");
    }
  };

  const handleInstantDemo = () => {
    setAuthError(null);
    setInfoNotice(null);
    markPendingFirebaseSignOut(false);
    signInWithSession({
      access_token: "judge_demo_session",
      user: {
        id: "judge_demo_user",
        name: "Judge Preview",
        email: "judge@socrates.studio",
        avatar_url: null,
        provider: "credentials",
      },
      selected_grade: null,
      progress: {},
    });
  };

  const handlePasswordReset = async () => {
    if (!firebaseConfig) return;
    const cleaned = identifier.trim();
    if (!cleaned || !cleaned.includes("@")) {
      setAuthError("Enter your account email first to receive a reset link.");
      return;
    }
    const fbAuth = getFirebaseAuthInstance(firebaseConfig);
    if (!fbAuth) return;
    setBusy(true);
    setAuthError(null);
    try {
      await sendFirebasePasswordReset(fbAuth, cleaned);
      setInfoNotice(`Password reset email sent to ${cleaned}.`);
    } catch (err) {
      setAuthError(formatFirebaseError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = identifier.trim();
    if (!cleaned) {
      setAuthError("Please enter your email or username.");
      return;
    }

    setAuthError(null);
    setInfoNotice(null);
    markPendingFirebaseSignOut(false);
    setBusy(true);

    try {
      // Branch A: Firebase Real-Time Authentication
      if (firebaseConfig) {
        const fbAuth = getFirebaseAuthInstance(firebaseConfig);
        if (!fbAuth) {
          throw new Error("Unable to initialize Firebase Auth.");
        }
        if (step === "identifier") {
          setStep("login_password");
          return;
        }
        if (!cleaned.includes("@")) {
          setAuthError("Enter your full email address to sign in with Firebase.");
          return;
        }
        if (step === "login_password") {
          if (!password) {
            setAuthError("Enter your password to continue.");
            return;
          }
          const fbUser = await signInWithFirebaseEmailPassword(
            fbAuth,
            cleaned,
            password,
          );
          const token = await fbUser.getIdToken();
          await completeFirebaseUserLogin(token, null, {
            uid: fbUser.uid,
            email: fbUser.email ?? cleaned,
            name: fbUser.displayName ?? cleaned.split("@")[0],
            avatar: fbUser.photoURL,
            provider: "firebase",
          });
          return;
        }
        if (password.length < 6) {
          setAuthError("Choose a password of at least 6 characters.");
          return;
        }
        const fbUser = await registerWithFirebaseEmailPassword(
          fbAuth,
          fullName.trim(),
          cleaned,
          password,
        );
        const token = await fbUser.getIdToken(true);
        await completeFirebaseUserLogin(token, selectedGrade, {
          uid: fbUser.uid,
          email: fbUser.email ?? cleaned,
          name: fullName.trim() || cleaned.split("@")[0],
          avatar: fbUser.photoURL,
          provider: "firebase",
        });
        return;
      }

      // Branch B: FastAPI Real-Time SQLite + SSE Session Authentication
      if (step === "identifier") {
        const lookup = await checkAuthIdentifier(cleaned);
        if (lookup.exists) {
          if (lookup.provider === "google") {
            setInfoNotice(
              "This email uses Google Sign-In. Click Continue with Google above.",
            );
          } else {
            setMatchedName(lookup.display_name);
            setStep("login_password");
          }
        } else {
          setStep("register");
        }
        return;
      }

      if (step === "login_password") {
        if (!password) {
          setAuthError("Enter your password to continue.");
          return;
        }
        const session = await loginWithCredentials({
          identifier: cleaned,
          password,
        });
        signInWithSession(session);
        return;
      }

      if (password.length < 6) {
        setAuthError("Choose a password of at least 6 characters.");
        return;
      }

      const session = await registerWithCredentials({
        full_name: fullName.trim(),
        identifier: cleaned,
        password,
        grade: selectedGrade,
      });
      signInWithSession(session);
    } catch (err) {
      setAuthError(
        firebaseConfig
          ? formatFirebaseError(err)
          : err instanceof Error
            ? err.message
            : "Authentication error. Try again.",
      );
    } finally {
      setBusy(false);
    }
  };

  const heading =
    step === "register"
      ? "Create your account"
      : step === "login_password"
        ? matchedName
          ? `Welcome back, ${matchedName.split(" ")[0]}`
          : "Enter your password"
        : "Welcome back";

  return (
    <div className="grid min-h-screen grid-cols-1 bg-white text-[#090B17] md:grid-cols-[1.35fr_1fr]">
      {/* Left White Editorial Form Column */}
      <section className="flex flex-col justify-between bg-white px-8 py-7 sm:px-12">
        {/* Top-left Brand Wordmark */}
        <header className="flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <SocratesMark className="h-5 w-6 text-[#090B17]" />
            <span className="text-[17px] font-bold italic tracking-tight text-[#090B17]">
              Socrates
            </span>
          </div>
        </header>

        {/* Centered Minimal Auth Stack */}
        <main className="animate-screen-enter mx-auto flex w-full max-w-[330px] flex-col items-center py-8">
          <SocratesMark className="mb-4 h-9 w-10 text-[#090B17]" />

          <h1 className="mb-6 text-center text-[24px] font-semibold tracking-tight text-[#090B17]">
            {heading}
          </h1>

          {step !== "identifier" && (
            <button
              type="button"
              onClick={() => {
                setStep("identifier");
                setPassword("");
                setMatchedName(null);
                setAuthError(null);
              }}
              className="mb-4 inline-flex items-center gap-1 text-xs font-medium text-[#6B7280] transition-colors hover:text-[#090B17]"
            >
              <ArrowLeft className="h-3 w-3" />
              <span>{identifier || "Use another account"}</span>
            </button>
          )}

          {/* Google OAuth / Firebase Google Popup Pill */}
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleGoogleContinue()}
            className="relative flex w-full items-center justify-center rounded-full border border-[#E5E7EB] bg-white px-5 py-2.5 text-[13.5px] font-medium text-[#111827] transition-all hover:border-[#D1D5DB] hover:bg-[#F9FAFB] active:scale-[0.99] disabled:opacity-60"
          >
            <span className="absolute left-4 flex items-center">
              <GoogleLogo />
            </span>
            <span>Continue with Google</span>
          </button>

          {infoNotice && (
            <p className="animate-screen-enter mt-2.5 rounded-2xl border border-blue-100 bg-blue-50/75 px-3.5 py-2 text-center text-[11.5px] leading-relaxed text-[#1E3A8A]">
              {infoNotice}
            </p>
          )}

          {/* Subtle Divider */}
          <div className="my-4 text-center text-xs text-[#9CA3AF]">or</div>

          {/* Minimal Real-Time Credentials Form */}
          <form onSubmit={(e) => void handleSubmit(e)} className="w-full space-y-3">
            {step === "register" && (
              <div className="animate-screen-enter space-y-3">
                <div>
                  <label htmlFor="auth-full-name" className="sr-only">
                    Full name
                  </label>
                  <input
                    id="auth-full-name"
                    type="text"
                    autoComplete="name"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Full name"
                    className="w-full rounded-full border border-[#E5E7EB] bg-white px-5 py-2.5 text-[13.5px] text-[#111827] placeholder-[#9CA3AF] transition-colors focus:border-[#090B17] focus:outline-none"
                  />
                </div>
              </div>
            )}

            <div>
              <label htmlFor="auth-identifier" className="sr-only">
                Enter email or username
              </label>
              <input
                ref={identifierInputRef}
                id="auth-identifier"
                type="text"
                autoComplete="username"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="Enter email or username"
                className="w-full rounded-full border border-[#E5E7EB] bg-white px-5 py-2.5 text-[13.5px] text-[#111827] placeholder-[#9CA3AF] transition-colors focus:border-[#090B17] focus:outline-none"
              />
            </div>

            {step !== "identifier" && (
              <div className="animate-screen-enter space-y-3">
                <div className="relative">
                  <label htmlFor="auth-password" className="sr-only">
                    Password
                  </label>
                  <input
                    id="auth-password"
                    type={showPassword ? "text" : "password"}
                    autoComplete={
                      step === "register" ? "new-password" : "current-password"
                    }
                    autoFocus
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={
                      step === "register"
                        ? "Create password (6+ chars)"
                        : "Enter password"
                    }
                    className="w-full rounded-full border border-[#E5E7EB] bg-white py-2.5 pl-5 pr-11 text-[13.5px] text-[#111827] placeholder-[#9CA3AF] transition-colors focus:border-[#090B17] focus:outline-none"
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#9CA3AF] hover:text-[#111827]"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>

                {step === "login_password" && firebaseActive && (
                  <div className="flex justify-end px-2">
                    <button
                      type="button"
                      onClick={() => void handlePasswordReset()}
                      className="text-[11px] font-medium text-[#6B7280] hover:text-[#090B17]"
                    >
                      Forgot password?
                    </button>
                  </div>
                )}

                {step === "register" && (
                  <div className="flex items-center justify-center gap-1.5 pt-0.5">
                    {([10, 11, 12] as GradeLevel[]).map((g) => (
                      <button
                        key={g}
                        type="button"
                        onClick={() =>
                          setSelectedGrade(selectedGrade === g ? null : g)
                        }
                        className={`rounded-full px-3 py-1 text-xs font-medium transition-all ${
                          selectedGrade === g
                            ? "bg-[#090B17] text-white"
                            : "border border-[#E5E7EB] bg-white text-[#4B5563] hover:border-[#9CA3AF]"
                        }`}
                      >
                        Grade {g}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {authError && (
              <p className="animate-screen-enter text-center text-xs text-rose-600">
                {authError}
              </p>
            )}

            <button
              type="submit"
              disabled={busy}
              className="flex w-full items-center justify-center gap-2 rounded-full bg-[#090B17] py-3 text-[13.5px] font-semibold text-white transition-all hover:bg-[#16192C] active:scale-[0.99] disabled:opacity-60"
            >
              {busy && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>
                {step === "register"
                  ? "Create account"
                  : step === "login_password"
                    ? "Sign in"
                    : "Continue"}
              </span>
            </button>
          </form>

          {/* Footer Toggle */}
          <p className="mt-4 text-center text-[11.5px] text-[#9CA3AF]">
            {step === "register"
              ? "Already have an account?"
              : "Don\u2019t have an account?"}{" "}
            <button
              type="button"
              onClick={() => {
                setStep(step === "register" ? "identifier" : "register");
                setPassword("");
                setMatchedName(null);
                setAuthError(null);
                setInfoNotice(null);
              }}
              className="font-medium text-[#374151] hover:text-[#090B17]"
            >
              {step === "register" ? "Sign in" : "Register"}
            </button>
          </p>

          {/* Zero-Friction Instant Hackathon Judge Entry (goes cleanly to Grade 10/11/12 selection) */}
          <div className="mt-4 border-t border-[#F3F4F6] pt-3.5 text-center">
            <button
              type="button"
              onClick={handleInstantDemo}
              disabled={busy}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-full border border-[#E5E7EB] bg-[#F9FAFB] px-4 py-2 text-[12px] font-medium text-[#374151] transition-colors hover:border-[#D1D5DB] hover:bg-[#F3F4F6] hover:text-[#090B17] disabled:opacity-60"
            >
              <span>Instant Judge Demo (Skip Sign-In)</span>
              <ArrowRight className="h-3.5 w-3.5 text-[#6B7280]" />
            </button>
          </div>
        </main>

        <div className="h-5" aria-hidden="true" />
      </section>

      {/* Right Full-Bleed Looping Study Video Column */}
      <aside className="relative hidden min-h-screen overflow-hidden bg-[#161311] md:block">
        <video
          autoPlay
          loop
          muted
          playsInline
          preload="auto"
          poster="/images/login-video-poster.jpg"
          aria-label="Student sketching physics and geometry diagrams on graph paper"
          className="absolute inset-0 h-full w-full object-cover object-center"
        >
          <source src="/videos/login-hero.mp4" type="video/mp4" />
        </video>
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/25 via-transparent to-black/10"
        />
      </aside>
    </div>
  );
}
