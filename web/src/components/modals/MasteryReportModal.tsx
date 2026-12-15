"use client";

import React, { useMemo, useState } from "react";
import {
  Award,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  Download,
  FileCode2,
  X,
} from "lucide-react";
import {
  buildMasteryReport,
  formatMasteryReportMarkdown,
} from "@/lib/report/masteryReport";
import { useStudioStore } from "@/store/useStudioStore";

interface MasteryReportModalProps {
  open: boolean;
  onClose: () => void;
}

export function MasteryReportModal({ open, onClose }: MasteryReportModalProps) {
  const moduleSpec = useStudioStore((s) => s.module_spec);
  const labParams = useStudioStore((s) => s.lab_params);
  const authUser = useStudioStore((s) => s.auth_user);
  const selectedGrade = useStudioStore((s) => s.selected_grade);
  const toolAuditLog = useStudioStore((s) => s.tool_audit_log);
  const transcript = useStudioStore((s) => s.transcript);

  const [copiedMd, setCopiedMd] = useState(false);

  const report = useMemo(
    () =>
      buildMasteryReport({
        moduleSpec,
        labParams,
        studentName: authUser?.name,
        gradeLevel: selectedGrade,
        toolAuditLog,
        transcript,
      }),
    [authUser?.name, labParams, moduleSpec, selectedGrade, toolAuditLog, transcript],
  );

  if (!open) return null;

  const markdown = formatMasteryReportMarkdown(report);
  const radius = 38;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset =
    circumference - (report.readiness_pct / 100) * circumference;

  const handleCopyMarkdown = () => {
    void navigator.clipboard?.writeText(markdown);
    setCopiedMd(true);
    setTimeout(() => setCopiedMd(false), 1800);
  };

  const triggerDownload = (filename: string, content: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Socratic Mastery Proof Report"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="animate-screen-enter flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-white/12 bg-[#141519] text-[#F4F4F5] shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/[0.07] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-300">
              <Award className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-white">
                Socratic Mastery Proof Report
              </h2>
              <p className="text-[11px] text-zinc-400">
                {report.title} · Grade {report.grade_level} ·{" "}
                {report.verified_tool_count} validated 3D/graph dispatches
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close mastery report"
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-white/[0.06] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {/* Score + Counts Banner */}
          <div className="flex flex-col items-center justify-between gap-4 rounded-2xl border border-white/[0.07] bg-[#1A1C21] p-4 sm:flex-row">
            <div className="flex items-center gap-4">
              <div className="relative flex h-24 w-24 shrink-0 items-center justify-center">
                <svg viewBox="0 0 96 96" className="h-24 w-24 -rotate-90">
                  <circle
                    cx="48"
                    cy="48"
                    r={radius}
                    fill="none"
                    stroke="#242731"
                    strokeWidth="9"
                  />
                  <circle
                    cx="48"
                    cy="48"
                    r={radius}
                    fill="none"
                    stroke={report.readiness_pct >= 75 ? "#10B981" : "#3B82F6"}
                    strokeWidth="9"
                    strokeLinecap="round"
                    strokeDasharray={circumference}
                    strokeDashoffset={strokeDashoffset}
                    className="transition-all duration-500"
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                  <span className="text-lg font-bold tabular-nums text-white">
                    {report.readiness_pct}%
                  </span>
                  <span className="text-[9.5px] font-medium text-zinc-400">
                    Readiness
                  </span>
                </div>
              </div>

              <div className="space-y-1">
                <div className="text-xs font-semibold text-white">
                  {report.student_name}
                </div>
                <div className="text-[11px] text-zinc-400">{report.subject}</div>
                <div className="flex flex-wrap gap-1.5 pt-1 text-[10.5px]">
                  <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 font-medium text-emerald-300">
                    {report.counts.green} Verified
                  </span>
                  <span className="rounded-full bg-amber-500/15 px-2 py-0.5 font-medium text-amber-300">
                    {report.counts.amber} Partial
                  </span>
                  <span className="rounded-full bg-rose-500/15 px-2 py-0.5 font-medium text-rose-300">
                    {report.counts.red} Review
                  </span>
                  <span className="rounded-full bg-zinc-700/40 px-2 py-0.5 font-medium text-zinc-300">
                    {report.counts.untested} Untested
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Concept Proof Ledger */}
          <div>
            <h3 className="mb-2 text-xs font-semibold text-zinc-300">
              Causal Concept Graph Ledger
            </h3>
            <div className="space-y-2">
              {report.nodes.map((node) => {
                const badgeStyle =
                  node.status === "green"
                    ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/30"
                    : node.status === "red"
                      ? "bg-rose-500/15 text-rose-300 border-rose-500/30"
                      : node.status === "amber"
                        ? "bg-amber-500/15 text-amber-300 border-amber-500/30"
                        : "bg-zinc-800 text-zinc-300 border-white/10";
                return (
                  <div
                    key={node.id}
                    className="rounded-xl border border-white/[0.06] bg-[#1A1C21] p-3 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-white">
                        {node.label}
                      </span>
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase ${badgeStyle}`}
                      >
                        {node.status}
                      </span>
                    </div>
                    <p className="mt-1 text-[11.5px] leading-relaxed text-zinc-300">
                      {node.evidence_quote
                        ? `"${node.evidence_quote}"`
                        : node.summary}
                    </p>
                    {node.missing_concept && (
                      <p className="mt-1.5 rounded-lg bg-rose-500/10 px-2.5 py-1 text-[11px] text-rose-200">
                        Diagnostic remediation: {node.missing_concept}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Live Verified Equation Snapshot */}
          <div>
            <h3 className="mb-2 text-xs font-semibold text-zinc-300">
              Deterministic Equation Telemetry (Verified Engine)
            </h3>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {report.evaluated_equations.map((eq) => (
                <div
                  key={eq.id}
                  className="flex items-center justify-between rounded-xl bg-[#1A1C21] px-3 py-2 text-xs"
                >
                  <span className="truncate font-medium text-zinc-300">
                    {eq.label}
                  </span>
                  <span className="inline-flex items-center gap-1 font-semibold tabular-nums text-white">
                    <CheckCircle2 className="h-3 w-3 text-emerald-400" />
                    {eq.value !== null ? eq.value.toFixed(2) : "—"} {eq.output_unit}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Footer Export Controls */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.07] bg-[#111216] px-5 py-3">
          <span className="text-[11px] text-zinc-500">
            Zero-hallucination evidence audit anchored to 3D physics telemetry
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleCopyMarkdown}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#1C1E24] px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-[#252832] hover:text-white"
            >
              {copiedMd ? (
                <ClipboardCheck className="h-3.5 w-3.5 text-emerald-400" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              {copiedMd ? "Copied Proof" : "Copy Proof Card"}
            </button>
            <button
              type="button"
              onClick={() =>
                triggerDownload(
                  `${report.module_id}_mastery_proof.json`,
                  JSON.stringify(report, null, 2),
                  "application/json",
                )
              }
              className="inline-flex items-center gap-1.5 rounded-full bg-[#1C1E24] px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-[#252832] hover:text-white"
            >
              <FileCode2 className="h-3.5 w-3.5" />
              JSON
            </button>
            <button
              type="button"
              onClick={() =>
                triggerDownload(
                  `${report.module_id}_mastery_report.md`,
                  markdown,
                  "text/markdown",
                )
              }
              className="inline-flex items-center gap-1.5 rounded-full bg-[#0266FF] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#1D74FF]"
            >
              <Download className="h-3.5 w-3.5" />
              Download .md
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
