"use client";

import React, { useEffect, useMemo } from "react";
import {
  Background,
  BackgroundVariant,
  Controls,
  MarkerType,
  Panel,
  ReactFlow,
  useEdgesStore,
  useNodesStore,
  useReactFlow,
  useViewportStore,
  type Edge,
} from "@xyflow/react";
import "@xyflow/react/style.css";
import { Crosshair, MessageCircleQuestion, X } from "lucide-react";
import {
  ConceptNodeCard,
  MASTERY_STYLE,
  type ConceptFlowNode,
} from "@/components/graph/ConceptNodeCard";
import {
  computeLayeredDagLayout,
  selectNextPriorityNode,
} from "@/lib/graph/dagLayout";
import { dispatchSocratesToolCall } from "@/lib/voice/toolDispatcher";
import { useStudioStore } from "@/store/useStudioStore";

const NODE_TYPES = {
  conceptNode: ConceptNodeCard,
};

function FlowViewportController({ moduleId }: { moduleId: string }) {
  const { fitView } = useReactFlow();
  useEffect(() => {
    const timer = setTimeout(() => {
      void fitView({ padding: "10%", duration: 320 });
    }, 40);
    return () => clearTimeout(timer);
  }, [fitView, moduleId]);
  return null;
}

function GraphTelemetryBadge() {
  const nodeCount = useNodesStore((s) => s.nodes.length);
  const edgeCount = useEdgesStore((s) => s.edges.length);
  const zoom = useViewportStore((s) => s.transform[2]);
  const nodes = useStudioStore((s) => s.module_spec.concept_graph.nodes);

  const greenCount = nodes.filter((n) => n.status === "green").length;
  const amberCount = nodes.filter((n) => n.status === "amber").length;
  const redCount = nodes.filter((n) => n.status === "red").length;
  const total = Math.max(1, nodes.length);

  return (
    <Panel position="top-left">
      <div className="flex flex-col gap-1.5 rounded-xl border border-white/[0.07] bg-[#1A1C21]/92 px-3 py-2 text-xs text-zinc-400 backdrop-blur">
        <div className="flex items-center gap-2">
          <span className="font-semibold text-[#F4F4F5]">Concept map</span>
          <span className="text-zinc-300">
            {greenCount}/{nodeCount} mastered
          </span>
          <span className="text-zinc-600">·</span>
          <span className="text-[11px] text-zinc-500">
            {edgeCount} links · {Math.round(zoom * 100)}%
          </span>
        </div>
        <div className="flex h-1 w-full overflow-hidden rounded-full bg-white/[0.07]">
          <div
            className="bg-[#10B981] transition-all duration-300"
            style={{ width: `${(greenCount / total) * 100}%` }}
          />
          <div
            className="bg-[#F59E0B] transition-all duration-300"
            style={{ width: `${(amberCount / total) * 100}%` }}
          />
          <div
            className="bg-[#F43F5E] transition-all duration-300"
            style={{ width: `${(redCount / total) * 100}%` }}
          />
        </div>
      </div>
    </Panel>
  );
}

export function ConceptGraphCanvas() {
  const moduleSpec = useStudioStore((s) => s.module_spec);
  const selectedNodeId = useStudioStore((s) => s.selected_node_id);
  const selectNode = useStudioStore((s) => s.selectNode);
  const setHoveredNode = useStudioStore((s) => s.setHoveredNode);
  const appendTranscript = useStudioStore((s) => s.appendTranscript);

  const nextProbeNode = useMemo(
    () => selectNextPriorityNode(moduleSpec.concept_graph),
    [moduleSpec.concept_graph],
  );

  const flowNodes: ConceptFlowNode[] = useMemo(() => {
    const positioned = computeLayeredDagLayout(moduleSpec.concept_graph);
    return positioned.map((item) => ({
      id: item.node.id,
      type: "conceptNode",
      position: { x: item.x, y: item.y },
      data: {
        concept: item.node,
        isSelected: item.node.id === selectedNodeId,
        isNextProbe: item.node.id === nextProbeNode?.id,
      },
      draggable: false,
    }));
  }, [moduleSpec.concept_graph, nextProbeNode?.id, selectedNodeId]);

  const flowEdges: Edge[] = useMemo(() => {
    return moduleSpec.concept_graph.edges.map((edge) => {
      const sourceNode = moduleSpec.concept_graph.nodes.find(
        (n) => n.id === edge.source,
      );
      const stroke =
        sourceNode?.status === "green"
          ? "#10B981"
          : sourceNode?.status === "red"
            ? "#F43F5E"
            : "#3F434D";
      return {
        id: edge.id,
        source: edge.source,
        target: edge.target,
        label: edge.relation.replace(/_/g, " "),
        animated:
          sourceNode?.status === "red" || sourceNode?.status === "green",
        style: { stroke, strokeWidth: 1.65 },
        labelStyle: { fill: "#71717A", fontSize: 10, fontWeight: 500 },
        labelBgStyle: { fill: "#141519", fillOpacity: 0.9 },
        markerEnd: {
          type: MarkerType.ArrowClosed,
          color: stroke,
          width: 13,
          height: 13,
        },
      };
    });
  }, [moduleSpec.concept_graph]);

  const selectedNode = useMemo(
    () =>
      moduleSpec.concept_graph.nodes.find((n) => n.id === selectedNodeId) ??
      null,
    [moduleSpec.concept_graph.nodes, selectedNodeId],
  );

  return (
    <div className="relative h-full min-h-[360px] w-full flex-1 overflow-hidden rounded-2xl border border-white/[0.07] bg-[#141519] lg:min-h-0">
      <ReactFlow
        className="h-full w-full"
        nodes={flowNodes}
        edges={flowEdges}
        nodeTypes={NODE_TYPES}
        onInit={(instance) => void instance.fitView({ padding: "10%" })}
        fitView
        fitViewOptions={{ padding: "10%" }}
        minZoom={0.4}
        maxZoom={1.6}
        proOptions={{ hideAttribution: true }}
        nodesDraggable={false}
        nodesConnectable={false}
        onNodeClick={(_evt, node) => {
          selectNode(node.id === selectedNodeId ? null : node.id);
        }}
        onNodeMouseEnter={(_evt, node) => setHoveredNode(node.id)}
        onNodeMouseLeave={() => setHoveredNode(null)}
        onPaneClick={() => selectNode(null)}
      >
        <Background
          variant={BackgroundVariant.Dots}
          gap={22}
          size={1}
          color="rgba(255,255,255,0.08)"
        />
        <Controls
          showInteractive={false}
          className="!rounded-xl !border-white/10 !bg-[#1A1C21] !text-zinc-200"
        />
        <GraphTelemetryBadge />
        <FlowViewportController moduleId={moduleSpec.module_id} />
      </ReactFlow>

      {/* Clean Matte Node Inspector Sheet */}
      {selectedNode && (
        <aside
          aria-label="Concept node inspector"
          className="absolute inset-x-3 bottom-3 z-20 max-h-[58%] overflow-y-auto rounded-xl border border-white/10 bg-[#1B1D22]/96 p-3.5 shadow-xl backdrop-blur-md"
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-medium ${MASTERY_STYLE[selectedNode.status].badgeBg}`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${MASTERY_STYLE[selectedNode.status].dotBg}`}
                  />
                  {MASTERY_STYLE[selectedNode.status].label}
                </span>
                <h3 className="text-[13px] font-semibold text-[#F4F4F5]">
                  {selectedNode.label}
                </h3>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-zinc-300">
                {selectedNode.summary}
              </p>
            </div>
            <button
              type="button"
              onClick={() => selectNode(null)}
              aria-label="Close inspector"
              className="rounded-lg p-1 text-zinc-400 hover:bg-white/[0.06] hover:text-zinc-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {selectedNode.evidence_quote && (
            <div className="mt-2.5 rounded-lg bg-[#141519] px-3 py-2 text-xs text-zinc-300">
              <span className="font-medium text-zinc-400">Your note: </span>
              <span className="italic">&ldquo;{selectedNode.evidence_quote}&rdquo;</span>
            </div>
          )}

          {selectedNode.missing_concept && (
            <div className="mt-2 rounded-lg bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
              <span className="font-medium">To verify: </span>
              {selectedNode.missing_concept}
            </div>
          )}

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5 text-[11px] text-zinc-400">
              {selectedNode.linked_vars.map((v) => (
                <span
                  key={v}
                  className="rounded-md bg-white/[0.06] px-2 py-0.5 text-zinc-300"
                >
                  {v}
                </span>
              ))}
              {selectedNode.linked_3d_part_ids.map((part) => (
                <span
                  key={part}
                  className="rounded-md bg-white/[0.06] px-2 py-0.5 text-zinc-400"
                >
                  {part}
                </span>
              ))}
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  appendTranscript({
                    speaker: "socrates",
                    text: `Let's examine "${selectedNode.label}": how does ${selectedNode.linked_vars[0] ?? "this parameter"} cause the behavior you see in 3D?`,
                  });
                }}
                className="inline-flex items-center gap-1 rounded-full bg-white/[0.08] px-3 py-1 text-xs font-medium text-zinc-100 hover:bg-white/[0.14]"
              >
                <MessageCircleQuestion className="h-3.5 w-3.5" />
                Probe node
              </button>
              {selectedNode.linked_3d_part_ids[0] && (
                <button
                  type="button"
                  onClick={() =>
                    dispatchSocratesToolCall({
                      tool_name: "focus_3d_element",
                      args: {
                        part_id: selectedNode.linked_3d_part_ids[0],
                        camera_preset: null,
                        annotation_text: selectedNode.label,
                        explode_factor: null,
                      },
                    })
                  }
                  className="inline-flex items-center gap-1 rounded-full bg-[#0266FF] px-3 py-1 text-xs font-medium text-white hover:bg-[#1D74FF]"
                >
                  <Crosshair className="h-3.5 w-3.5" />
                  Show in 3D
                </button>
              )}
            </div>
          </div>
        </aside>
      )}
    </div>
  );
}
