"use client";

import React, { useMemo, useState } from "react";
import {
  ArrowRight,
  Bell,
  BookOpen,
  Camera,
  CheckCircle2,
  ChevronRight,
  Compass,
  FlaskConical,
  HelpCircle,
  LogOut,
  Play,
  Sparkles,
  Upload,
} from "lucide-react";
import { MasteryDonutSection } from "@/components/dashboard/MasteryDonutSection";
import { TextbookUploadModal } from "@/components/modals/TextbookUploadModal";
import { CURRICULUM_MODULES, getModulesForGrade, type CurriculumSubjectFilter } from "@/lib/curriculum";
import { useStudioStore } from "@/store/useStudioStore";

const SUBJECT_FILTERS: CurriculumSubjectFilter[] = [
  "All",
  "Physics",
  "Chemistry",
  "Biology",
];

function ModuleArtPreview({
  moduleId,
  accentGradient,
}: {
  moduleId: string;
  accentGradient: string;
}) {
  const isRefraction = moduleId.includes("refraction");
  const isOhms = moduleId.includes("ohms");
  const isSolenoid = moduleId.includes("solenoid");
  const isOrbital = moduleId.includes("orbital");
  const isBohr = moduleId.includes("bohr");
  const isLcr = moduleId.includes("ac_lcr");
  const isLens = moduleId.includes("ray_optics");
  const isKinetics = moduleId.includes("kinetics");
  const isRc = moduleId.includes("rc_") || moduleId.includes("voltage");
  const isEnzyme = moduleId.includes("enzyme");
  const isHarmonic = moduleId.includes("harmonic");

  return (
    <div
      className={`relative flex h-28 w-full items-center justify-center overflow-hidden rounded-xl bg-gradient-to-br ${accentGradient} bg-[#111318] transition-transform duration-300 group-hover:scale-[1.015]`}
    >
      {isRefraction ? (
        <svg viewBox="0 0 180 80" className="h-20 w-44" aria-hidden="true">
          <rect x="25" y="40" width="130" height="32" rx="4" fill="#0EA5E9" fillOpacity="0.22" stroke="#38BDF8" strokeOpacity="0.45" />
          <line x1="90" y1="8" x2="90" y2="74" stroke="#64748B" strokeDasharray="3 3" strokeWidth="1.2" />
          <line x1="42" y1="10" x2="90" y2="40" stroke="#38BDF8" strokeWidth="2.5" className="animate-dash-flow" />
          <line x1="90" y1="40" x2="122" y2="72" stroke="#22D3EE" strokeWidth="2.5" className="animate-dash-flow" />
          <circle cx="90" cy="40" r="4" fill="#F8FAFC" />
        </svg>
      ) : isOhms ? (
        <svg viewBox="0 0 180 80" className="h-20 w-44" aria-hidden="true">
          <rect x="28" y="18" width="124" height="44" rx="18" fill="none" stroke="#3B82F6" strokeWidth="2" className="animate-dash-flow" />
          <rect x="64" y="10" width="52" height="16" rx="5" fill="#F59E0B" />
          <rect x="22" y="30" width="12" height="20" rx="2" fill="#60A5FA" />
          <circle cx="90" cy="62" r="4" fill="#FBBF24" />
        </svg>
      ) : isSolenoid ? (
        <svg viewBox="0 0 180 80" className="h-20 w-44" aria-hidden="true">
          <rect x="44" y="33" width="92" height="14" rx="4" fill="#475569" />
          {[58, 76, 94, 112].map((cx) => (
            <ellipse key={cx} cx={cx} cy="40" rx="7" ry="18" fill="none" stroke="#F59E0B" strokeWidth="2.5" />
          ))}
          <ellipse cx="90" cy="40" rx="64" ry="26" fill="none" stroke="#22D3EE" strokeWidth="1.8" className="animate-dash-flow" />
        </svg>
      ) : isOrbital ? (
        <svg viewBox="0 0 180 80" className="h-20 w-44" aria-hidden="true">
          <ellipse cx="90" cy="40" rx="52" ry="22" fill="none" stroke="#38BDF8" strokeWidth="2" className="animate-dash-flow" />
          <circle cx="90" cy="40" r="14" fill="#2563EB" />
          <rect x="136" y="35" width="10" height="8" rx="2" fill="#E2E8F0" className="animate-float-gentle" />
        </svg>
      ) : isBohr ? (
        <svg viewBox="0 0 180 80" className="h-20 w-44" aria-hidden="true">
          <circle cx="90" cy="40" r="18" fill="none" stroke="#14B8A6" strokeWidth="1.6" strokeOpacity="0.6" />
          <circle cx="90" cy="40" r="31" fill="none" stroke="#2DD4BF" strokeWidth="2" className="animate-dash-flow" />
          <circle cx="90" cy="40" r="8" fill="#A855F7" />
          <circle cx="121" cy="40" r="4.5" fill="#2DD4BF" className="animate-float-gentle" />
        </svg>
      ) : isLcr ? (
        <svg viewBox="0 0 180 80" className="h-20 w-44" aria-hidden="true">
          <path d="M 24 62 Q 62 58 90 16 Q 118 58 156 62" fill="none" stroke="#60A5FA" strokeWidth="2.5" />
          <line x1="90" y1="16" x2="90" y2="66" stroke="#F59E0B" strokeDasharray="3 3" strokeWidth="1.5" />
          <circle cx="90" cy="16" r="4.5" fill="#FBBF24" />
        </svg>
      ) : isLens ? (
        <svg viewBox="0 0 180 80" className="h-20 w-44" aria-hidden="true">
          <line x1="18" y1="40" x2="162" y2="40" stroke="#475569" strokeWidth="1.2" />
          <ellipse cx="90" cy="40" rx="8" ry="28" fill="#38BDF8" fillOpacity="0.35" stroke="#22D3EE" strokeWidth="1.6" />
          <polyline points="38,22 90,22 146,56" fill="none" stroke="#22D3EE" strokeWidth="2" className="animate-dash-flow" />
          <line x1="38" y1="40" x2="38" y2="22" stroke="#10B981" strokeWidth="3" />
          <line x1="146" y1="40" x2="146" y2="56" stroke="#F59E0B" strokeWidth="3" />
        </svg>
      ) : isKinetics ? (
        <svg viewBox="0 0 180 80" className="h-20 w-44" aria-hidden="true">
          <path d="M 22 58 Q 54 56 84 16 Q 114 58 158 58" fill="none" stroke="#2DD4BF" strokeWidth="2.5" />
          <circle cx="84" cy="16" r="6" fill="none" stroke="#A855F7" strokeWidth="2.5" />
          <circle cx="58" cy="40" r="4.5" fill="#FBBF24" className="animate-float-gentle" />
        </svg>
      ) : isRc ? (
        <svg viewBox="0 0 180 80" className="h-20 w-44" aria-hidden="true">
          <rect x="28" y="20" width="54" height="8" rx="3" fill="#F59E0B" />
          <rect x="28" y="52" width="54" height="8" rx="3" fill="#3B82F6" />
          <line x1="42" y1="28" x2="42" y2="52" stroke="#FBBF24" strokeWidth="2" className="animate-dash-flow" />
          <line x1="55" y1="28" x2="55" y2="52" stroke="#FBBF24" strokeWidth="2" className="animate-dash-flow" />
          <line x1="68" y1="28" x2="68" y2="52" stroke="#FBBF24" strokeWidth="2" className="animate-dash-flow" />
          <path
            d="M 102 58 Q 118 22 158 22"
            fill="none"
            stroke="#60A5FA"
            strokeWidth="2.5"
          />
        </svg>
      ) : isEnzyme ? (
        <svg viewBox="0 0 180 80" className="h-20 w-44" aria-hidden="true">
          <ellipse cx="52" cy="48" rx="26" ry="16" fill="#0F766E" />
          <ellipse cx="48" cy="28" rx="22" ry="12" fill="#14B8A6" />
          <circle cx="82" cy="39" r="9" fill="#2DD4BF" className="animate-float-gentle" />
          <path
            d="M 105 60 Q 116 24 160 22"
            fill="none"
            stroke="#14B8A6"
            strokeWidth="2.5"
          />
          <circle cx="132" cy="30" r="4" fill="#A855F7" />
        </svg>
      ) : isHarmonic ? (
        <svg viewBox="0 0 180 80" className="h-20 w-44" aria-hidden="true">
          <rect x="22" y="18" width="8" height="44" rx="2" fill="#475569" />
          <path
            d="M 30 40 L 40 30 L 50 50 L 60 30 L 70 50 L 80 40"
            fill="none"
            stroke="#6366F1"
            strokeWidth="2.5"
          />
          <rect x="80" y="28" width="22" height="24" rx="4" fill="#06B6D4" className="animate-float-gentle" />
          <path
            d="M 112 40 Q 124 16 136 40 T 160 40"
            fill="none"
            stroke="#22D3EE"
            strokeWidth="2.5"
            className="animate-dash-flow"
          />
        </svg>
      ) : (
        <svg viewBox="0 0 180 80" className="h-20 w-44" aria-hidden="true">
          <path
            d="M 32 62 Q 90 8 148 62"
            fill="none"
            stroke="#06B6D4"
            strokeWidth="2.5"
          />
          <path
            d="M 32 62 Q 90 28 148 62"
            fill="none"
            stroke="#94A3B8"
            strokeWidth="1.5"
            className="animate-dash-flow"
          />
          <circle cx="72" cy="31" r="5.5" fill="#F4F4F5" className="animate-float-gentle" />
          <ellipse cx="148" cy="62" rx="10" ry="3.5" fill="none" stroke="#6366F1" strokeWidth="2" />
        </svg>
      )}
    </div>
  );
}

export function StudentDashboard() {
  const authUser = useStudioStore((s) => s.auth_user);
  const authProgress = useStudioStore((s) => s.auth_progress);
  const realtimeConnected = useStudioStore((s) => s.realtime_auth_connected);
  const selectedGrade = useStudioStore((s) => s.selected_grade) ?? 11;
  const activeNavTab = useStudioStore((s) => s.active_nav_tab);
  const setActiveNavTab = useStudioStore((s) => s.setActiveNavTab);
  const openGradeSelector = useStudioStore((s) => s.openGradeSelector);
  const openLabModule = useStudioStore((s) => s.openLabModule);
  const signOut = useStudioStore((s) => s.signOut);

  const [uploadOpen, setUploadOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [subjectFilter, setSubjectFilter] =
    useState<CurriculumSubjectFilter>("All");

  const gradeModules = useMemo(
    () => getModulesForGrade(selectedGrade),
    [selectedGrade],
  );

  const reviewAlerts = useMemo(() => {
    const items: Array<{
      id: string;
      title: string;
      status: "red" | "amber" | "green";
      nodeLabel: string;
      spec: (typeof CURRICULUM_MODULES)[number]["spec"];
    }> = [];
    for (const card of gradeModules) {
      const saved = authProgress[card.spec.module_id] ?? {};
      for (const node of card.spec.concept_graph.nodes) {
        const status = saved[node.id] ?? node.status;
        if (status === "red" || status === "amber" || status === "green") {
          items.push({
            id: `${card.spec.module_id}-${node.id}`,
            title: card.spec.title,
            status,
            nodeLabel: node.label,
            spec: card.spec,
          });
        }
      }
    }
    return items.slice(0, 6);
  }, [authProgress, gradeModules]);
  const filteredModules = useMemo(
    () =>
      subjectFilter === "All"
        ? gradeModules
        : gradeModules.filter((m) => m.subject === subjectFilter),
    [gradeModules, subjectFilter],
  );

  const featuredModule = gradeModules[0];

  const initials = (authUser?.name ?? "S")
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="flex min-h-screen flex-col bg-[#0B0C0E] text-[#F4F4F5]">
      {/* Top Bar matching clean Allen structure */}
      <header className="flex items-center justify-between border-b border-white/[0.06] bg-[#111216] px-6 py-3">
        <div className="flex items-center gap-3">
          <span className="text-lg font-extrabold tracking-tight text-white">
            SOCRATES
          </span>
          <span
            className="inline-flex items-center gap-1.5 rounded-full bg-[#1B1D22] px-2.5 py-0.5 text-[11px] text-zinc-300"
            title={
              realtimeConnected
                ? "Realtime SSE session stream active"
                : "Session connected"
            }
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                realtimeConnected
                  ? "animate-pulse bg-emerald-400"
                  : "bg-sky-400"
              }`}
            />
            <span>{realtimeConnected ? "Realtime sync" : "Synced"}</span>
          </span>
        </div>

        <div className="relative flex items-center gap-4">
          <button
            type="button"
            onClick={() => setNotificationsOpen((v) => !v)}
            aria-label="Notifications"
            aria-expanded={notificationsOpen}
            className={`relative flex h-8 w-8 items-center justify-center rounded-full transition-colors ${
              notificationsOpen
                ? "bg-[#0266FF] text-white"
                : "bg-[#1B1D22] text-zinc-400 hover:text-white"
            }`}
          >
            <Bell className="h-4 w-4" />
            {reviewAlerts.some((a) => a.status === "red") && (
              <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-rose-500" />
            )}
          </button>

          {notificationsOpen && (
            <div
              role="region"
              aria-label="Study activity notifications"
              className="animate-screen-enter absolute right-0 top-11 z-40 w-80 rounded-2xl border border-white/10 bg-[#141519] p-3.5 shadow-2xl"
            >
              <div className="mb-2 flex items-center justify-between text-xs">
                <span className="font-semibold text-white">
                  Grade {selectedGrade} Mastery Feed
                </span>
                <button
                  type="button"
                  onClick={() => setNotificationsOpen(false)}
                  className="text-[11px] text-zinc-400 hover:text-white"
                >
                  Close
                </button>
              </div>
              {reviewAlerts.length === 0 ? (
                <p className="rounded-xl bg-[#1A1C21] p-3 text-xs text-zinc-400">
                  Start any Grade {selectedGrade} 3D Lab or Doubt Class to log verified mastery and misconception checks here.
                </p>
              ) : (
                <div className="space-y-1.5">
                  {reviewAlerts.map((alert) => (
                    <button
                      key={alert.id}
                      type="button"
                      onClick={() => {
                        setNotificationsOpen(false);
                        openLabModule(alert.spec);
                      }}
                      className="flex w-full items-center justify-between gap-2 rounded-xl bg-[#1A1C21] px-3 py-2 text-left text-xs transition-colors hover:bg-[#222631]"
                    >
                      <div className="min-w-0">
                        <div className="truncate font-medium text-zinc-100">
                          {alert.nodeLabel}
                        </div>
                        <div className="truncate text-[11px] text-zinc-400">
                          {alert.title}
                        </div>
                      </div>
                      <span
                        className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          alert.status === "green"
                            ? "bg-emerald-500/15 text-emerald-300"
                            : alert.status === "red"
                              ? "bg-rose-500/15 text-rose-300"
                              : "bg-amber-500/15 text-amber-300"
                        }`}
                      >
                        {alert.status === "green"
                          ? "Mastered"
                          : alert.status === "red"
                            ? "Review"
                            : "Partial"}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="flex flex-col items-end leading-tight">
            <span className="text-xs font-semibold text-white">
              Grade {selectedGrade} · NCERT Portion
            </span>
            <button
              type="button"
              onClick={openGradeSelector}
              className="inline-flex items-center gap-0.5 text-[11px] font-medium text-[#3B82F6] hover:text-[#60A5FA]"
            >
              <span>Change grade</span>
              <ChevronRight className="h-3 w-3" />
            </button>
          </div>

          <div className="flex items-center gap-2.5 rounded-full bg-[#1B1D22] py-1 pl-1.5 pr-3">
            {authUser?.avatar_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={authUser.avatar_url}
                alt={authUser.name}
                className="h-7 w-7 rounded-full object-cover"
              />
            ) : (
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#2A3042] text-xs font-bold text-white">
                {initials}
              </span>
            )}
            <span className="hidden text-xs font-medium text-zinc-200 sm:inline">
              {authUser?.name ?? "Student"}
            </span>
            <button
              type="button"
              onClick={signOut}
              title="Sign out"
              aria-label="Sign out"
              className="text-zinc-400 hover:text-white"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </header>

      <div className="flex flex-1">
        {/* Left Navigation Rail */}
        <nav
          aria-label="Primary navigation"
          className="hidden w-52 shrink-0 border-r border-white/[0.06] bg-[#111216] p-3 md:flex md:flex-col md:gap-1"
        >
          <button
            type="button"
            onClick={() => setActiveNavTab("explore")}
            className={`flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors ${
              activeNavTab === "explore"
                ? "bg-[#242B3E] text-white"
                : "text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-200"
            }`}
          >
            <Compass className="h-4 w-4 text-[#60A5FA]" />
            <span>Explore</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveNavTab("doubts")}
            className={`flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors ${
              activeNavTab === "doubts"
                ? "bg-[#242B3E] text-white"
                : "text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-200"
            }`}
          >
            <HelpCircle className="h-4 w-4" />
            <span>Doubts</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveNavTab("labs")}
            className={`flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors ${
              activeNavTab === "labs"
                ? "bg-[#242B3E] text-white"
                : "text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-200"
            }`}
          >
            <FlaskConical className="h-4 w-4" />
            <span>All 3D Labs</span>
          </button>
        </nav>

        {/* Main Content Canvas */}
        <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-7 px-6 py-7">
          {/* Compact Nav Switcher for Narrow / Mobile Viewports */}
          <div className="flex items-center gap-1.5 rounded-xl bg-[#141519] p-1 md:hidden">
            {(
              [
                { id: "explore", label: "Explore" },
                { id: "doubts", label: "Doubts" },
                { id: "labs", label: "All 3D Labs" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveNavTab(tab.id)}
                className={`flex-1 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                  activeNavTab === tab.id
                    ? "bg-[#0266FF] text-white"
                    : "text-zinc-400 hover:text-white"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
          {activeNavTab === "doubts" ? (
            <section className="animate-screen-enter space-y-4">
              <h1 className="text-lg font-bold text-white">
                Socratic Voice Doubts · Grade {selectedGrade}
              </h1>
              <p className="text-sm text-zinc-400">
                Pick any Grade {selectedGrade} chapter below to test your
                conceptual understanding with Socrates and uncover blind spots
                live in 3D.
              </p>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {gradeModules.map((item, idx) => (
                  <div
                    key={item.spec.module_id}
                    style={{ animationDelay: `${idx * 60}ms` }}
                    className="animate-card-enter flex flex-col justify-between rounded-2xl border border-white/[0.07] bg-[#141519] p-5 transition-all hover:border-white/20"
                  >
                    <div>
                      <span className="text-xs font-medium text-[#60A5FA]">
                        {item.subject_tag}
                      </span>
                      <h2 className="mt-1 text-base font-semibold text-white">
                        {item.spec.title}
                      </h2>
                      <p className="mt-1.5 text-xs leading-relaxed text-zinc-400">
                        {item.spec.concept_graph.nodes[0]
                          ?.common_misconceptions[0] ?? item.spec.source_excerpt}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => openLabModule(item.spec)}
                      className="mt-4 inline-flex w-full items-center justify-center rounded-full bg-[#0266FF] px-4 py-2 text-xs font-semibold text-white transition-all hover:bg-[#1D74FF] active:scale-[0.98]"
                    >
                      Start Voice Doubt Check
                    </button>
                  </div>
                ))}
              </div>
            </section>
          ) : (
            <>
              {activeNavTab === "explore" && featuredModule && (
                <section
                  aria-label="Live Studio Spotlight"
                  className="animate-screen-enter relative overflow-hidden rounded-2xl border border-[#0266FF]/25 bg-gradient-to-r from-[#111524] via-[#141720] to-[#11161F] p-5"
                >
                  <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#0266FF]/18 px-2.5 py-0.5 text-[10.5px] font-semibold text-[#60A5FA]">
                          <Sparkles className="h-3 w-3" />
                          Grade {selectedGrade} Interactive 3D Studio
                        </span>
                        <span className="rounded-full bg-white/[0.06] px-2.5 py-0.5 text-[10.5px] font-medium text-zinc-300">
                          Voice Socratic Graph · PBR Three.js · Verified Math
                        </span>
                      </div>
                      <h2 className="text-base font-bold tracking-tight text-white sm:text-lg">
                        Catch physics misconceptions live in 3D — then prove why they break.
                      </h2>
                      <p className="max-w-2xl text-xs leading-relaxed text-zinc-400">
                        Recommended for Grade {selectedGrade}:{" "}
                        <span className="font-medium text-zinc-200">
                          {featuredModule.spec.title}
                        </span>{" "}
                        · {featuredModule.chapter}. Launch the choreographed 60s showcase or upload any textbook photo.
                      </p>
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => setUploadOpen(true)}
                        className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-[#1B1E29] px-4 py-2 text-xs font-semibold text-zinc-100 transition-colors hover:border-white/25 hover:bg-[#232735]"
                      >
                        <Camera className="h-3.5 w-3.5 text-[#60A5FA]" />
                        Photo to 3D Lab
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          openLabModule(featuredModule.spec, {
                            startShowcase: true,
                          })
                        }
                        className="inline-flex items-center gap-1.5 rounded-full bg-[#0266FF] px-4 py-2 text-xs font-semibold text-white shadow-lg shadow-[#0266FF]/20 transition-all hover:bg-[#1D74FF] active:scale-[0.98]"
                      >
                        <Play className="h-3.5 w-3.5 fill-current" />
                        Launch 60s Live Showcase
                      </button>
                    </div>
                  </div>
                </section>
              )}

              {/* Subject Filter Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  {SUBJECT_FILTERS.map((subj) => (
                    <button
                      key={subj}
                      type="button"
                      onClick={() => setSubjectFilter(subj)}
                      className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition-all ${
                        subjectFilter === subj
                          ? "bg-[#0266FF] text-white"
                          : "bg-[#141519] text-zinc-400 hover:bg-[#1C1F26] hover:text-white"
                      }`}
                    >
                      {subj}
                    </button>
                  ))}
                </div>

                <span className="text-xs text-zinc-400">
                  {filteredModules.length} 3D labs ready
                </span>
              </div>

              {/* Interactive 3D Labs Section */}
              <section className="space-y-4">
                <div className="flex items-center justify-between">
                  <h1 className="text-lg font-bold text-white">
                    {activeNavTab === "labs"
                      ? `All Grade ${selectedGrade} 3D Labs`
                      : `Interactive 3D Labs · Grade ${selectedGrade}`}
                  </h1>
                </div>

                {filteredModules.length === 0 ? (
                  <div className="rounded-2xl border border-white/[0.06] bg-[#141519] p-5 text-xs text-zinc-400">
                    No pre-cached 3D lab under {subjectFilter} for Grade{" "}
                    {selectedGrade} — click Photo to 3D or Solve in 3D below to
                    build a simulation immediately.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
                    {filteredModules.map((item, idx) => {
                      const savedNodes = authProgress[item.spec.module_id] ?? {};
                      const greenCount = Object.values(savedNodes).filter(
                        (s) => s === "green",
                      ).length;
                      const totalCount = item.spec.concept_graph.nodes.length;

                      return (
                        <div
                          key={item.spec.module_id}
                          style={{ animationDelay: `${idx * 65}ms` }}
                          className="animate-card-enter group flex flex-col justify-between rounded-2xl border border-white/[0.06] bg-[#141519] p-3.5 transition-all duration-200 hover:-translate-y-0.5 hover:border-white/20"
                        >
                          <div>
                            <ModuleArtPreview
                              moduleId={item.spec.module_id}
                              accentGradient={item.accent_gradient}
                            />
                            <div className="mt-3">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[11px] font-medium text-[#60A5FA]">
                                  {item.subject}
                                </span>
                                {greenCount > 0 && (
                                  <span className="inline-flex items-center gap-1 text-[10.5px] font-medium text-emerald-400">
                                    <CheckCircle2 className="h-3 w-3" />
                                    {greenCount}/{totalCount}
                                  </span>
                                )}
                              </div>
                              <h2 className="mt-0.5 text-[14px] font-semibold leading-snug text-white">
                                {item.spec.title}
                              </h2>
                              <p className="mt-1 text-xs text-zinc-400">
                                {item.chapter} · {item.duration_min} min
                              </p>
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => openLabModule(item.spec)}
                            className="mt-4 w-full rounded-full bg-[#0266FF] px-4 py-2 text-xs font-semibold text-white transition-all hover:bg-[#1D74FF] active:scale-[0.98]"
                          >
                            Open Lab
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>

              {/* Mastery Donut Ring & Doubt Check Section */}
              <MasteryDonutSection
                selectedGrade={selectedGrade}
                gradeModules={gradeModules}
                activeFilter={subjectFilter}
                onSelectSubject={setSubjectFilter}
                onOpenPhotoUpload={() => setUploadOpen(true)}
              />

              {/* Practice / Homework + Textbook-to-Lab Row */}
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {featuredModule && (
                  <section className="flex flex-col justify-between rounded-2xl border border-white/[0.06] bg-[#141519] p-4">
                    <div>
                      <div className="flex items-center justify-between">
                        <span className="inline-block rounded-full bg-white px-2.5 py-0.5 text-[10.5px] font-semibold text-[#111216]">
                          Grade {selectedGrade} Quick Check
                        </span>
                        <button
                          type="button"
                          onClick={() => openLabModule(featuredModule.spec)}
                          className="text-xs font-semibold text-[#3B82F6] hover:text-[#60A5FA]"
                        >
                          Open Studio
                        </button>
                      </div>
                      <h3 className="mt-3 text-sm font-semibold text-white">
                        {featuredModule.spec.prediction_missions[0]?.prompt.slice(
                          0,
                          68,
                        ) ?? featuredModule.spec.title}
                        …
                      </h3>
                    </div>
                    <div className="mt-3 flex items-center justify-between">
                      <p className="text-xs text-zinc-400">
                        {featuredModule.spec.concept_graph.nodes.length} concept
                        nodes · Voice &amp; 3D
                      </p>
                      <button
                        type="button"
                        onClick={() => openLabModule(featuredModule.spec)}
                        aria-label="Start practice"
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#1C2130] text-[#60A5FA] hover:bg-[#0266FF] hover:text-white"
                      >
                        <BookOpen className="h-4 w-4" />
                      </button>
                    </div>
                  </section>
                )}

                <section className="flex items-center justify-between gap-4 rounded-2xl border border-white/[0.06] bg-[#141519] px-5 py-4">
                  <div className="flex items-center gap-3.5">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#1C2130] text-[#60A5FA]">
                      <Upload className="h-4 w-4" />
                    </div>
                    <div>
                      <h2 className="text-sm font-bold text-white">
                        Turn your Grade {selectedGrade} textbook photo into 3D
                      </h2>
                      <p className="text-xs text-zinc-400">
                        Upload any diagram photo or chapter notes to build an
                        animated simulation.
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setUploadOpen(true)}
                    aria-label="Upload textbook or topic"
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#0266FF] text-[#3B82F6] transition-colors hover:bg-[#0266FF] hover:text-white"
                  >
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </section>
              </div>
            </>
          )}
        </main>
      </div>

      <TextbookUploadModal
        open={uploadOpen}
        onClose={() => {
          setUploadOpen(false);
        }}
      />
    </div>
  );
}
