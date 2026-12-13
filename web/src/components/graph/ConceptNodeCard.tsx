"use client";

import React from "react";
import { Handle, Position, type Node, type NodeProps } from "@xyflow/react";
import type { ConceptNode, NodeMasteryStatus } from "@contracts/moduleSpec";

export interface ConceptNodeData extends Record<string, unknown> {
  concept: ConceptNode;
  isSelected: boolean;
  isNextProbe: boolean;
}

export type ConceptFlowNode = Node<ConceptNodeData, "conceptNode">;

export const MASTERY_STYLE: Record<
  NodeMasteryStatus,
  {
    color: string;
    label: string;
    borderClass: string;
    badgeBg: string;
    dotBg: string;
  }
> = {
  untested: {
    color: "#475569",
    label: "Untested",
    borderClass: "border-white/10",
    badgeBg: "bg-white/[0.06] text-zinc-400",
    dotBg: "bg-[#475569]",
  },
  red: {
    color: "#F43F5E",
    label: "Misconception",
    borderClass: "border-[#F43F5E]/80 bg-[#211519]",
    badgeBg: "bg-[#F43F5E]/15 text-rose-300",
    dotBg: "bg-[#F43F5E]",
  },
  amber: {
    color: "#F59E0B",
    label: "Partial",
    borderClass: "border-[#F59E0B]/75 bg-[#1F1B14]",
    badgeBg: "bg-[#F59E0B]/15 text-amber-300",
    dotBg: "bg-[#F59E0B]",
  },
  green: {
    color: "#10B981",
    label: "Verified",
    borderClass: "border-[#10B981]/75 bg-[#121F1A]",
    badgeBg: "bg-[#10B981]/15 text-emerald-300",
    dotBg: "bg-[#10B981]",
  },
};

export function ConceptNodeCard({ data }: NodeProps<ConceptFlowNode>) {
  const { concept, isSelected, isNextProbe } = data;
  const style = MASTERY_STYLE[concept.status];

  return (
    <div
      className={`min-w-[205px] max-w-[232px] rounded-xl border bg-[#1B1D22] px-3.5 py-2.5 text-[#F4F4F5] shadow-sm transition-all duration-300 ${style.borderClass} ${
        isSelected
          ? "ring-2 ring-[#0266FF]"
          : isNextProbe
            ? "animate-pulse-ring"
            : ""
      }`}
    >
      <Handle
        type="target"
        position={Position.Top}
        className="!h-2 !w-2 !border-0 !bg-zinc-600"
      />

      <div className="mb-1 flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-zinc-400">
          <span className={`h-2 w-2 rounded-full ${style.dotBg}`} />
          {style.label}
        </span>

        {isNextProbe && (
          <span className="text-[10.5px] font-medium text-[#60A5FA]">
            Up next
          </span>
        )}
      </div>

      <div className="text-[13px] font-semibold leading-snug text-[#F4F4F5]">
        {concept.label}
      </div>

      {concept.linked_vars.length > 0 && (
        <div className="mt-1.5 flex flex-wrap gap-1.5 text-[11px] text-zinc-400">
          {concept.linked_vars.map((v) => (
            <span
              key={v}
              className="rounded-md bg-white/[0.05] px-1.5 py-0.5 text-[10.5px] text-zinc-300"
            >
              {v}
            </span>
          ))}
        </div>
      )}

      <Handle
        type="source"
        position={Position.Bottom}
        className="!h-2 !w-2 !border-0 !bg-zinc-600"
      />
    </div>
  );
}
