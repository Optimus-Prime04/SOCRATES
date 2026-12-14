"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  ClipboardCheck,
  Lightbulb,
  Mic,
  MicOff,
  Radio,
  RotateCcw,
  Send,
  Square,
  Volume2,
  VolumeX,
} from "lucide-react";
import { selectNextPriorityNode } from "@/lib/graph/dagLayout";
import {
  getDemoMisconceptionScript,
  getStarterPromptChips,
} from "@/lib/voice/socratesEngine";
import { dispatchSocratesToolCalls } from "@/lib/voice/toolDispatcher";
import { useSocratesVoice } from "@/lib/voice/useSocratesVoice";
import { useStudioStore, type VoiceMode } from "@/store/useStudioStore";

const WAVE_BARS = [0.38, 0.72, 1.0, 0.62, 0.9, 0.52, 0.8, 0.44];

export function SocratesPanel() {
  const moduleSpec = useStudioStore((s) => s.module_spec);
  const voiceMode = useStudioStore((s) => s.voice_mode);
  const setVoiceMode = useStudioStore((s) => s.setVoiceMode);
  const transcript = useStudioStore((s) => s.transcript);
  const appendTranscript = useStudioStore((s) => s.appendTranscript);

  const [textInput, setTextInput] = useState("");
  const [replayedModuleId, setReplayedModuleId] = useState<string | null>(null);
  const [copiedSummary, setCopiedSummary] = useState(false);

  const misconceptionReplayed = replayedModuleId === moduleSpec.module_id;

  const {
    voiceStatus,
    interimText,
    audioLevel,
    voiceMuted,
    realtimeConnected,
    startPushToTalk,
    stopPushToTalk,
    handlePttPointerUp,
    submitStudentUtterance,
    speakText,
    stopSpeaking,
    toggleMute,
  } = useSocratesVoice();

  // Hold Spacebar shortcut for Push-to-Talk when focus is outside inputs
  useEffect(() => {
    if (voiceMode !== "ptt") return;
    const isTypingTarget = (el: EventTarget | null) =>
      el instanceof HTMLElement &&
      (el.tagName === "INPUT" ||
        el.tagName === "TEXTAREA" ||
        el.tagName === "SELECT" ||
        el.isContentEditable);

    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.code === "Space" && !ev.repeat && !isTypingTarget(ev.target)) {
        ev.preventDefault();
        startPushToTalk();
      }
    };
    const onKeyUp = (ev: KeyboardEvent) => {
      if (ev.code === "Space" && !isTypingTarget(ev.target)) {
        ev.preventDefault();
        stopPushToTalk();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, [startPushToTalk, stopPushToTalk, voiceMode]);

  const nextPriorityNode = selectNextPriorityNode(moduleSpec.concept_graph);
  const allMastered =
    moduleSpec.concept_graph.nodes.length > 0 &&
    moduleSpec.concept_graph.nodes.every((n) => n.status === "green");
  const starterChips = useMemo(
    () => getStarterPromptChips(moduleSpec),
    [moduleSpec],
  );
  const latestTurns = transcript.slice(-3);

  const handleRequestHint = () => {
    if (!nextPriorityNode) return;
    const varLabel = nextPriorityNode.linked_vars[0] ?? "the highlighted parameter";
    const hintText = `Hint for "${nextPriorityNode.label}": Watch how ${varLabel} shifts in 3D — ${nextPriorityNode.summary}`;
    appendTranscript({
      speaker: "socrates",
      text: hintText,
    });
    if (voiceMode !== "text") {
      speakText(hintText);
    }
  };

  const handleCopySummary = () => {
    const lines = [
      `Socrates 3D Lab · ${moduleSpec.title} (${moduleSpec.subject})`,
      ...moduleSpec.concept_graph.nodes.map(
        (n) => `- [${n.status.toUpperCase()}] ${n.label}: ${n.evidence_quote ?? n.summary}`,
      ),
    ].join("\n");
    void navigator.clipboard?.writeText(lines);
    setCopiedSummary(true);
    setTimeout(() => setCopiedSummary(false), 1800);
  };

  const handleTextSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const val = textInput.trim();
    if (!val) return;
    setTextInput("");
    await submitStudentUtterance(val, voiceMode !== "text");
  };

  const handleMisconceptionReplay = () => {
    const script = getDemoMisconceptionScript(moduleSpec);
    appendTranscript({
      speaker: "student",
      text: script.misconceptionQuote,
    });
    const results = dispatchSocratesToolCalls(script.misconceptionCalls);
    const badges = results
      .filter((r) => r.ok)
      .map((r) => r.summary);

    appendTranscript({
      speaker: "socrates",
      text: script.socratesProbe,
      tool_badges: badges,
    });
    setReplayedModuleId(moduleSpec.module_id);
    if (voiceMode !== "text") {
      speakText(script.socratesProbe);
    }
  };

  const handleReplayFix = () => {
    const script = getDemoMisconceptionScript(moduleSpec);
    appendTranscript({
      speaker: "student",
      text: script.fixQuote,
    });
    const results = dispatchSocratesToolCalls(script.fixCalls);
    const badges = results
      .filter((r) => r.ok)
      .map((r) => r.summary);

    appendTranscript({
      speaker: "socrates",
      text: script.socratesConfirm,
      tool_badges: badges,
    });
    setReplayedModuleId(null);
    if (voiceMode !== "text") {
      speakText(script.socratesConfirm);
    }
  };

  const modeTabs: Array<{ id: VoiceMode; label: string }> = [
    { id: "ptt", label: "PTT" },
    { id: "live", label: "Live" },
    { id: "text", label: "Text" },
  ];

  const isListening = voiceStatus === "listening";
  const isThinking = voiceStatus === "thinking";
  const isSpeaking = voiceStatus === "speaking";

  return (
    <section
      aria-label="Socrates AI Voice Examiner"
      className="flex h-full flex-col justify-between gap-2 overflow-hidden rounded-2xl border border-white/[0.07] bg-[#141519] p-3 text-[#F4F4F5]"
    >
      {/* Calm Header: Tutor Identity, Status, Minimal Waveform & Mode Segmented Pill */}
      <div className="flex min-w-0 items-center justify-between gap-2">
        <div className="flex min-w-0 flex-1 items-center gap-2 overflow-hidden">
          <div
            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full transition-colors ${
              isListening
                ? "bg-rose-500 text-white"
                : isThinking || isSpeaking
                  ? "bg-[#0266FF] text-white"
                  : "bg-[#21232A] text-zinc-200"
            }`}
          >
            {isSpeaking ? (
              <Volume2 className="h-3.5 w-3.5" />
            ) : isListening ? (
              <Radio className="h-3.5 w-3.5" />
            ) : (
              <Mic className="h-3.5 w-3.5" />
            )}
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex min-w-0 items-center gap-1.5">
              <span className="shrink-0 text-[12.5px] font-semibold text-[#F4F4F5]">
                Socrates
              </span>
              <span className="truncate text-[10.5px] text-zinc-400">
                {realtimeConnected
                  ? "Realtime"
                  : isListening
                    ? "Listening"
                    : isThinking
                      ? "Checking…"
                      : isSpeaking
                        ? "Speaking"
                        : "Ready"}
              </span>
              {(isListening || isSpeaking) && (
                <div className="flex h-3 shrink-0 items-end gap-0.5" aria-hidden="true">
                  {WAVE_BARS.map((ratio, idx) => {
                    const hPct = isListening
                      ? Math.max(25, Math.round((0.3 + audioLevel * 0.85) * ratio * 100))
                      : Math.round(ratio * 85);
                    return (
                      <span
                        key={idx}
                        className={`w-0.5 rounded-full transition-all duration-100 ${
                          isListening ? "bg-rose-400" : "bg-[#60A5FA]"
                        }`}
                        style={{ height: `${hPct}%` }}
                      />
                    );
                  })}
                </div>
              )}
            </div>
            <p className="truncate text-[11px] text-zinc-400">
              {nextPriorityNode
                ? `Focus: ${nextPriorityNode.label}`
                : "All concepts verified"}
            </p>
          </div>
        </div>

        {/* 3-Mode Segmented Control + Audio Controls */}
        <div className="flex shrink-0 items-center gap-1">
          {isSpeaking ? (
            <button
              type="button"
              onClick={stopSpeaking}
              aria-label="Stop speaking"
              title="Stop Socrates audio"
              className="inline-flex items-center gap-1 rounded-full bg-rose-500/18 px-2 py-1 text-[10.5px] font-medium text-rose-300 hover:bg-rose-500/30"
            >
              <Square className="h-2.5 w-2.5 fill-current" />
              Stop
            </button>
          ) : (
            <button
              type="button"
              onClick={toggleMute}
              aria-label={voiceMuted ? "Unmute Socrates voice" : "Mute Socrates voice"}
              title={voiceMuted ? "Voice muted — click to unmute" : "Mute Socrates voice"}
              className={`rounded-full p-1.5 transition-colors ${
                voiceMuted
                  ? "bg-rose-500/15 text-rose-300"
                  : "bg-[#1C1E24] text-zinc-400 hover:text-white"
              }`}
            >
              {voiceMuted ? (
                <VolumeX className="h-3.5 w-3.5" />
              ) : (
                <Volume2 className="h-3.5 w-3.5" />
              )}
            </button>
          )}

          <div
            role="group"
            aria-label="Voice input mode"
            className="flex shrink-0 rounded-full bg-[#1C1E24] p-0.5 text-[10.5px]"
          >
            {modeTabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setVoiceMode(tab.id)}
                className={`rounded-full px-2 py-1 font-medium transition-colors ${
                  voiceMode === tab.id
                    ? "bg-[#2C3140] text-white"
                    : "text-zinc-400 hover:text-zinc-200"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Calm Transcript Surface */}
      <div className="min-h-[96px] flex-1 space-y-1.5 overflow-y-auto rounded-xl bg-[#1A1C21] px-3 py-2">
        {latestTurns.map((entry) => (
          <div key={entry.id} className="animate-screen-enter text-[12.5px] leading-relaxed">
            <span
              className={`mr-1.5 font-semibold ${
                entry.speaker === "student"
                  ? "text-zinc-300"
                  : entry.speaker === "socrates"
                    ? "text-[#60A5FA]"
                    : "text-amber-300"
              }`}
            >
              {entry.speaker === "student"
                ? "You:"
                : entry.speaker === "socrates"
                  ? "Socrates:"
                  : "Note:"}
            </span>
            <span className="text-zinc-200">{entry.text}</span>
            {entry.speaker === "socrates" && (
              <button
                type="button"
                onClick={() => speakText(entry.text)}
                aria-label="Replay Socrates voice"
                title="Replay audio"
                className="ml-1.5 inline-flex align-middle text-zinc-500 transition-colors hover:text-[#60A5FA]"
              >
                <Volume2 className="h-3 w-3" />
              </button>
            )}
            {entry.tool_badges && entry.tool_badges.length > 0 && (
              <div className="mt-1 flex flex-wrap gap-1">
                {entry.tool_badges.map((badge, idx) => (
                  <span
                    key={`${entry.id}-b-${idx}`}
                    className="rounded-md bg-white/[0.06] px-2 py-0.5 text-[10.5px] text-zinc-400"
                  >
                    {badge}
                  </span>
                ))}
              </div>
            )}
          </div>
        ))}
        {interimText && (
          <div className="text-xs italic text-zinc-400">
            &ldquo;{interimText}&rdquo;
          </div>
        )}
      </div>

      {/* Controls: Quick Prompts, Hold to Speak Pill, Text Input & Subtle Demo Replay */}
      <div className="space-y-2">
        <div className="flex flex-wrap gap-1.5">
          {starterChips.map((chip) => (
            <button
              key={chip.label}
              type="button"
              onClick={() =>
                void submitStudentUtterance(chip.text, voiceMode !== "text")
              }
              className="rounded-full bg-[#1C1E24] px-2.5 py-1 text-[11px] font-medium text-zinc-300 transition-colors hover:bg-[#252832] hover:text-white"
            >
              {chip.label}
            </button>
          ))}
        </div>

        <div className="flex min-w-0 items-center gap-1.5">
          {voiceMode === "ptt" && (
            <button
              type="button"
              onMouseDown={() => {
                if (isListening) {
                  stopPushToTalk();
                } else {
                  startPushToTalk();
                }
              }}
              onMouseUp={handlePttPointerUp}
              onTouchStart={() => {
                if (isListening) {
                  stopPushToTalk();
                } else {
                  startPushToTalk();
                }
              }}
              onTouchEnd={handlePttPointerUp}
              className={`flex shrink-0 items-center gap-1 rounded-full px-3 py-1.5 text-[11.5px] font-semibold transition-all select-none ${
                isListening
                  ? "animate-pulse-ring bg-rose-500 text-white"
                  : "bg-[#0266FF] text-white hover:bg-[#1D74FF]"
              }`}
              title="Tap to toggle or Hold button / Spacebar to speak"
            >
              {isListening ? (
                <>
                  <MicOff className="h-3.5 w-3.5" /> Tap / Release
                </>
              ) : (
                <>
                  <Mic className="h-3.5 w-3.5" /> Hold to Speak
                </>
              )}
            </button>
          )}

          <form onSubmit={handleTextSubmit} className="flex min-w-0 flex-1 items-center gap-1.5">
            <input
              type="text"
              value={textInput}
              onChange={(e) => setTextInput(e.target.value)}
              placeholder={
                voiceMode === "ptt"
                  ? "Hold Space or type…"
                  : voiceMode === "live"
                    ? "Listening live (or type)…"
                    : "Explain mechanism…"
              }
              aria-label="Teach-back text input"
              className="min-w-0 w-full rounded-full border border-white/[0.08] bg-[#1A1C21] px-3 py-1.5 text-xs text-[#F4F4F5] placeholder-zinc-500 focus:border-[#0266FF] focus:outline-none"
            />
            <button
              type="submit"
              aria-label="Send explanation"
              className="rounded-full bg-[#1C1E24] p-2 text-zinc-200 transition-colors hover:bg-[#262933] hover:text-white"
            >
              <Send className="h-3.5 w-3.5" />
            </button>
          </form>
        </div>

        {/* Subtle Venue Fail-Safe Replay + Hint / Mastery Export Row */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleMisconceptionReplay}
              className="rounded-lg px-2 py-1 text-[11px] font-medium text-zinc-400 transition-colors hover:bg-white/[0.05] hover:text-rose-300"
            >
              Demo Misconception Replay
            </button>
            {nextPriorityNode && (
              <button
                type="button"
                onClick={handleRequestHint}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-amber-300/90 transition-colors hover:bg-amber-500/10 hover:text-amber-200"
                title="Reveal a Socratic hint for the current focus concept"
              >
                <Lightbulb className="h-3 w-3" />
                Hint
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            {allMastered && (
              <button
                type="button"
                onClick={handleCopySummary}
                className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/15 px-2.5 py-1 text-[11px] font-medium text-emerald-300 transition-colors hover:bg-emerald-500/25"
              >
                {copiedSummary ? (
                  <ClipboardCheck className="h-3 w-3" />
                ) : (
                  <CheckCircle2 className="h-3 w-3" />
                )}
                {copiedSummary ? "Copied Summary" : "All Mastered · Copy"}
              </button>
            )}
            {misconceptionReplayed && (
              <button
                type="button"
                onClick={handleReplayFix}
                className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/15 px-2.5 py-1 text-[11px] font-medium text-emerald-300 transition-colors hover:bg-emerald-500/25"
              >
                <RotateCcw className="h-3 w-3" />
                Replay Fix
              </button>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
