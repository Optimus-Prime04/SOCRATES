"use client";

import React, { useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import {
  ArrowLeft,
  Award,
  Box,
  CheckCircle2,
  LineChart,
  LogOut,
  Palette,
  SlidersHorizontal,
  Upload,
  X,
  XCircle,
} from "lucide-react";
import { GoogleAuthScreen } from "@/components/auth/GoogleAuthScreen";
import { StudentDashboard } from "@/components/dashboard/StudentDashboard";
import { ConceptGraphCanvas } from "@/components/graph/ConceptGraphCanvas";
import { EquationSidebar } from "@/components/lab/EquationSidebar";
import { LabSandbox } from "@/components/lab/LabSandbox";
import { PredictionMissionBanner } from "@/components/lab/PredictionMissionBanner";
import { TextbookUploadModal } from "@/components/modals/TextbookUploadModal";
import { GradeSelectScreen } from "@/components/onboarding/GradeSelectScreen";
import { SocratesPanel } from "@/components/voice/SocratesPanel";
import {
  getFirebaseAuthInstance,
  subscribeFirebaseAuthState,
} from "@/lib/auth/firebaseClient";
import {
  fetchAuthConfig,
  fetchCurrentSession,
  loadPersistedSession,
  persistAuthSession,
  subscribeAuthStream,
  syncFirebaseTokenWithBackend,
} from "@/lib/auth/googleAuth";
import { getModulesForGrade } from "@/lib/curriculum";
import {
  CURATED_DISCIPLINE_PALETTES,
  guardThemePalette,
} from "@/lib/theme/contrastGuard";
import { useStudioStore, type VoiceMode } from "@/store/useStudioStore";

const Scene3DRenderer = dynamic(
  () =>
    import("@/components/lab3d/Scene3DRenderer").then(
      (mod) => mod.Scene3DRenderer,
    ),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-full items-center justify-center rounded-2xl border border-white/[0.07] bg-[#141519] text-xs text-zinc-400">
        Loading 3D scene…
      </div>
    ),
  },
);

const BACKEND_URL =
  process.env.NEXT_PUBLIC_BACKEND_URL ?? "http://127.0.0.1:8000";

function LabStudioView() {
  const authUser = useStudioStore((s) => s.auth_user);
  const selectedGrade = useStudioStore((s) => s.selected_grade) ?? 11;
  const setActiveScreen = useStudioStore((s) => s.setActiveScreen);
  const openGradeSelector = useStudioStore((s) => s.openGradeSelector);
  const signOut = useStudioStore((s) => s.signOut);

  const moduleSpec = useStudioStore((s) => s.module_spec);
  const loadModule = useStudioStore((s) => s.loadModule);
  const activeViewMode = useStudioStore((s) => s.active_view_mode);
  const setActiveViewMode = useStudioStore((s) => s.setActiveViewMode);
  const voiceMode = useStudioStore((s) => s.voice_mode);
  const setVoiceMode = useStudioStore((s) => s.setVoiceMode);
  const themeOverride = useStudioStore((s) => s.theme_override);
  const setThemeOverride = useStudioStore((s) => s.setThemeOverride);
  const toolAuditLog = useStudioStore((s) => s.tool_audit_log);

  const [uploadOpen, setUploadOpen] = useState(false);
  const [auditOpen, setAuditOpen] = useState(false);
  const [remixIndex, setRemixIndex] = useState(0);

  const gradeModules = useMemo(
    () => getModulesForGrade(selectedGrade),
    [selectedGrade],
  );

  const activePalette = themeOverride ?? moduleSpec.theme_palette;
  const guardedTheme = useMemo(
    () => guardThemePalette(activePalette, moduleSpec.subject),
    [activePalette, moduleSpec.subject],
  );

  const masteredCount = moduleSpec.concept_graph.nodes.filter(
    (n) => n.status === "green",
  ).length;
  const totalNodes = moduleSpec.concept_graph.nodes.length;
  const allMastered = totalNodes > 0 && masteredCount === totalNodes;

  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty("--accent-primary", guardedTheme.palette.accent_primary);
    root.style.setProperty(
      "--accent-secondary",
      guardedTheme.palette.accent_secondary,
    );
    root.style.setProperty("--emissive-glow", guardedTheme.palette.emissive_glow);
    root.style.setProperty("--scene-bg", guardedTheme.palette.scene_bg_tint);
  }, [guardedTheme.palette]);

  const handlePresetChange = (moduleId: string) => {
    const match = gradeModules.find((m) => m.spec.module_id === moduleId);
    if (match) {
      loadModule(match.spec);
    }
  };

  const handleRemixPalette = async () => {
    const disciplineKeys = Object.keys(
      CURATED_DISCIPLINE_PALETTES,
    ) as Array<keyof typeof CURATED_DISCIPLINE_PALETTES>;

    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 3500);
      const res = await fetch(`${BACKEND_URL}/api/modules/remix-theme`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          subject: moduleSpec.subject,
          title: moduleSpec.title,
          current_palette: guardedTheme.palette,
        }),
      });
      clearTimeout(timer);
      if (res.ok) {
        const data = (await res.json()) as {
          theme_palette?: typeof moduleSpec.theme_palette;
        };
        if (
          data.theme_palette &&
          data.theme_palette.accent_primary !== guardedTheme.palette.accent_primary
        ) {
          setThemeOverride(data.theme_palette);
          return;
        }
      }
    } catch {
      // Fallback rotation below
    }

    const nextIdx = (remixIndex + 1) % disciplineKeys.length;
    setRemixIndex(nextIdx);
    setThemeOverride(CURATED_DISCIPLINE_PALETTES[disciplineKeys[nextIdx]]);
  };

  const voiceModes: Array<{ id: VoiceMode; label: string }> = [
    { id: "ptt", label: "PTT" },
    { id: "live", label: "Live" },
    { id: "text", label: "Text" },
  ];

  return (
    <div className="relative flex min-h-screen flex-col bg-[#0B0C0E] text-[#F4F4F5] lg:h-screen lg:overflow-hidden">
      {/* Studio Top Bar */}
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] bg-[#111216] px-4 py-2.5">
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            onClick={() => setActiveScreen("dashboard")}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#1B1D22] px-3 py-1 text-xs font-medium text-zinc-300 transition-colors hover:bg-[#252832] hover:text-white"
            title="Return to grade dashboard"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Grade {selectedGrade}</span>
          </button>

          <span className="text-[14px] font-extrabold tracking-tight text-white">
            SOCRATES
          </span>
          <span className="h-4 w-px bg-white/10" aria-hidden="true" />
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="truncate text-[13.5px] font-semibold text-[#F4F4F5]">
                {moduleSpec.title}
              </h1>
              {allMastered && (
                <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] font-medium text-emerald-300">
                  <Award className="h-3 w-3" />
                  Mastered
                </span>
              )}
            </div>
            <p className="truncate text-[11px] text-zinc-400">
              {moduleSpec.subject}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Grade-Focused Module Switcher */}
          <label className="flex items-center gap-1.5 rounded-full bg-[#1B1D22] px-3 py-1.5 text-xs text-zinc-300">
            <span className="text-[11px] text-zinc-500">Lab:</span>
            <select
              aria-label="Demo Presets"
              value={moduleSpec.module_id}
              onChange={(e) => handlePresetChange(e.target.value)}
              className="bg-transparent text-xs font-medium text-[#F4F4F5] focus:outline-none"
            >
              {gradeModules.map((item) => (
                <option
                  key={item.spec.module_id}
                  value={item.spec.module_id}
                  className="bg-[#1A1C21] text-[#F4F4F5]"
                >
                  {item.spec.title}
                </option>
              ))}
              {!gradeModules.some(
                (m) => m.spec.module_id === moduleSpec.module_id,
              ) && (
                <option
                  value={moduleSpec.module_id}
                  className="bg-[#1A1C21] text-[#F4F4F5]"
                >
                  {moduleSpec.title}
                </option>
              )}
            </select>
          </label>

          <button
            type="button"
            onClick={() => setUploadOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#1B1D22] px-3 py-1.5 text-xs font-medium text-zinc-200 transition-colors hover:bg-[#242730] hover:text-white"
          >
            <Upload className="h-3.5 w-3.5 text-zinc-400" />
            Upload Textbook / Topic
          </button>

          <button
            type="button"
            onClick={() => void handleRemixPalette()}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#1B1D22] px-3 py-1.5 text-xs font-medium text-zinc-300 transition-colors hover:bg-[#242730] hover:text-white"
            title={guardedTheme.palette.palette_rationale}
          >
            <Palette
              className="h-3.5 w-3.5"
              style={{ color: guardedTheme.palette.accent_primary }}
            />
            Remix AI Palette
          </button>

          <button
            type="button"
            onClick={() => setAuditOpen(!auditOpen)}
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
              auditOpen
                ? "bg-[#252A38] text-white"
                : "bg-[#1B1D22] text-zinc-400 hover:bg-[#242730] hover:text-zinc-200"
            }`}
            title="View validated action log"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span>Tools ({toolAuditLog.length})</span>
          </button>

          <div
            role="group"
            aria-label="Global voice mode"
            className="flex rounded-full bg-[#1B1D22] p-0.5 text-[11px]"
          >
            {voiceModes.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setVoiceMode(m.id)}
                className={`rounded-full px-2.5 py-1 font-medium transition-colors ${
                  voiceMode === m.id
                    ? "bg-[#0266FF] text-white"
                    : "text-zinc-400 hover:text-zinc-200"
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={openGradeSelector}
            className="rounded-full bg-[#1B1D22] px-2.5 py-1.5 text-[11px] font-medium text-[#60A5FA] hover:bg-[#242730]"
            title={authUser?.email ?? "Switch grade"}
          >
            Change grade
          </button>

          <button
            type="button"
            onClick={signOut}
            aria-label="Sign out"
            title="Sign out"
            className="rounded-full bg-[#1B1D22] p-1.5 text-zinc-400 hover:bg-[#242730] hover:text-white"
          >
            <LogOut className="h-3.5 w-3.5" />
          </button>
        </div>
      </header>

      {/* Collapsible Action Audit Drawer */}
      {auditOpen && (
        <aside
          aria-label="Tool dispatch audit log"
          className="absolute right-5 top-14 z-40 max-h-80 w-96 overflow-y-auto rounded-2xl border border-white/10 bg-[#1A1C21]/98 p-4 shadow-2xl backdrop-blur-md"
        >
          <div className="mb-2.5 flex items-center justify-between">
            <span className="text-xs font-semibold text-[#F4F4F5]">
              Tutor action log ({toolAuditLog.length})
            </span>
            <button
              type="button"
              onClick={() => setAuditOpen(false)}
              aria-label="Close tool audit drawer"
              className="rounded-lg p-1 text-zinc-400 hover:bg-white/[0.06] hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          {toolAuditLog.length === 0 ? (
            <p className="text-xs text-zinc-400">
              No actions recorded yet. Speak to Socrates or run Demo Misconception Replay.
            </p>
          ) : (
            <div className="space-y-1.5">
              {[...toolAuditLog].reverse().map((entry) => (
                <div
                  key={entry.id}
                  className="flex items-start gap-2 rounded-xl bg-[#141519] p-2.5 text-xs"
                >
                  {entry.accepted ? (
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                  ) : (
                    <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-400" />
                  )}
                  <div className="min-w-0">
                    <div className="font-medium text-zinc-200">
                      {entry.tool_name}
                    </div>
                    <div className="text-[11.5px] text-zinc-400">
                      {entry.summary}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </aside>
      )}

      {/* 3-Pane Studio Workspace: 24% Left | 44% Center | 32% Right */}
      <main className="flex min-h-0 flex-1 flex-col gap-3 p-3 lg:flex-row lg:overflow-hidden">
        <section className="w-full shrink-0 lg:min-h-0 lg:w-[24%]">
          <EquationSidebar />
        </section>

        <section className="flex min-h-[460px] w-full flex-col gap-2.5 lg:min-h-0 lg:w-[44%]">
          <PredictionMissionBanner />

          <div className="flex items-center justify-between px-1">
            <div className="flex items-center gap-1 rounded-full bg-[#141519] p-1 text-xs">
              <button
                type="button"
                onClick={() => setActiveViewMode("3d_diagram")}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-medium transition-colors ${
                  activeViewMode === "3d_diagram"
                    ? "bg-[#242836] text-white"
                    : "text-zinc-400 hover:text-zinc-200"
                }`}
              >
                <Box className="h-3.5 w-3.5" />
                3D Diagram
              </button>
              <button
                type="button"
                onClick={() => setActiveViewMode("2d_lab")}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-medium transition-colors ${
                  activeViewMode === "2d_lab"
                    ? "bg-[#242836] text-white"
                    : "text-zinc-400 hover:text-zinc-200"
                }`}
              >
                <LineChart className="h-3.5 w-3.5" />
                2D Plot
              </button>
            </div>
            <span className="text-[11px] text-zinc-500">
              Drag to orbit · Click part to inspect
            </span>
          </div>

          <div className="flex h-[380px] flex-col lg:h-auto lg:min-h-0 lg:flex-1">
            {activeViewMode === "3d_diagram" ? (
              <Scene3DRenderer />
            ) : (
              <LabSandbox key={moduleSpec.module_id} />
            )}
          </div>
        </section>

        <section className="flex min-h-[540px] w-full flex-col gap-2.5 lg:min-h-0 lg:w-[32%]">
          <div className="flex h-[380px] flex-col lg:h-auto lg:min-h-0 lg:flex-[64]">
            <ConceptGraphCanvas />
          </div>
          <div className="flex min-h-[250px] flex-col lg:min-h-0 lg:flex-[36]">
            <SocratesPanel />
          </div>
        </section>
      </main>

      <TextbookUploadModal
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
      />
    </div>
  );
}

export default function HomePage() {
  const activeScreen = useStudioStore((s) => s.active_screen);
  const authUser = useStudioStore((s) => s.auth_user);
  const authToken = useStudioStore((s) => s.auth_token);
  const applyRealtimeAuthEvent = useStudioStore(
    (s) => s.applyRealtimeAuthEvent,
  );
  const setRealtimeAuthConnected = useStudioStore(
    (s) => s.setRealtimeAuthConnected,
  );

  // Hydrate persisted real-time session and verify live against FastAPI /api/auth/me
  useEffect(() => {
    const persisted = loadPersistedSession();
    if (!persisted) return;

    useStudioStore.setState({
      auth_token: persisted.access_token,
      auth_user: persisted.user,
      auth_progress: persisted.progress ?? {},
      selected_grade: persisted.selected_grade ?? null,
      active_screen: persisted.selected_grade ? "dashboard" : "grade_select",
    });

    let active = true;
    void fetchCurrentSession(persisted.access_token)
      .then((verified) => {
        if (!active) return;
        if (!verified) {
          persistAuthSession(null);
          useStudioStore.setState({
            auth_token: null,
            auth_user: null,
            auth_progress: {},
            active_screen: "auth",
          });
          return;
        }
        const refreshed = {
          access_token: persisted.access_token,
          user: verified.user,
          selected_grade: verified.selected_grade ?? null,
          progress: verified.progress ?? {},
        };
        persistAuthSession(refreshed);
        useStudioStore.setState({
          auth_user: refreshed.user,
          selected_grade: refreshed.selected_grade,
          auth_progress: refreshed.progress,
        });
      })
      .catch(() => {
        // Keep local session if backend is temporarily unreachable
      });

    return () => {
      active = false;
    };
  }, []);

  // Attach real-time Firebase onAuthStateChanged listener when Firebase is configured
  useEffect(() => {
    let active = true;
    let unsubscribeFirebase: (() => void) | null = null;
    let lastSyncedUid: string | null = null;

    void fetchAuthConfig().then((cfg) => {
      if (!active || !cfg.firebase_enabled) return;
      const fbAuth = getFirebaseAuthInstance(cfg.firebase_config);
      if (!fbAuth) return;

      unsubscribeFirebase = subscribeFirebaseAuthState(fbAuth, async (fbUser) => {
        if (!active) return;
        const currentStore = useStudioStore.getState();

        if (!fbUser) {
          lastSyncedUid = null;
          if (
            currentStore.auth_user &&
            (currentStore.auth_user.provider === "firebase" ||
              currentStore.auth_user.provider === "google")
          ) {
            persistAuthSession(null);
            useStudioStore.setState({
              auth_token: null,
              auth_user: null,
              auth_progress: {},
              realtime_auth_connected: false,
              active_screen: "auth",
            });
          }
          return;
        }

        if (lastSyncedUid === fbUser.uid && currentStore.auth_token) {
          return;
        }
        lastSyncedUid = fbUser.uid;

        try {
          const idToken = await fbUser.getIdToken();
          const session = await syncFirebaseTokenWithBackend(idToken);
          if (active) {
            currentStore.signInWithSession(session);
          }
        } catch {
          // Graceful client-state session fallback if backend is restarting
          const fallbackEmail = fbUser.email ?? `${fbUser.uid}@firebase.user`;
          const isGoogle = fbUser.providerData.some(
            (p) => p.providerId === "google.com",
          );
          if (active && !currentStore.auth_user) {
            currentStore.signInWithSession({
              access_token: "",
              user: {
                id: fbUser.uid,
                name: fbUser.displayName ?? fallbackEmail.split("@")[0],
                email: fallbackEmail,
                avatar_url: fbUser.photoURL,
                provider: isGoogle ? "google" : "firebase",
              },
              selected_grade: currentStore.selected_grade,
              progress: currentStore.auth_progress,
            });
          }
        }
      });
    });

    return () => {
      active = false;
      unsubscribeFirebase?.();
    };
  }, []);

  // Subscribe to real-time SSE + multi-tab auth sync stream whenever authenticated
  useEffect(() => {
    if (!authToken) {
      setRealtimeAuthConnected(false);
      return;
    }
    return subscribeAuthStream(
      authToken,
      (ev) => applyRealtimeAuthEvent(ev),
      (connected) => setRealtimeAuthConnected(connected),
    );
  }, [applyRealtimeAuthEvent, authToken, setRealtimeAuthConnected]);

  if (!authUser || activeScreen === "auth") {
    return (
      <div key="screen-auth" className="animate-screen-enter">
        <GoogleAuthScreen />
      </div>
    );
  }
  if (activeScreen === "grade_select") {
    return (
      <div key="screen-grade" className="animate-screen-enter">
        <GradeSelectScreen />
      </div>
    );
  }
  if (activeScreen === "dashboard") {
    return (
      <div key="screen-dashboard" className="animate-screen-enter">
        <StudentDashboard />
      </div>
    );
  }
  return (
    <div key="screen-lab" className="animate-screen-enter">
      <LabStudioView />
    </div>
  );
}
