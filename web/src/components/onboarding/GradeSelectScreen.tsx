"use client";

import React from "react";
import {
  ArrowRight,
  Atom,
  Box,
  CheckCircle2,
  Compass,
  LogOut,
  Mic,
  Sparkles,
} from "lucide-react";
import type { GradeLevel } from "@/lib/auth/googleAuth";
import {
  GRADE_CATALOG,
  getModulesForGrade,
  getSyllabusForGrade,
} from "@/lib/curriculum";
import { useStudioStore } from "@/store/useStudioStore";

const GRADE_STYLE: Record<
  GradeLevel,
  {
    tier: string;
    accentText: string;
    accentBg: string;
    dotColor: string;
    glowBorder: string;
    bannerBg: string;
    buttonGradient: string;
  }
> = {
  10: {
    tier: "Boards Foundation",
    accentText: "text-sky-300",
    accentBg: "bg-sky-500/15 border-sky-400/25",
    dotColor: "text-sky-400",
    glowBorder: "hover:border-sky-400/45 hover:shadow-[0_12px_40px_-14px_rgba(56,189,248,0.35)]",
    bannerBg: "from-[#091A32] via-[#0B1526] to-[#121622]",
    buttonGradient:
      "from-[#0266FF] to-[#2563EB] group-hover:from-[#1D74FF] group-hover:to-[#3B82F6]",
  },
  11: {
    tier: "Mechanics & Atoms",
    accentText: "text-teal-300",
    accentBg: "bg-teal-500/15 border-teal-400/25",
    dotColor: "text-teal-400",
    glowBorder: "hover:border-teal-400/45 hover:shadow-[0_12px_40px_-14px_rgba(45,212,191,0.35)]",
    bannerBg: "from-[#06201F] via-[#091822] to-[#121622]",
    buttonGradient:
      "from-[#0D9488] to-[#0284C7] group-hover:from-[#14B8A6] group-hover:to-[#0EA5E9]",
  },
  12: {
    tier: "Optics, Fields & Kinetics",
    accentText: "text-amber-300",
    accentBg: "bg-amber-500/15 border-amber-400/25",
    dotColor: "text-amber-400",
    glowBorder: "hover:border-amber-400/45 hover:shadow-[0_12px_40px_-14px_rgba(245,158,11,0.35)]",
    bannerBg: "from-[#231509] via-[#171422] to-[#121622]",
    buttonGradient:
      "from-[#D97706] to-[#2563EB] group-hover:from-[#F59E0B] group-hover:to-[#3B82F6]",
  },
};

function GradeBannerArt({ grade }: { grade: GradeLevel }) {
  if (grade === 10) {
    return (
      <svg viewBox="0 0 260 110" className="h-full w-full" aria-hidden="true">
        {/* Optical glass slab with Snell's refraction + parallel emergent beam */}
        <rect
          x="52"
          y="38"
          width="156"
          height="42"
          rx="5"
          fill="rgba(56,189,248,0.14)"
          stroke="rgba(125,211,252,0.45)"
          strokeWidth="1.2"
        />
        <line
          x1="112"
          y1="10"
          x2="112"
          y2="100"
          stroke="rgba(148,163,184,0.38)"
          strokeDasharray="3 3"
          strokeWidth="1"
        />
        <line
          x1="136"
          y1="26"
          x2="136"
          y2="104"
          stroke="rgba(148,163,184,0.38)"
          strokeDasharray="3 3"
          strokeWidth="1"
        />
        <polyline
          points="72,10 112,38 136,80 170,104"
          fill="none"
          stroke="#38BDF8"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <polyline
          points="112,38 164,12"
          fill="none"
          stroke="rgba(148,163,184,0.55)"
          strokeWidth="1.3"
        />
        <circle cx="112" cy="38" r="3.5" fill="#F8FAFC" />
        <circle cx="136" cy="80" r="3.5" fill="#34D399" />
      </svg>
    );
  }

  if (grade === 11) {
    return (
      <svg viewBox="0 0 260 110" className="h-full w-full" aria-hidden="true">
        {/* Concentric Bohr orbits & spacecraft/gravitational ellipse */}
        <circle
          cx="130"
          cy="55"
          r="16"
          fill="none"
          stroke="rgba(148,163,184,0.3)"
          strokeWidth="1"
        />
        <circle
          cx="130"
          cy="55"
          r="30"
          fill="none"
          stroke="#2DD4BF"
          strokeOpacity="0.7"
          strokeWidth="1.6"
          className="animate-dash-flow"
        />
        <circle
          cx="130"
          cy="55"
          r="46"
          fill="none"
          stroke="rgba(99,102,241,0.45)"
          strokeDasharray="4 4"
          strokeWidth="1.3"
        />
        <circle cx="130" cy="55" r="7" fill="#A855F7" />
        <circle cx="130" cy="55" r="11" fill="rgba(168,85,247,0.22)" />
        <circle cx="160" cy="55" r="4.5" fill="#2DD4BF" className="animate-float-gentle" />
        <circle cx="94" cy="24" r="3.2" fill="#38BDF8" />
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 260 110" className="h-full w-full" aria-hidden="true">
      {/* Ray optics convex lens + parallel focal beams */}
      <line
        x1="20"
        y1="55"
        x2="240"
        y2="55"
        stroke="rgba(148,163,184,0.35)"
        strokeWidth="1"
      />
      <ellipse
        cx="130"
        cy="55"
        rx="8"
        ry="36"
        fill="rgba(56,189,248,0.2)"
        stroke="#38BDF8"
        strokeOpacity="0.6"
        strokeWidth="1.4"
      />
      <polyline
        points="42,28 130,28 214,76"
        fill="none"
        stroke="#FBBF24"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <polyline
        points="42,28 130,55 214,76"
        fill="none"
        stroke="#34D399"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      <line x1="42" y1="55" x2="42" y2="28" stroke="#10B981" strokeWidth="3" />
      <line x1="214" y1="55" x2="214" y2="76" stroke="#F59E0B" strokeWidth="3" />
      <circle cx="176" cy="55" r="3" fill="#38BDF8" />
    </svg>
  );
}

export function GradeSelectScreen() {
  const authUser = useStudioStore((s) => s.auth_user);
  const selectedGrade = useStudioStore((s) => s.selected_grade);
  const selectGrade = useStudioStore((s) => s.selectGrade);
  const signOut = useStudioStore((s) => s.signOut);

  const userInitial =
    authUser?.name?.trim().charAt(0).toUpperCase() || "S";

  return (
    <div className="relative flex min-h-screen flex-col overflow-hidden bg-[#090B10] text-[#F4F4F5]">
      {/* Subtle Studio Ambient Radial Spotlight & Hairline Backdrop */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0"
        style={{
          background:
            "radial-gradient(ellipse 75% 48% at 50% -6%, rgba(37, 99, 235, 0.16), transparent 65%), radial-gradient(ellipse 45% 35% at 85% 90%, rgba(20, 184, 166, 0.08), transparent 60%)",
        }}
      />

      {/* Crisp Top Navigation */}
      <header className="relative z-10 flex items-center justify-between border-b border-white/[0.06] bg-[#0F1117]/90 px-6 py-3.5 backdrop-blur-md">
        <div className="flex items-center gap-2.5">
          <svg
            viewBox="0 0 32 24"
            aria-hidden="true"
            className="h-5 w-6 text-white"
            fill="currentColor"
          >
            <path d="M2 5.5c4.5-3 10.5-3.8 17.5-3.2 4.8.4 8.5 1.8 10.3 3.7-4.8-1-10.2-.8-16.2.6L2 5.5Zm4.2 5.9c4.6-2 10.6-2.5 18.2-1.8 3.6.3 6.2 1.2 7.2 2.4-4.7-.6-10.4-.2-17.1 1.4l-8.3-2Zm5 5.8c4-1.3 8.8-1.6 14.5-1 2 .2 3.4.8 4.1 1.7-4-.3-8.6.2-13.8 1.5l-4.8-2.2Z" />
          </svg>
          <span className="text-[17px] font-extrabold italic tracking-tight text-white">
            SOCRATES
          </span>
          <span className="hidden rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-0.5 text-[10.5px] font-medium text-zinc-400 sm:inline-flex">
            3D STEM Studio
          </span>
        </div>

        {authUser && (
          <div className="flex items-center gap-2.5">
            <div className="hidden items-center gap-2 rounded-full border border-white/[0.08] bg-[#161922] py-1 pl-1.5 pr-3 sm:flex">
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#0266FF] text-[10.5px] font-bold text-white">
                {userInitial}
              </span>
              <span className="max-w-[200px] truncate text-xs text-zinc-300">
                {authUser.email}
              </span>
            </div>
            <button
              type="button"
              onClick={signOut}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-[#161922] px-3 py-1.5 text-xs font-medium text-zinc-300 transition-colors hover:bg-[#212531] hover:text-white"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign out
            </button>
          </div>
        )}
      </header>

      <main className="animate-screen-enter relative z-10 mx-auto flex w-full max-w-5xl flex-1 flex-col justify-center px-5 py-8 sm:px-6 sm:py-10">
        {/* Hero Header */}
        <div className="mb-8 flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-end">
          <div className="max-w-2xl space-y-2">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#38BDF8]/25 bg-[#0EA5E9]/10 px-3 py-1 text-[11px] font-medium text-[#7DD3FC]">
              <Sparkles className="h-3 w-3" />
              <span>Welcome{authUser ? `, ${authUser.name}` : ""}</span>
            </div>
            <h1 className="bg-gradient-to-r from-white via-white to-zinc-400 bg-clip-text text-3xl font-extrabold tracking-tight text-transparent sm:text-4xl">
              Choose your grade focus
            </h1>
            <p className="text-sm leading-relaxed text-zinc-400">
              Select Grade 10, Grade 11, or Grade 12 to tailor your NCERT/CBSE 3D
              labs, chapter syllabus portion, equations, and Socratic voice
              checks.
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-2 rounded-xl border border-white/[0.07] bg-[#12151D]/90 px-3.5 py-2 text-[11.5px] text-zinc-300">
            <Box className="h-4 w-4 text-[#38BDF8]" />
            <span>12 Interactive Three.js Labs</span>
          </div>
        </div>

        {/* 3 Visual Curriculum Grade Cards */}
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-3">
          {GRADE_CATALOG.map((item, idx) => {
            const isCurrent = selectedGrade === item.grade;
            const style = GRADE_STYLE[item.grade];
            const labCount = getModulesForGrade(item.grade).length;
            const chapterCount = getSyllabusForGrade(item.grade).length;

            return (
              <button
                key={item.grade}
                type="button"
                onClick={() => selectGrade(item.grade)}
                style={{ animationDelay: `${idx * 80}ms` }}
                className={`animate-card-enter group relative flex flex-col justify-between overflow-hidden rounded-2xl border text-left transition-all duration-300 hover:-translate-y-1 ${style.glowBorder} ${
                  isCurrent
                    ? "border-[#0266FF] bg-[#141925] shadow-[0_0_0_1px_rgba(2,102,255,0.45)]"
                    : "border-white/[0.09] bg-[#12141B]/95 hover:bg-[#171A23]"
                }`}
              >
                {/* Illustrated Interactive Diagram Header */}
                <div
                  className={`relative h-32 w-full overflow-hidden border-b border-white/[0.06] bg-gradient-to-br ${style.bannerBg} p-3`}
                >
                  <GradeBannerArt grade={item.grade} />
                  <div className="absolute left-3 top-3 flex items-center gap-1.5">
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-[10.5px] font-semibold backdrop-blur-sm ${style.accentBg} ${style.accentText}`}
                    >
                      {style.tier}
                    </span>
                  </div>
                  <div className="absolute right-3 top-3 rounded-full bg-black/45 px-2 py-0.5 text-[10px] font-medium text-zinc-300 backdrop-blur-sm">
                    {labCount} Labs · {chapterCount} Units
                  </div>
                </div>

                {/* Card Body */}
                <div className="flex flex-1 flex-col justify-between p-5">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="text-xl font-bold tracking-tight text-white">
                        {item.title}
                      </h2>
                      <ArrowRight className="h-4 w-4 text-zinc-500 transition-transform duration-200 group-hover:translate-x-1 group-hover:text-white" />
                    </div>
                    <p className={`mt-0.5 text-[11.5px] font-medium ${style.accentText}`}>
                      {item.board_label}
                    </p>
                    <p className="mt-2 text-xs leading-relaxed text-zinc-400">
                      {item.subtitle}
                    </p>

                    <ul className="mt-4 space-y-2 border-t border-white/[0.06] pt-3.5 text-xs text-zinc-300">
                      {item.focus_topics.map((topic) => (
                        <li key={topic} className="flex items-start gap-2">
                          <CheckCircle2
                            className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${style.dotColor}`}
                          />
                          <span className="leading-snug">{topic}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="mt-5">
                    <span
                      className={`inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r px-4 py-2.5 text-xs font-semibold text-white shadow-md transition-all ${style.buttonGradient}`}
                    >
                      <span>Select {item.title}</span>
                      <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                    </span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Bottom Studio Capability Strip */}
        <div className="mt-7 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="flex items-center gap-2.5 rounded-xl border border-white/[0.06] bg-[#111319]/80 px-3.5 py-2.5 text-xs text-zinc-400">
            <Compass className="h-4 w-4 shrink-0 text-sky-400" />
            <span>Book-accurate 3D optics, circuits & fields</span>
          </div>
          <div className="flex items-center gap-2.5 rounded-xl border border-white/[0.06] bg-[#111319]/80 px-3.5 py-2.5 text-xs text-zinc-400">
            <Mic className="h-4 w-4 shrink-0 text-teal-400" />
            <span>Push-to-Talk & Realtime Socratic voice checks</span>
          </div>
          <div className="flex items-center gap-2.5 rounded-xl border border-white/[0.06] bg-[#111319]/80 px-3.5 py-2.5 text-xs text-zinc-400">
            <Atom className="h-4 w-4 shrink-0 text-amber-400" />
            <span>Snap any textbook diagram to launch a 3D lab</span>
          </div>
        </div>
      </main>
    </div>
  );
}
