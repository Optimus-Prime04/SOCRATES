"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import {
  ArrowLeft,
  Award,
  Box,
  CheckCircle2,
  FileCheck2,
  LineChart,
  LogOut,
  Palette,
  Play,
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
import { LiveShowcaseBar, type ShowcaseStage } from "@/components/lab/LiveShowcaseBar";
import { PredictionMissionBanner } from "@/components/lab/PredictionMissionBanner";
import { MasteryReportModal } from "@/components/modals/MasteryReportModal";
import { TextbookUploadModal } from "@/components/modals/TextbookUploadModal";
import { GradeSelectScreen } from "@/components/onboarding/GradeSelectScreen";
import { SocratesPanel } from "@/components/voice/SocratesPanel";
import {
  getFirebaseAuthInstance,
  hasPendingFirebaseSignOut,
  markPendingFirebaseSignOut,
  signOutFirebaseIfActive,
  subscribeFirebaseAuthState,
} from "@/lib/auth/firebaseClient";
import {
  fetchAuthConfig,
  fetchCurrentSession,
  getBackendUrl,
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
import { getDemoMisconceptionScript } from "@/lib/voice/socratesEngine";
import { dispatchSocratesToolCalls } from "@/lib/voice/toolDispatcher";
import { useStudioStore } from "@/store/useStudioStore";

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
  const themeOverride = useStudioStore((s) => s.theme_override);
  const setThemeOverride = useStudioStore((s) => s.setThemeOverride);
  const toolAuditLog = useStudioStore((s) => s.tool_audit_log);
  const showcaseAutoStart = useStudioStore((s) => s.showcase_auto_start);
  const clearShowcaseAutoStart = useStudioStore(
    (s) => s.clearShowcaseAutoStart,
  );
  const resetAllNodeStatuses = useStudioStore((s) => s.resetAllNodeStatuses);
  const resetLabParams = useStudioStore((s) => s.resetLabParams);
  const setCameraPreset = useStudioStore((s) => s.setCameraPreset);
  const resetCameraView = useStudioStore((s) => s.resetCameraView);
  const explodeFactor = useStudioStore((s) => s.explode_factor);
  const setExplodeFactor = useStudioStore((s) => s.setExplodeFactor);
  const setShow3DLabels = useStudioStore((s) => s.setShow3DLabels);
  const togglePinComparison = useStudioStore((s) => s.togglePinComparison);
  const appendTranscript = useStudioStore((s) => s.appendTranscript);

  const [uploadOpen, setUploadOpen] = useState(false);
  const [auditOpen, setAuditOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [remixIndex, setRemixIndex] = useState(0);
  const [sceneExpanded, setSceneExpanded] = useState(false);
  const [showcaseStage, setShowcaseStage] = useState<ShowcaseStage>("idle");
  const showcaseTimersRef = useRef<number[]>([]);

  const clearShowcaseTimers = useCallback(() => {
    for (const timer of showcaseTimersRef.current) {
      window.clearTimeout(timer);
    }
    showcaseTimersRef.current = [];
  }, []);

  const stopShowcase = useCallback(() => {
    clearShowcaseTimers();
    setShowcaseStage("idle");
  }, [clearShowcaseTimers]);

  const startShowcase = useCallback(() => {
    clearShowcaseTimers();
    const specSnapshot = useStudioStore.getState().module_spec;
    const script = getDemoMisconceptionScript(specSnapshot);

    setShowcaseStage("baseline");
    resetAllNodeStatuses("untested");
    resetLabParams();
    setExplodeFactor(0);
    setCameraPreset(specSnapshot.scene_3d_spec.default_camera_preset || "isometric");

    const t1 = window.setTimeout(() => {
      setShowcaseStage("misconception");
      appendTranscript({
        speaker: "student",
        text: script.misconceptionQuote,
      });
      const results = dispatchSocratesToolCalls(script.misconceptionCalls);
      appendTranscript({
        speaker: "socrates",
        text: script.socratesProbe,
        tool_badges: results.filter((r) => r.ok).map((r) => r.summary),
      });
    }, 1200);

    const t2 = window.setTimeout(() => {
      setShowcaseStage("cutaway");
      setShow3DLabels(true);
      setExplodeFactor(0.45);
    }, 3400);

    const t3 = window.setTimeout(() => {
      setShowcaseStage("repair");
      appendTranscript({
        speaker: "student",
        text: script.fixQuote,
      });
      const results = dispatchSocratesToolCalls(script.fixCalls);
      appendTranscript({
        speaker: "socrates",
        text: script.socratesConfirm,
        tool_badges: results.filter((r) => r.ok).map((r) => r.summary),
      });
      setExplodeFactor(0.1);
    }, 5600);

    const t4 = window.setTimeout(() => {
      setShowcaseStage("completed");
    }, 7100);

    showcaseTimersRef.current = [t1, t2, t3, t4];
  }, [
    appendTranscript,
    clearShowcaseTimers,
    resetAllNodeStatuses,
    resetLabParams,
    setCameraPreset,
    setExplodeFactor,
    setShow3DLabels,
  ]);

  useEffect(() => clearShowcaseTimers, [clearShowcaseTimers]);

  useEffect(() => {
    if (!showcaseAutoStart) return;
    clearShowcaseAutoStart();
    const timer = window.setTimeout(() => {
      startShowcase();
    }, 20);
    showcaseTimersRef.current.push(timer);
  }, [clearShowcaseAutoStart, showcaseAutoStart, startShowcase]);

  useEffect(() => {
    const isTypingTarget = (el: EventTarget | null) =>
      el instanceof HTMLElement &&
      (el.tagName === "INPUT" ||
        el.tagName === "TEXTAREA" ||
        el.tagName === "SELECT" ||
        el.isContentEditable);

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        if (reportOpen) setReportOpen(false);
        else if (auditOpen) setAuditOpen(false);
        else if (sceneExpanded) setSceneExpanded(false);
        return;
      }
      if (event.metaKey || event.ctrlKey || event.altKey || isTypingTarget(event.target)) {
        return;
      }
      const lower = event.key.toLowerCase();
      if (lower === "f") {
        event.preventDefault();
        setSceneExpanded((prev) => !prev);
      } else if (lower === "r") {
        event.preventDefault();
        resetCameraView();
      } else if (lower === "e") {
        event.preventDefault();
        setExplodeFactor(explodeFactor > 0.05 ? 0 : 0.5);
      } else if (lower === "g") {
        event.preventDefault();
        togglePinComparison();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    auditOpen,
    explodeFactor,
    reportOpen,
    resetCameraView,
    sceneExpanded,
    setExplodeFactor,
    togglePinComparison,
  ]);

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
      const res = await fetch(`${getBackendUrl()}/api/modules/remix-theme`, {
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

  return (
    <div className="relative flex min-h-screen flex-col bg-[#0B0C0E] text-[#F4F4F5] lg:h-screen lg:overflow-hidden">
      {/* Compact Single-Row Studio Top Bar */}
      <header className="flex items-center justify-between gap-2 overflow-x-auto whitespace-nowrap border-b border-white/[0.06] bg-[#111216] px-3.5 py-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <button
            type="button"
            onClick={() => setActiveScreen("dashboard")}
            className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#1B1D22] px-2.5 py-1 text-[11px] font-medium text-zinc-300 transition-colors hover:bg-[#252832] hover:text-white"
            title="Return to grade dashboard"
          >
            <ArrowLeft className="h-3 w-3" />
            <span>Grade {selectedGrade}</span>
          </button>

          <span className="shrink-0 text-[13px] font-extrabold tracking-tight text-white">
            SOCRATES
          </span>
          <span className="h-3.5 w-px shrink-0 bg-white/10" aria-hidden="true" />
          <div className="flex min-w-0 items-center gap-2" title={moduleSpec.subject}>
            <h1 className="truncate text-[13px] font-semibold text-[#F4F4F5]">
              {moduleSpec.title}
            </h1>
            {allMastered && (
              <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10.5px] font-medium text-emerald-300">
                <Award className="h-3 w-3" />
                Mastered
              </span>
            )}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {/* Grade-Focused Module Switcher */}
          <label className="flex items-center gap-1.5 rounded-full bg-[#1B1D22] px-2.5 py-1 text-[11px] text-zinc-300">
            <span className="text-zinc-500">Lab:</span>
            <select
              aria-label="Demo Presets"
              value={moduleSpec.module_id}
              onChange={(e) => handlePresetChange(e.target.value)}
              className="max-w-[140px] truncate bg-transparent text-[11px] font-medium text-[#F4F4F5] focus:outline-none"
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
            title="Upload Textbook / Topic"
            className="inline-flex items-center gap-1.5 rounded-full bg-[#1B1D22] px-2.5 py-1 text-[11px] font-medium text-zinc-200 transition-colors hover:bg-[#242730] hover:text-white"
          >
            <Upload className="h-3 w-3 text-zinc-400" />
            Photo to 3D
          </button>

          <button
            type="button"
            onClick={() => void handleRemixPalette()}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#1B1D22] px-2.5 py-1 text-[11px] font-medium text-zinc-300 transition-colors hover:bg-[#242730] hover:text-white"
            title={guardedTheme.palette.palette_rationale}
          >
            <Palette
              className="h-3 w-3"
              style={{ color: guardedTheme.palette.accent_primary }}
            />
            AI Palette
          </button>

          <button
            type="button"
            onClick={showcaseStage === "idle" ? startShowcase : stopShowcase}
            title="Run choreographed 4-step live showcase (Prediction -> Red Contradiction -> 3D Explode -> Green Proof)"
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors ${
              showcaseStage !== "idle"
                ? "bg-[#0266FF] text-white"
                : "bg-[#0266FF]/15 text-[#60A5FA] hover:bg-[#0266FF]/25"
            }`}
          >
            <Play className="h-2.5 w-2.5 fill-current" />
            Showcase
          </button>

          <button
            type="button"
            onClick={() => setReportOpen(true)}
            title="Export Concept Mastery Proof Report"
            className="inline-flex items-center gap-1 rounded-full bg-[#1B1D22] px-2.5 py-1 text-[11px] font-medium text-zinc-200 transition-colors hover:bg-[#242730] hover:text-white"
          >
            <FileCheck2 className="h-3 w-3 text-emerald-400" />
            Report
          </button>

          <button
            type="button"
            onClick={() => setAuditOpen(!auditOpen)}
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors ${
              auditOpen
                ? "bg-[#252A38] text-white"
                : "bg-[#1B1D22] text-zinc-400 hover:bg-[#242730] hover:text-zinc-200"
            }`}
            title="View validated action log"
          >
            <SlidersHorizontal className="h-3 w-3" />
            <span>Tools ({toolAuditLog.length})</span>
          </button>

          <button
            type="button"
            onClick={openGradeSelector}
            className="rounded-full bg-[#1B1D22] px-2.5 py-1 text-[11px] font-medium text-[#60A5FA] hover:bg-[#242730]"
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

      <LiveShowcaseBar
        stage={showcaseStage}
        onStop={stopShowcase}
        onOpenReport={() => setReportOpen(true)}
      />

      {/* Hero-3D 3-Pane Studio Workspace: Fixed compact rails + Fluid Center 3D Hero */}
      <main className="flex min-h-0 flex-1 flex-col gap-2.5 p-2.5 lg:flex-row lg:overflow-hidden">
        <section className="min-w-0 w-full shrink-0 lg:min-h-0 lg:w-[235px] xl:w-[255px]">
          <EquationSidebar />
        </section>

        <section
          className={
            sceneExpanded
              ? "fixed inset-2.5 z-40 flex flex-col gap-2 rounded-2xl border border-white/15 bg-[#0B0C0E] p-2.5 shadow-2xl"
              : "flex min-h-[540px] min-w-0 w-full flex-col gap-2 lg:min-h-0 lg:min-w-0 lg:flex-1"
          }
        >
          <div className="flex min-w-0 items-center gap-2">
            <div className="flex shrink-0 items-center gap-1 rounded-full bg-[#141519] p-1 text-xs">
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

            <div className="min-w-0 flex-1">
              <PredictionMissionBanner />
            </div>
          </div>

          <div className="flex min-h-[480px] min-w-0 flex-1 flex-col lg:min-h-0">
            {activeViewMode === "3d_diagram" ? (
              <Scene3DRenderer
                isExpanded={sceneExpanded}
                onToggleExpand={() => setSceneExpanded((prev) => !prev)}
              />
            ) : (
              <LabSandbox key={moduleSpec.module_id} />
            )}
          </div>
        </section>

        <section className="flex min-h-[540px] min-w-0 w-full shrink-0 flex-col gap-2.5 lg:min-h-0 lg:w-[325px] xl:w-[355px]">
          <div className="flex h-[320px] min-w-0 flex-col lg:h-auto lg:min-h-0 lg:flex-[46]">
            <ConceptGraphCanvas />
          </div>
          <div className="flex min-h-[280px] min-w-0 flex-col lg:min-h-0 lg:flex-[54]">
            <SocratesPanel />
          </div>
        </section>
      </main>

      <TextbookUploadModal
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
      />
      <MasteryReportModal
        open={reportOpen}
        onClose={() => setReportOpen(false)}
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

    if (persisted.access_token === "judge_demo_session") {
      return;
    }

    const hydrationEpoch = useStudioStore.getState().session_epoch;
    let active = true;
    void fetchCurrentSession(persisted.access_token)
      .then((verified) => {
        if (!active) return;
        if (useStudioStore.getState().session_epoch !== hydrationEpoch) return;
        if (!verified) {
          persistAuthSession(null);
          useStudioStore.setState({
            auth_token: null,
            auth_user: null,
            auth_progress: {},
            selected_grade: null,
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

    void fetchAuthConfig().then(async (cfg) => {
      if (!active || !cfg.firebase_enabled) return;
      const fbAuth = getFirebaseAuthInstance(cfg.firebase_config);
      if (!fbAuth) return;

      if (hasPendingFirebaseSignOut()) {
        await signOutFirebaseIfActive();
        markPendingFirebaseSignOut(false);
        if (!active) return;
      }

      unsubscribeFirebase = subscribeFirebaseAuthState(fbAuth, async (fbUser) => {
        if (!active) return;
        if (hasPendingFirebaseSignOut()) {
          await signOutFirebaseIfActive();
          markPendingFirebaseSignOut(false);
          return;
        }

        const currentStore = useStudioStore.getState();

        if (!fbUser) {
          lastSyncedUid = null;
          if (
            currentStore.auth_user &&
            (currentStore.auth_user.provider === "firebase" ||
              currentStore.auth_user.provider === "google")
          ) {
            persistAuthSession(null);
            useStudioStore.setState((s) => ({
              session_epoch: s.session_epoch + 1,
              auth_token: null,
              auth_user: null,
              auth_progress: {},
              selected_grade: null,
              realtime_auth_connected: false,
              active_screen: "auth",
            }));
          }
          return;
        }

        if (lastSyncedUid === fbUser.uid && currentStore.auth_token) {
          return;
        }
        lastSyncedUid = fbUser.uid;

        const syncEpoch = currentStore.session_epoch;
        try {
          const idToken = await fbUser.getIdToken();
          const session = await syncFirebaseTokenWithBackend(idToken);
          if (!active) return;
          if (
            useStudioStore.getState().session_epoch !== syncEpoch ||
            hasPendingFirebaseSignOut()
          ) {
            return;
          }
          useStudioStore.getState().signInWithSession(session);
        } catch {
          if (
            !active ||
            useStudioStore.getState().session_epoch !== syncEpoch ||
            hasPendingFirebaseSignOut()
          ) {
            return;
          }
          // Graceful client-state session fallback if backend is restarting
          const latestStore = useStudioStore.getState();
          const fallbackEmail = fbUser.email ?? `${fbUser.uid}@firebase.user`;
          const isGoogle = fbUser.providerData.some(
            (p) => p.providerId === "google.com",
          );
          if (!latestStore.auth_user) {
            latestStore.signInWithSession({
              access_token: "",
              user: {
                id: fbUser.uid,
                name: fbUser.displayName ?? fallbackEmail.split("@")[0],
                email: fallbackEmail,
                avatar_url: fbUser.photoURL,
                provider: isGoogle ? "google" : "firebase",
              },
              selected_grade: latestStore.selected_grade,
              progress: latestStore.auth_progress,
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
    if (!authToken || authToken === "judge_demo_session") {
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
