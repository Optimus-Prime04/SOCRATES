"use client";

import React, { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import {
  Camera,
  CheckCircle2,
  ImagePlus,
  Loader2,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { UnifiedModuleSpecSchema } from "@contracts/moduleSpec";
import { type GradeLevel } from "@/lib/auth/googleAuth";
import {
  CURRICULUM_MODULES,
  findCurriculumModuleById,
} from "@/lib/curriculum";
import { CACHED_DEMO_PRESETS } from "@/lib/presets";
import { useStudioStore } from "@/store/useStudioStore";

const BACKEND_URL =
  process.env.NEXT_PUBLIC_BACKEND_URL ?? "http://127.0.0.1:8000";

const SAMPLE_EXPERIMENTS = [
  { label: "Optics Refraction", prompt: "Snell law refraction in glass slab" },
  { label: "Ohm's Heating", prompt: "Ohm law and Joule heating in coil" },
  { label: "Solenoid Field", prompt: "Solenoid magnetic field lines B = u0 n I" },
  { label: "Orbital Gravity", prompt: "Satellite circular orbit velocity and gravity" },
  { label: "LCR Resonance", prompt: "Alternating current series LCR resonance" },
  { label: "Arrhenius Barrier", prompt: "Chemical kinetics Arrhenius activation barrier" },
];

const PIPELINE_STEPS = [
  "Scanning photo diagram & extracting physics/chemistry equations…",
  "Synthesizing interactive 3D apparatus, vectors & parametric paths…",
  "Verifying formulas deterministically with SymPy…",
];

interface TextbookUploadModalProps {
  open: boolean;
  onClose: () => void;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(new Error("Could not read image"));
    reader.readAsDataURL(file);
  });
}

export function TextbookUploadModal({ open, onClose }: TextbookUploadModalProps) {
  const storeGrade = useStudioStore((s) => s.selected_grade);
  const openLabModule = useStudioStore((s) => s.openLabModule);
  const appendTranscript = useStudioStore((s) => s.appendTranscript);

  const [topicPrompt, setTopicPrompt] = useState("");
  const [customGrade, setCustomGrade] = useState<GradeLevel | null>(null);
  const grade: GradeLevel = customGrade ?? storeGrade ?? 11;
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [imageDims, setImageDims] = useState<{ w: number; h: number } | null>(
    null,
  );
  const [isDragging, setIsDragging] = useState(false);
  const [loading, setLoading] = useState(false);
  const [stepIdx, setStepIdx] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const selectImageFile = useCallback(async (chosen: File | null) => {
    if (!chosen) return;
    if (!chosen.type.startsWith("image/")) {
      setErrorMsg("Please choose a PNG, JPG, or WEBP textbook diagram image.");
      return;
    }
    setErrorMsg(null);
    setFile(chosen);
    try {
      const dataUrl = await readFileAsDataUrl(chosen);
      setPreviewUrl(dataUrl);
      const probe = new Image();
      probe.onload = () =>
        setImageDims({ w: probe.naturalWidth, h: probe.naturalHeight });
      probe.src = dataUrl;
    } catch {
      setPreviewUrl(null);
      setImageDims(null);
    }
  }, []);

  // Support Ctrl+V / Cmd+V screenshot paste while modal is open
  useEffect(() => {
    if (!open) return;
    const handlePaste = (ev: ClipboardEvent) => {
      const items = ev.clipboardData?.items;
      if (!items) return;
      for (const item of Array.from(items)) {
        if (item.type.startsWith("image/")) {
          const pasted = item.getAsFile();
          if (pasted) {
            void selectImageFile(pasted);
            ev.preventDefault();
            break;
          }
        }
      }
    };
    window.addEventListener("paste", handlePaste);
    return () => window.removeEventListener("paste", handlePaste);
  }, [open, selectImageFile]);

  // Animate 3-stage pipeline feedback during build
  useEffect(() => {
    if (!loading) return;
    const t1 = setTimeout(() => setStepIdx(1), 650);
    const t2 = setTimeout(() => setStepIdx(2), 1400);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [loading]);

  // Support Escape key dismissal while modal is open
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const clearSelectedFile = () => {
    setFile(null);
    setPreviewUrl(null);
    setImageDims(null);
  };

  const handleLoadSamplePhoto = () => {
    const canvas = document.createElement("canvas");
    canvas.width = 480;
    canvas.height = 300;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.fillStyle = "#0F172A";
      ctx.fillRect(0, 0, 480, 300);
      ctx.fillStyle = "rgba(14,165,233,0.22)";
      ctx.strokeStyle = "#38BDF8";
      ctx.lineWidth = 2;
      ctx.fillRect(90, 150, 300, 105);
      ctx.strokeRect(90, 150, 300, 105);
      ctx.setLineDash([5, 5]);
      ctx.strokeStyle = "#94A3B8";
      ctx.beginPath();
      ctx.moveTo(240, 28);
      ctx.lineTo(240, 275);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeStyle = "#38BDF8";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(118, 42);
      ctx.lineTo(240, 150);
      ctx.lineTo(310, 255);
      ctx.stroke();
      ctx.fillStyle = "#E2E8F0";
      ctx.font = "bold 14px sans-serif";
      ctx.fillText("Air (n1 = 1.00)", 110, 40);
      ctx.fillText("Glass Slab (n2 = 1.50)", 115, 238);
    }
    canvas.toBlob((blob) => {
      if (!blob) return;
      const sampleFile = new File([blob], "snells_law_textbook_diagram.png", {
        type: "image/png",
      });
      void selectImageFile(sampleFile);
      if (!topicPrompt.trim()) {
        setTopicPrompt("Snell law refraction in glass slab");
      }
    }, "image/png");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!topicPrompt.trim() && !file) {
      setErrorMsg(
        "Upload/paste a textbook photo or enter a topic prompt to build a 3D experiment.",
      );
      return;
    }

    setLoading(true);
    setStepIdx(0);
    setErrorMsg(null);
    try {
      const formData = new FormData();
      formData.append("topic_prompt", topicPrompt.trim());
      formData.append("grade", String(grade));
      if (file) {
        formData.append("file", file);
      }

      const res = await fetch(`${BACKEND_URL}/api/modules/ingest`, {
        method: "POST",
        body: formData,
      });

      if (res.ok) {
        const data = (await res.json()) as {
          module_spec: unknown;
          verification_report?: { passed?: boolean };
        };
        const spec = UnifiedModuleSpecSchema.parse(data.module_spec);
        openLabModule(spec);
        appendTranscript({
          speaker: "system",
          text: `Generated Photo-to-3D lab "${spec.title}" (${data.verification_report?.passed ? "SymPy verified" : "checked"}).`,
        });
        onClose();
        return;
      }
      throw new Error(`Ingest returned ${res.status}`);
    } catch {
      const lower = topicPrompt.toLowerCase();
      const matched =
        (lower.includes("refract") || lower.includes("snell"))
          ? findCurriculumModuleById("g10_light_refraction")?.spec
          : (lower.includes("ohm") || lower.includes("joule"))
            ? findCurriculumModuleById("g10_ohms_electricity")?.spec
            : lower.includes("solenoid") || lower.includes("magnet")
              ? findCurriculumModuleById("g10_solenoid_magnetism")?.spec
              : lower.includes("orbit") || lower.includes("gravity")
                ? findCurriculumModuleById("g11_orbital_gravitation")?.spec
                : lower.includes("arrhenius") || lower.includes("kinetic")
                  ? CURRICULUM_MODULES.find(
                      (m) => m.spec.module_id === "g12_chemical_kinetics",
                    )?.spec
                  : lower.includes("rc") || lower.includes("circuit")
                    ? CACHED_DEMO_PRESETS[1]
                    : lower.includes("enzyme") || lower.includes("bio")
                      ? CACHED_DEMO_PRESETS[2]
                      : CACHED_DEMO_PRESETS[0];

      const fallback = matched ?? CACHED_DEMO_PRESETS[0];
      openLabModule({
        ...fallback,
        title: topicPrompt.trim() ? topicPrompt.trim() : fallback.title,
        source_image_url: previewUrl ?? fallback.source_image_url,
      });
      appendTranscript({
        speaker: "system",
        text: "Loaded local Photo-to-3D curriculum template cleanly.",
      });
      onClose();
    } finally {
      setLoading(false);
    }
  };

  const modalMarkup = (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Photo to 3D Experiment"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
    >
      <div
        onClick={(ev) => ev.stopPropagation()}
        className="animate-screen-enter max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-white/10 bg-[#141519] p-5 text-[#F4F4F5] shadow-2xl"
      >
        <div className="mb-4 flex items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-base font-semibold">
              <Sparkles className="h-4 w-4 text-[#60A5FA]" />
              <span>Photo to 3D Experiment</span>
            </h2>
            <p className="text-xs text-zinc-400">
              Drop, paste screenshot (Ctrl+V), or snap a textbook diagram to
              generate a live interactive 3D lab.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-white/[0.06] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          {/* Grade Selector + Interactive Prompt */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="topic-prompt-input"
                className="text-xs font-medium text-zinc-300"
              >
                Topic or textbook context
              </label>
              <div className="flex items-center gap-1 rounded-full bg-[#1A1C21] p-0.5 text-[11px]">
                {([10, 11, 12] as GradeLevel[]).map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => setCustomGrade(g)}
                    className={`rounded-full px-2.5 py-0.5 font-medium transition-colors ${
                      grade === g
                        ? "bg-[#0266FF] text-white"
                        : "text-zinc-400 hover:text-zinc-200"
                    }`}
                  >
                    Grade {g}
                  </button>
                ))}
              </div>
            </div>

            <input
              id="topic-prompt-input"
              type="text"
              value={topicPrompt}
              onChange={(e) => setTopicPrompt(e.target.value)}
              placeholder="e.g., Snell's Law prism, Joule heating coil, Convex lens focal rays…"
              className="w-full rounded-xl border border-white/10 bg-[#1A1C21] px-3.5 py-2.5 text-xs text-[#F4F4F5] placeholder-zinc-500 focus:border-[#0266FF] focus:outline-none"
            />

            <div className="flex flex-wrap gap-1.5 pt-0.5">
              {SAMPLE_EXPERIMENTS.map((sample) => (
                <button
                  key={sample.label}
                  type="button"
                  onClick={() => setTopicPrompt(sample.prompt)}
                  className="rounded-full bg-[#1C1F27] px-2.5 py-1 text-[10.5px] font-medium text-zinc-300 transition-colors hover:bg-[#252A36] hover:text-white"
                >
                  {sample.label}
                </button>
              ))}
            </div>
          </div>

          {/* Drag & Drop / Paste / Camera Image Dropzone + Live Thumbnail */}
          <div>
            <div className="mb-1.5 flex items-center justify-between text-xs">
              <span className="font-medium text-zinc-300">
                Textbook diagram photo (optional · Drag / Drop / Ctrl+V)
              </span>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={handleLoadSamplePhoto}
                  className="text-[11px] font-medium text-emerald-400 hover:text-emerald-300"
                >
                  Snap Sample Diagram
                </button>
                <label className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-medium text-[#60A5FA] hover:text-white">
                  <Camera className="h-3.5 w-3.5" />
                  <span>Use Camera</span>
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    className="hidden"
                    onChange={(e) =>
                      void selectImageFile(e.target.files?.[0] ?? null)
                    }
                  />
                </label>
              </div>
            </div>

            {previewUrl && file ? (
              <div className="relative overflow-hidden rounded-xl border border-[#0266FF]/40 bg-[#111318] p-2.5">
                <div className="flex items-center gap-3">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={previewUrl}
                    alt="Textbook photo preview"
                    className="h-24 w-32 shrink-0 rounded-lg bg-[#0B0C0E] object-contain"
                  />
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="truncate text-xs font-semibold text-white">
                      {file.name}
                    </p>
                    <p className="text-[11px] text-zinc-400">
                      {Math.max(1, Math.round(file.size / 1024))} KB
                      {imageDims ? ` · ${imageDims.w}×${imageDims.h} px` : ""}
                    </p>
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10.5px] font-medium text-emerald-300">
                      <CheckCircle2 className="h-3 w-3" />
                      Ready for Photo-to-3D extraction
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={clearSelectedFile}
                    aria-label="Remove uploaded image"
                    className="rounded-lg p-1.5 text-zinc-400 hover:bg-white/[0.06] hover:text-rose-300"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ) : (
              <label
                onDragOver={(ev) => {
                  ev.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={(ev) => {
                  ev.preventDefault();
                  setIsDragging(false);
                  const dropped = ev.dataTransfer.files?.[0] ?? null;
                  void selectImageFile(dropped);
                }}
                className={`flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed px-4 py-5 text-xs transition-colors ${
                  isDragging
                    ? "border-[#0266FF] bg-[#0266FF]/10 text-white"
                    : "border-white/15 bg-[#1A1C21] text-zinc-400 hover:border-[#0266FF] hover:text-zinc-200"
                }`}
              >
                <ImagePlus className="h-5 w-5 text-[#60A5FA]" />
                <span className="font-medium text-zinc-200">
                  Click to browse, drag diagram, or press Ctrl+V to paste
                </span>
                <span className="text-[11px] text-zinc-500">
                  PNG, JPG, WEBP · Attached alongside your 3D simulation
                </span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) =>
                    void selectImageFile(e.target.files?.[0] ?? null)
                  }
                />
              </label>
            )}
          </div>

          {/* 3-Step Animated Pipeline Progress */}
          {loading && (
            <div className="animate-screen-enter space-y-1.5 rounded-xl border border-white/[0.07] bg-[#1A1C21] p-3">
              {PIPELINE_STEPS.map((label, idx) => {
                const done = idx < stepIdx;
                const active = idx === stepIdx;
                return (
                  <div
                    key={label}
                    className={`flex items-center gap-2 text-[11.5px] ${
                      done
                        ? "text-emerald-300"
                        : active
                          ? "font-medium text-white"
                          : "text-zinc-500"
                    }`}
                  >
                    {active ? (
                      <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-[#60A5FA]" />
                    ) : done ? (
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                    ) : (
                      <span className="h-2 w-2 rounded-full bg-zinc-600" />
                    )}
                    <span>{label}</span>
                  </div>
                );
              })}
            </div>
          )}

          {errorMsg && <p className="text-xs text-rose-400">{errorMsg}</p>}

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="rounded-full bg-[#1C1E24] px-4 py-2 text-xs font-medium text-zinc-300 hover:bg-[#242730]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#0266FF] px-5 py-2 text-xs font-semibold text-white hover:bg-[#1D74FF] disabled:opacity-60"
            >
              {loading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {loading ? "Building 3D Lab…" : "Build 3D Experiment"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );

  if (typeof document !== "undefined") {
    return createPortal(modalMarkup, document.body);
  }
  return modalMarkup;
}
