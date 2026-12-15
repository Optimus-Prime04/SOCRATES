import type { UnifiedModuleSpec } from "@contracts/moduleSpec";
import { evaluateSourceEquations, type EvaluatedEquation } from "@/lib/math/evalMath";
import type { ToolAuditEntry, TranscriptEntry } from "@/store/useStudioStore";

export interface MasteryReportData {
  module_id: string;
  title: string;
  subject: string;
  grade_level: number;
  student_name: string;
  generated_at: string;
  readiness_pct: number;
  counts: {
    green: number;
    amber: number;
    red: number;
    untested: number;
    total: number;
  };
  evaluated_equations: EvaluatedEquation[];
  nodes: UnifiedModuleSpec["concept_graph"]["nodes"];
  verified_tool_count: number;
  transcript_turns: number;
}

export function buildMasteryReport(input: {
  moduleSpec: UnifiedModuleSpec;
  labParams: Record<string, number>;
  studentName?: string | null;
  gradeLevel?: number | null;
  toolAuditLog: ToolAuditEntry[];
  transcript: TranscriptEntry[];
}): MasteryReportData {
  const nodes = input.moduleSpec.concept_graph.nodes;
  const green = nodes.filter((n) => n.status === "green").length;
  const amber = nodes.filter((n) => n.status === "amber").length;
  const red = nodes.filter((n) => n.status === "red").length;
  const untested = nodes.filter((n) => n.status === "untested").length;
  const total = Math.max(1, nodes.length);
  const readinessPct = Math.round(((green + amber * 0.5) / total) * 100);

  return {
    module_id: input.moduleSpec.module_id,
    title: input.moduleSpec.title,
    subject: input.moduleSpec.subject,
    grade_level: input.gradeLevel ?? 11,
    student_name: input.studentName ?? "Student",
    generated_at: new Date().toISOString(),
    readiness_pct: readinessPct,
    counts: { green, amber, red, untested, total: nodes.length },
    evaluated_equations: evaluateSourceEquations(
      input.moduleSpec.source_equations,
      input.labParams,
    ),
    nodes,
    verified_tool_count: input.toolAuditLog.filter((t) => t.accepted).length,
    transcript_turns: input.transcript.length,
  };
}

export function formatMasteryReportMarkdown(report: MasteryReportData): string {
  const statusTag = (s: string) => {
    if (s === "green") return "VERIFIED (GREEN)";
    if (s === "amber") return "PARTIAL (AMBER)";
    if (s === "red") return "MISCONCEPTION DETECTED (RED)";
    return "UNTESTED";
  };

  const lines: string[] = [
    `# Socrates 3D Lab · Concept Mastery Proof Report`,
    ``,
    `- **Module:** ${report.title} (\`${report.module_id}\`)`,
    `- **Subject:** ${report.subject} · Grade ${report.grade_level}`,
    `- **Learner:** ${report.student_name}`,
    `- **Concept Readiness:** **${report.readiness_pct}%** (${report.counts.green}/${report.counts.total} causal mechanisms verified)`,
    `- **Verified Tool Dispatches:** ${report.verified_tool_count} Zod-validated actions`,
    `- **Generated:** ${report.generated_at}`,
    ``,
    `## Concept Graph Causal Ledger`,
    ...report.nodes.map((n) => {
      const detail =
        n.evidence_quote
          ? `Student explanation: "${n.evidence_quote}"`
          : n.summary;
      const gap = n.missing_concept ? ` | Gap resolved/flagged: ${n.missing_concept}` : "";
      return `- **[${statusTag(n.status)}] ${n.label}:** ${detail}${gap}`;
    }),
    ``,
    `## Verified Physics/Science Telemetry Snapshot`,
    ...report.evaluated_equations.map(
      (eq) =>
        `- **${eq.label}:** ${eq.value !== null ? eq.value.toFixed(2) : "—"} ${eq.output_unit} (\`${eq.expr}\`)`,
    ),
  ];

  return lines.join("\n");
}
