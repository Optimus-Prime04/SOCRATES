"use client";

import React, { useMemo, useState } from "react";
import {
  Camera,
  HelpCircle,
  Loader2,
  Mic,
  Sparkles,
} from "lucide-react";
import { UnifiedModuleSpecSchema } from "@contracts/moduleSpec";
import { getBackendUrl, type GradeLevel } from "@/lib/auth/googleAuth";
import type {
  CurriculumSubjectFilter,
  GradeModuleCard,
} from "@/lib/curriculum";
import { CURRICULUM_MODULES } from "@/lib/curriculum";
import { runSocratesTurn } from "@/lib/voice/socratesEngine";
import { useStudioStore } from "@/store/useStudioStore";

interface MasteryDonutSectionProps {
  selectedGrade: GradeLevel;
  gradeModules: GradeModuleCard[];
  activeFilter: CurriculumSubjectFilter;
  onSelectSubject: (subject: CurriculumSubjectFilter) => void;
  onOpenPhotoUpload: () => void;
}

export function MasteryDonutSection({
  selectedGrade,
  gradeModules,
  activeFilter,
  onSelectSubject,
  onOpenPhotoUpload,
}: MasteryDonutSectionProps) {
  const authProgress = useStudioStore((s) => s.auth_progress);
  const openLabModule = useStudioStore((s) => s.openLabModule);

  const [doubtQuery, setDoubtQuery] = useState("");
  const [solvingDoubt, setSolvingDoubt] = useState(false);

  const stats = useMemo(() => {
    let green = 0;
    let amber = 0;
    let red = 0;
    let untested = 0;
    const bySubject: Record<
      "Physics" | "Chemistry" | "Biology",
      { total: number; green: number; labCount: number }
    > = {
      Physics: { total: 0, green: 0, labCount: 0 },
      Chemistry: { total: 0, green: 0, labCount: 0 },
      Biology: { total: 0, green: 0, labCount: 0 },
    };

    for (const card of gradeModules) {
      const saved = authProgress[card.spec.module_id] ?? {};
      const subj =
        card.subject === "Chemistry"
          ? "Chemistry"
          : card.subject === "Biology"
            ? "Biology"
            : "Physics";
      bySubject[subj].labCount += 1;

      for (const node of card.spec.concept_graph.nodes) {
        const status = saved[node.id] ?? node.status;
        bySubject[subj].total += 1;
        if (status === "green") {
          green += 1;
          bySubject[subj].green += 1;
        } else if (status === "amber") {
          amber += 1;
        } else if (status === "red") {
          red += 1;
        } else {
          untested += 1;
        }
      }
    }

    const total = Math.max(1, green + amber + red + untested);
    const masteryPct = Math.round((green / total) * 100);
    return { green, amber, red, untested, total, masteryPct, bySubject };
  }, [authProgress, gradeModules]);

  // SVG Donut Geometry (r = 46 -> circumference ~ 289.03)
  const radius = 46;
  const circumference = 2 * Math.PI * radius;
  const greenLen = (stats.green / stats.total) * circumference;
  const amberLen = (stats.amber / stats.total) * circumference;
  const redLen = (stats.red / stats.total) * circumference;

  const doubtCards = useMemo(() => {
    const physicsLab =
      gradeModules.find((m) => m.subject === "Physics") ?? gradeModules[0];
    const secondaryLab =
      gradeModules.find((m) => m.subject !== "Physics") ??
      gradeModules[1] ??
      gradeModules[0];
    return [physicsLab, secondaryLab].filter(Boolean);
  }, [gradeModules]);

  const quickDoubtExamples = useMemo(
    () =>
      selectedGrade === 10
        ? [
            "Why does diamond bend light more than glass?",
            "Why does doubling voltage quadruple coil heat?",
          ]
        : selectedGrade === 11
          ? [
              "Do satellites in higher orbits move slower?",
              "Does doubling spring amplitude shorten period T?",
            ]
          : [
              "How do XL and XC cancel at LCR resonance?",
              "Why do catalysts speed reactions exponentially?",
            ],
    [selectedGrade],
  );

  const matchLocalModuleForDoubt = (query: string) => {
    const q = query.toLowerCase();
    const matchers: Array<[string[], string]> = [
      [["refract", "snell", "glass", "diamond", "light", "prism"], "g10_light_refraction"],
      [["ohm", "volt", "heat", "coil", "joule", "watt"], "g10_ohms_electricity"],
      [["solenoid", "magnet", "flux", "coil turns"], "g10_solenoid_magnetism"],
      [["enzyme", "substrate", "km", "vmax", "catalys"], "g10_life_processes_enzyme"],
      [["orbit", "satellite", "gravity", "escape"], "g11_orbital_gravitation"],
      [["bohr", "atom", "shell", "electron"], "g11_bohr_atomic_model"],
      [["spring", "harmonic", "oscillat", "amplitude"], "g11_harmonic_oscillator"],
      [["lcr", "resonance", "impedance", "reactance", "induct"], "g12_ac_lcr_resonance"],
      [["lens", "focal", "magnification", "convex"], "g12_ray_optics_lens"],
      [["arrhenius", "activation", "catalyst", "kinetics", "rate"], "g12_chemical_kinetics"],
    ];
    for (const [keys, modId] of matchers) {
      if (keys.some((k) => q.includes(k))) {
        const found =
          gradeModules.find((m) => m.spec.module_id === modId) ??
          CURRICULUM_MODULES.find((m) => m.spec.module_id === modId);
        if (found) return found.spec;
      }
    }
    return gradeModules[0]?.spec ?? CURRICULUM_MODULES[0].spec;
  };

  const handleSolveDoubt = async (e: React.FormEvent, explicitText?: string) => {
    e.preventDefault();
    const cleaned = (explicitText ?? doubtQuery).trim();
    if (!cleaned) return;
    setSolvingDoubt(true);
    try {
      const res = await fetch(`${getBackendUrl()}/api/modules/ingest-json`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          topic_prompt: cleaned,
          grade: selectedGrade,
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as { module_spec?: unknown };
        const parsed = UnifiedModuleSpecSchema.safeParse(data.module_spec);
        if (parsed.success) {
          openLabModule(parsed.data);
          void runSocratesTurn(cleaned);
          return;
        }
      }
    } catch {
      // Fallback below
    } finally {
      setSolvingDoubt(false);
    }
    const matchedSpec = matchLocalModuleForDoubt(cleaned);
    openLabModule(matchedSpec);
    void runSocratesTurn(cleaned);
  };

  const subjectRows: Array<{
    key: "Physics" | "Chemistry" | "Biology";
    color: string;
  }> = [
    { key: "Physics", color: "#3B82F6" },
    { key: "Chemistry", color: "#14B8A6" },
    { key: "Biology", color: "#10B981" },
  ];

  return (
    <section
      aria-label="Mastery Donut and Doubt Clinic"
      className="space-y-3"
    >
      <div className="flex items-center justify-between">
        <h2 className="text-base font-bold text-white">
          Mastery Donut &amp; Doubt Check · Grade {selectedGrade}
        </h2>
        <span className="text-xs text-zinc-400">
          {stats.green} of {stats.total} concepts verified
        </span>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[0.9fr_1.4fr]">
        {/* Concept Mastery Donut Ring Card */}
        <div className="flex flex-col justify-between gap-4 rounded-2xl border border-white/[0.06] bg-[#141519] p-5">
          <div className="flex flex-col items-center gap-4 sm:flex-row">
            <div className="relative flex shrink-0 items-center justify-center">
            <svg
              viewBox="0 0 120 120"
              className="h-32 w-32 -rotate-90"
              role="img"
              aria-label={`Grade ${selectedGrade} mastery ${stats.masteryPct}%`}
            >
              {/* Untested track */}
              <circle
                cx="60"
                cy="60"
                r={radius}
                fill="none"
                stroke="#22252E"
                strokeWidth="12"
              />
              {/* Green Mastered Arc */}
              {greenLen > 0 && (
                <circle
                  cx="60"
                  cy="60"
                  r={radius}
                  fill="none"
                  stroke="#10B981"
                  strokeWidth="12"
                  strokeLinecap="round"
                  strokeDasharray={`${greenLen} ${circumference}`}
                  strokeDashoffset={0}
                  className="transition-all duration-700"
                />
              )}
              {/* Amber Partial Arc */}
              {amberLen > 0 && (
                <circle
                  cx="60"
                  cy="60"
                  r={radius}
                  fill="none"
                  stroke="#F59E0B"
                  strokeWidth="12"
                  strokeLinecap="round"
                  strokeDasharray={`${amberLen} ${circumference}`}
                  strokeDashoffset={-greenLen}
                  className="transition-all duration-700"
                />
              )}
              {/* Rose Misconception Arc */}
              {redLen > 0 && (
                <circle
                  cx="60"
                  cy="60"
                  r={radius}
                  fill="none"
                  stroke="#F43F5E"
                  strokeWidth="12"
                  strokeLinecap="round"
                  strokeDasharray={`${redLen} ${circumference}`}
                  strokeDashoffset={-(greenLen + amberLen)}
                  className="transition-all duration-700"
                />
              )}
            </svg>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
              <span className="text-xl font-bold tabular-nums text-white">
                {stats.masteryPct}%
              </span>
              <span className="text-[10.5px] font-medium text-zinc-400">
                Mastered
              </span>
            </div>
          </div>

          <div className="flex flex-1 flex-col gap-2.5">
            {subjectRows.map(({ key, color }) => {
              const info = stats.bySubject[key];
              const pct =
                info.total > 0 ? Math.round((info.green / info.total) * 100) : 0;
              const isSelected = activeFilter === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => onSelectSubject(isSelected ? "All" : key)}
                  className={`flex flex-col gap-1 rounded-xl px-3 py-2 text-left transition-colors ${
                    isSelected
                      ? "bg-[#1D2433] ring-1 ring-[#0266FF]"
                      : "bg-[#1A1C21] hover:bg-[#20232A]"
                  }`}
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="flex items-center gap-2 font-medium text-zinc-200">
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: color }}
                      />
                      {key}
                    </span>
                    <span className="tabular-nums text-[11px] text-zinc-400">
                      {info.labCount} labs · {pct}%
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.06]">
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{
                        width: `${pct}%`,
                        backgroundColor: color,
                      }}
                    />
                  </div>
                </button>
              );
            })}
          </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] pt-3 text-[11px] text-zinc-400">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#10B981]" />
              Verified ({stats.green})
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#F59E0B]" />
              Partial ({stats.amber})
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#F43F5E]" />
              Review ({stats.red})
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#22252E]" />
              Remaining ({stats.untested})
            </span>
          </div>
        </div>

        {/* Live Doubt Clinic + Photo-to-3D Quick Solve */}
        <div className="flex flex-col justify-between gap-3 rounded-2xl border border-white/[0.06] bg-[#141519] p-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {doubtCards.map((card) => (
              <div
                key={`doubt-${card.spec.module_id}`}
                className="flex flex-col justify-between rounded-xl bg-[#1A1C21] p-3.5"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#60A5FA]">
                      <HelpCircle className="h-3.5 w-3.5" />
                      Doubt Class · {card.subject}
                    </span>
                    <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
                  </div>
                  <h3 className="mt-1.5 text-[13px] font-semibold text-white">
                    {card.spec.title}
                  </h3>
                  <p className="mt-1 line-clamp-2 text-[11.5px] leading-snug text-zinc-400">
                    {card.spec.concept_graph.nodes[0]
                      ?.common_misconceptions[0] ?? card.chapter}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => openLabModule(card.spec)}
                  className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-full bg-[#0266FF] px-3 py-1.5 text-xs font-semibold text-white transition-all hover:bg-[#1D74FF] active:scale-[0.98]"
                >
                  <Mic className="h-3.5 w-3.5" />
                  Join Voice Doubt Check
                </button>
              </div>
            ))}
          </div>

          <form
            onSubmit={(e) => void handleSolveDoubt(e)}
            className="flex flex-wrap items-center gap-2 rounded-xl border border-white/[0.06] bg-[#1A1C21] p-2"
          >
            <input
              type="text"
              value={doubtQuery}
              onChange={(e) => setDoubtQuery(e.target.value)}
              placeholder={`Ask a Grade ${selectedGrade} doubt (e.g. Refraction in glass slab, LCR resonance)…`}
              className="min-w-[180px] flex-1 bg-transparent px-2.5 py-1.5 text-xs text-white placeholder-zinc-500 focus:outline-none"
            />
            <button
              type="button"
              onClick={onOpenPhotoUpload}
              title="Photo to 3D experiment"
              className="inline-flex items-center gap-1.5 rounded-full bg-[#242834] px-3 py-1.5 text-xs font-medium text-zinc-200 transition-colors hover:bg-[#2F3545] hover:text-white"
            >
              <Camera className="h-3.5 w-3.5 text-[#60A5FA]" />
              <span>Photo to 3D</span>
            </button>
            <button
              type="submit"
              disabled={solvingDoubt}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#0266FF] px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#1D74FF] disabled:opacity-60"
            >
              {solvingDoubt ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Sparkles className="h-3.5 w-3.5" />
              )}
              <span>Solve in 3D</span>
            </button>
          </form>

          <div className="flex flex-wrap items-center gap-1.5">
            {quickDoubtExamples.map((q) => (
              <button
                key={q}
                type="button"
                onClick={(e) => {
                  setDoubtQuery(q);
                  void handleSolveDoubt(e, q);
                }}
                className="rounded-full bg-[#1B1E27] px-2.5 py-1 text-[11px] text-zinc-300 transition-colors hover:bg-[#242836] hover:text-white"
              >
                {q}
              </button>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
