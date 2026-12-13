"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { runSocratesTurn } from "@/lib/voice/socratesEngine";
import { buildSocratesSystemPrompt } from "@/lib/voice/socratesPrompt";
import { dispatchSocratesToolCall } from "@/lib/voice/toolDispatcher";
import { useStudioStore } from "@/store/useStudioStore";

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}

interface SpeechRecognitionErrorEventLike {
  error: string;
}

interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

function selectPreferredVoice(): SpeechSynthesisVoice | null {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) {
    return null;
  }
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return null;

  const ranked = [
    /microsoft\s+aria/i,
    /microsoft\s+jenny/i,
    /google\s+us\s+english/i,
    /google\s+uk\s+english/i,
    /natural/i,
    /samantha|daniel|karen/i,
  ];
  for (const rx of ranked) {
    const found = voices.find((v) => rx.test(v.name));
    if (found) return found;
  }
  return voices.find((v) => v.lang.startsWith("en")) ?? voices[0];
}

const BACKEND_URL =
  process.env.NEXT_PUBLIC_BACKEND_URL ?? "http://127.0.0.1:8000";

export function useSocratesVoice() {
  const voiceMode = useStudioStore((s) => s.voice_mode);
  const voiceStatus = useStudioStore((s) => s.voice_status);
  const setVoiceStatus = useStudioStore((s) => s.setVoiceStatus);
  const appendTranscript = useStudioStore((s) => s.appendTranscript);

  const [interimText, setInterimText] = useState("");
  const [realtimeConnected, setRealtimeConnected] = useState(false);
  const [audioLevel, setAudioLevel] = useState(0);
  const [voiceMuted, setVoiceMuted] = useState(false);
  const [speechSupported] = useState(
    () => typeof window !== "undefined" && getSpeechRecognitionCtor() !== null,
  );
  const [micSupported] = useState(
    () =>
      typeof window !== "undefined" &&
      Boolean(navigator.mediaDevices?.getUserMedia),
  );

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaChunksRef = useRef<Blob[]>([]);
  const mediaStreamRecRef = useRef<MediaStream | null>(null);
  const pttBufferRef = useRef<string>("");
  const isPttActiveRef = useRef<boolean>(false);
  const pttPressStartMsRef = useRef<number>(0);
  const isSpeakingRef = useRef<boolean>(false);
  const speakingTailTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const voiceMutedRef = useRef<boolean>(false);
  const ttsAudioRef = useRef<HTMLAudioElement | null>(null);

  const peerRef = useRef<RTCPeerConnection | null>(null);
  const dataChannelRef = useRef<RTCDataChannel | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const meterFrameRef = useRef<number | null>(null);
  const meterStreamRef = useRef<MediaStream | null>(null);

  useEffect(() => {
    voiceMutedRef.current = voiceMuted;
  }, [voiceMuted]);

  const stopAudioMeter = useCallback(() => {
    if (meterFrameRef.current !== null) {
      cancelAnimationFrame(meterFrameRef.current);
      meterFrameRef.current = null;
    }
    meterStreamRef.current?.getTracks().forEach((t) => t.stop());
    meterStreamRef.current = null;
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    setAudioLevel(0);
  }, []);

  const startAudioMeter = useCallback(async () => {
    if (
      typeof window === "undefined" ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof AudioContext === "undefined"
    ) {
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      meterStreamRef.current = stream;
      const ctx = new AudioContext();
      audioCtxRef.current = ctx;
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 64;
      source.connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);

      const sample = () => {
        analyser.getByteFrequencyData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i++) sum += data[i];
        const avg = sum / (data.length * 255);
        setAudioLevel(Math.min(1, avg * 3.1));
        meterFrameRef.current = requestAnimationFrame(sample);
      };
      meterFrameRef.current = requestAnimationFrame(sample);
    } catch {
      // Gracefully continue without visual meter if mic permission denied
    }
  }, []);

  const clearSpeakingTail = useCallback(() => {
    if (speakingTailTimerRef.current) {
      clearTimeout(speakingTailTimerRef.current);
      speakingTailTimerRef.current = null;
    }
  }, []);

  const stopSpeaking = useCallback(() => {
    clearSpeakingTail();
    isSpeakingRef.current = false;
    if (ttsAudioRef.current) {
      ttsAudioRef.current.pause();
      ttsAudioRef.current.src = "";
      ttsAudioRef.current = null;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore
      }
    }
    if (useStudioStore.getState().voice_status === "speaking") {
      setVoiceStatus("idle");
    }
  }, [clearSpeakingTail, setVoiceStatus]);

  const toggleMute = useCallback(() => {
    setVoiceMuted((prev) => {
      const next = !prev;
      voiceMutedRef.current = next;
      if (next) {
        stopSpeaking();
      }
      return next;
    });
  }, [stopSpeaking]);

  const speakWithBrowserTts = useCallback(
    (text: string) => {
      if (
        voiceMutedRef.current ||
        typeof window === "undefined" ||
        !("speechSynthesis" in window)
      ) {
        isSpeakingRef.current = false;
        setVoiceStatus("idle");
        return;
      }
      try {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(text);
        const preferred = selectPreferredVoice();
        if (preferred) utterance.voice = preferred;
        utterance.rate = 1.03;
        utterance.pitch = 1.0;

        utterance.onstart = () => {
          clearSpeakingTail();
          isSpeakingRef.current = true;
          setVoiceStatus("speaking");
        };
        const handleDone = () => {
          clearSpeakingTail();
          speakingTailTimerRef.current = setTimeout(() => {
            isSpeakingRef.current = false;
            setVoiceStatus(
              useStudioStore.getState().voice_mode === "live"
                ? "listening"
                : "idle",
            );
          }, 220);
        };
        utterance.onend = handleDone;
        utterance.onerror = handleDone;
        isSpeakingRef.current = true;
        window.speechSynthesis.speak(utterance);
      } catch {
        isSpeakingRef.current = false;
        setVoiceStatus("idle");
      }
    },
    [clearSpeakingTail, setVoiceStatus],
  );

  const speakText = useCallback(
    (text: string) => {
      if (voiceMutedRef.current || !text.trim()) {
        setVoiceStatus("idle");
        return;
      }
      if (typeof window === "undefined") return;

      isSpeakingRef.current = true;
      setVoiceStatus("speaking");

      void (async () => {
        try {
          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), 2200);
          const res = await fetch(`${BACKEND_URL}/api/voice/speak`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            signal: controller.signal,
            body: JSON.stringify({ text, voice: "nova" }),
          });
          clearTimeout(timer);

          const ctype = res.headers.get("content-type") ?? "";
          if (res.ok && ctype.includes("audio/")) {
            const blob = await res.blob();
            if (!voiceMutedRef.current && blob.size > 0) {
              const url = URL.createObjectURL(blob);
              const audio = new Audio(url);
              ttsAudioRef.current = audio;
              audio.onended = () => {
                URL.revokeObjectURL(url);
                ttsAudioRef.current = null;
                speakingTailTimerRef.current = setTimeout(() => {
                  isSpeakingRef.current = false;
                  setVoiceStatus(
                    useStudioStore.getState().voice_mode === "live"
                      ? "listening"
                      : "idle",
                  );
                }, 220);
              };
              audio.onerror = () => {
                URL.revokeObjectURL(url);
                ttsAudioRef.current = null;
                speakWithBrowserTts(text);
              };
              await audio.play();
              return;
            }
          }
        } catch {
          // Fall back to neural browser TTS immediately
        }
        speakWithBrowserTts(text);
      })();
    },
    [setVoiceStatus, speakWithBrowserTts],
  );

  const closeRealtimeResources = useCallback(() => {
    dataChannelRef.current?.close();
    dataChannelRef.current = null;
    peerRef.current?.close();
    peerRef.current = null;
    localStreamRef.current?.getTracks().forEach((t) => t.stop());
    localStreamRef.current = null;
  }, []);

  const connectOpenAIRealtimeIfConfigured = useCallback(async () => {
    if (typeof window === "undefined" || !navigator.mediaDevices) return false;
    try {
      const state = useStudioStore.getState();
      const res = await fetch(`${BACKEND_URL}/api/voice/session`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          instructions: buildSocratesSystemPrompt(
            state.module_spec,
            state.lab_params,
          ),
        }),
      });
      if (!res.ok) return false;
      const session = (await res.json()) as {
        mode?: string;
        client_secret?: string;
        model?: string;
      };
      if (session.mode !== "openai_realtime" || !session.client_secret) {
        return false;
      }

      const pc = new RTCPeerConnection();
      peerRef.current = pc;

      const audioEl = document.createElement("audio");
      audioEl.autoplay = true;
      pc.ontrack = (e) => {
        audioEl.srcObject = e.streams[0];
      };

      const ms = await navigator.mediaDevices.getUserMedia({ audio: true });
      localStreamRef.current = ms;
      ms.getTracks().forEach((track) => pc.addTrack(track, ms));

      const dc = pc.createDataChannel("oai-events");
      dataChannelRef.current = dc;
      dc.onmessage = (event) => {
        try {
          const msg = JSON.parse(String(event.data)) as {
            type?: string;
            name?: string;
            arguments?: string;
            call_id?: string;
            transcript?: string;
          };
          if (
            msg.type === "response.function_call_arguments.done" &&
            msg.name &&
            msg.arguments
          ) {
            const parsedArgs = JSON.parse(msg.arguments) as Record<
              string,
              unknown
            >;
            const dispatch = dispatchSocratesToolCall({
              tool_name: msg.name,
              args: parsedArgs,
            });
            if (msg.call_id && dc.readyState === "open") {
              dc.send(
                JSON.stringify({
                  type: "conversation.item.create",
                  item: {
                    type: "function_call_output",
                    call_id: msg.call_id,
                    output: JSON.stringify(dispatch),
                  },
                }),
              );
              dc.send(JSON.stringify({ type: "response.create" }));
            }
          } else if (
            msg.type === "response.audio_transcript.done" &&
            msg.transcript
          ) {
            appendTranscript({ speaker: "socrates", text: msg.transcript });
          } else if (
            msg.type ===
              "conversation.item.input_audio_transcription.completed" &&
            msg.transcript
          ) {
            appendTranscript({ speaker: "student", text: msg.transcript });
          }
        } catch {
          // Ignore malformed realtime events safely
        }
      };

      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);

      const sdpResponse = await fetch(
        `https://api.openai.com/v1/realtime?model=${encodeURIComponent(session.model ?? "gpt-4o-realtime-preview")}`,
        {
          method: "POST",
          body: offer.sdp,
          headers: {
            Authorization: `Bearer ${session.client_secret}`,
            "Content-Type": "application/sdp",
          },
        },
      );
      if (!sdpResponse.ok) {
        closeRealtimeResources();
        return false;
      }

      const answerSdp = await sdpResponse.text();
      await pc.setRemoteDescription({ type: "answer", sdp: answerSdp });
      setRealtimeConnected(true);
      return true;
    } catch {
      closeRealtimeResources();
      return false;
    }
  }, [appendTranscript, closeRealtimeResources]);

  const stopRecognition = useCallback(() => {
    try {
      recognitionRef.current?.stop();
    } catch {
      // Ignore already stopped
    }
    recognitionRef.current = null;
  }, []);

  const submitStudentUtterance = useCallback(
    async (text: string, speakReply = true) => {
      const cleaned = text.trim();
      if (!cleaned) {
        setVoiceStatus("idle");
        return;
      }
      const response = await runSocratesTurn(cleaned);
      if (speakReply) {
        speakText(response.reply_text);
      }
    },
    [setVoiceStatus, speakText],
  );

  const stopMediaRecorderFallback = useCallback(() => {
    if (
      mediaRecorderRef.current &&
      mediaRecorderRef.current.state !== "inactive"
    ) {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // Ignore
      }
    }
    mediaRecorderRef.current = null;
  }, []);

  const startMediaRecorderFallback = useCallback(async () => {
    if (
      typeof window === "undefined" ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === "undefined"
    ) {
      appendTranscript({
        speaker: "system",
        text: "Microphone recording is unavailable in this browser — type or pick a starter prompt below.",
      });
      setVoiceStatus("idle");
      isPttActiveRef.current = false;
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRecRef.current = stream;
      mediaChunksRef.current = [];
      const rec = new MediaRecorder(stream);
      mediaRecorderRef.current = rec;
      rec.ondataavailable = (ev) => {
        if (ev.data.size > 0) mediaChunksRef.current.push(ev.data);
      };
      rec.onstop = async () => {
        stopAudioMeter();
        mediaStreamRecRef.current?.getTracks().forEach((t) => t.stop());
        mediaStreamRecRef.current = null;
        isPttActiveRef.current = false;
        setInterimText("");

        const audioBlob = new Blob(mediaChunksRef.current, {
          type: rec.mimeType || "audio/webm",
        });
        mediaChunksRef.current = [];
        if (audioBlob.size < 256) {
          setVoiceStatus("idle");
          return;
        }

        setVoiceStatus("thinking");
        try {
          const fd = new FormData();
          fd.append("file", audioBlob, "speech.webm");
          const res = await fetch(`${BACKEND_URL}/api/voice/transcribe`, {
            method: "POST",
            body: fd,
          });
          if (res.ok) {
            const payload = (await res.json()) as {
              transcript?: string;
              source?: string;
            };
            if (payload.transcript?.trim()) {
              await submitStudentUtterance(payload.transcript.trim(), true);
              return;
            }
          }
          appendTranscript({
            speaker: "system",
            text: "Voice clip captured! Add OPENAI_API_KEY or GEMINI_API_KEY in backend/.env to transcribe audio in browsers without SpeechRecognition, or type below.",
          });
        } catch {
          appendTranscript({
            speaker: "system",
            text: "Unable to transcribe audio right now — type your explanation below.",
          });
        } finally {
          setVoiceStatus("idle");
        }
      };

      rec.start();
    } catch {
      stopAudioMeter();
      isPttActiveRef.current = false;
      setVoiceStatus("idle");
      appendTranscript({
        speaker: "system",
        text: "Microphone permission was denied — allow mic access or use text/chips below.",
      });
    }
  }, [appendTranscript, setVoiceStatus, stopAudioMeter, submitStudentUtterance]);

  const startPushToTalk = useCallback(() => {
    if (voiceMode !== "ptt" || isPttActiveRef.current) return;
    stopSpeaking();

    pttPressStartMsRef.current = Date.now();
    pttBufferRef.current = "";
    isPttActiveRef.current = true;
    setInterimText("");
    setVoiceStatus("listening");
    void startAudioMeter();

    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      void startMediaRecorderFallback();
      return;
    }

    stopRecognition();
    const rec = new Ctor();
    rec.continuous = true;
    rec.interimResults = true;
    rec.lang = "en-US";
    rec.onresult = (event) => {
      if (isSpeakingRef.current) return;
      let finalChunk = "";
      let interimChunk = "";
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const res = event.results[i];
        if (res.isFinal) {
          finalChunk += `${res[0].transcript} `;
        } else {
          interimChunk += res[0].transcript;
        }
      }
      if (finalChunk) {
        pttBufferRef.current = `${pttBufferRef.current} ${finalChunk}`.trim();
      }
      setInterimText(`${pttBufferRef.current} ${interimChunk}`.trim());
    };
    rec.onerror = () => {
      isPttActiveRef.current = false;
      stopAudioMeter();
      setVoiceStatus("idle");
    };
    rec.onend = () => {
      const buffered = pttBufferRef.current.trim();
      pttBufferRef.current = "";
      setInterimText("");
      stopAudioMeter();
      isPttActiveRef.current = false;
      if (buffered) {
        void submitStudentUtterance(buffered, true);
      } else {
        setVoiceStatus("idle");
      }
    };
    recognitionRef.current = rec;
    try {
      rec.start();
    } catch {
      stopAudioMeter();
      isPttActiveRef.current = false;
      setVoiceStatus("idle");
    }
  }, [
    setVoiceStatus,
    startAudioMeter,
    startMediaRecorderFallback,
    stopAudioMeter,
    stopRecognition,
    stopSpeaking,
    submitStudentUtterance,
    voiceMode,
  ]);

  const stopPushToTalk = useCallback(() => {
    if (!isPttActiveRef.current) return;
    isPttActiveRef.current = false;
    stopAudioMeter();
    stopRecognition();
    stopMediaRecorderFallback();
  }, [stopAudioMeter, stopMediaRecorderFallback, stopRecognition]);

  // Smart Tap-or-Hold release handler so quick clicks keep listening instead of cutting off
  const handlePttPointerUp = useCallback(() => {
    if (!isPttActiveRef.current) return;
    const heldMs = Date.now() - pttPressStartMsRef.current;
    if (heldMs < 320) {
      // Quick tap toggles hands-free recording open until user clicks "Release / Send"
      return;
    }
    stopPushToTalk();
  }, [stopPushToTalk]);

  useEffect(() => {
    if (voiceMode !== "live") {
      stopRecognition();
      closeRealtimeResources();
      return;
    }

    let cancelled = false;
    void (async () => {
      const rtcOk = await connectOpenAIRealtimeIfConfigured();
      if (cancelled || rtcOk) return;

      const Ctor = getSpeechRecognitionCtor();
      if (!Ctor) return;
      const rec = new Ctor();
      rec.continuous = true;
      rec.interimResults = true;
      rec.lang = "en-US";
      setVoiceStatus("listening");
      void startAudioMeter();

      rec.onresult = (event) => {
        // Echo Guard: discard microphone input while Socrates is talking
        if (isSpeakingRef.current) return;
        let finalSeg = "";
        let interimSeg = "";
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const item = event.results[i];
          if (item.isFinal) finalSeg += `${item[0].transcript} `;
          else interimSeg += item[0].transcript;
        }
        setInterimText(interimSeg.trim());
        if (finalSeg.trim()) {
          setInterimText("");
          void submitStudentUtterance(finalSeg.trim(), true);
        }
      };
      rec.onerror = () => {
        stopAudioMeter();
        setVoiceStatus("idle");
      };
      rec.onend = () => {
        if (!cancelled && useStudioStore.getState().voice_mode === "live") {
          try {
            rec.start();
          } catch {
            setVoiceStatus("idle");
          }
        }
      };
      recognitionRef.current = rec;
      try {
        rec.start();
      } catch {
        stopAudioMeter();
        setVoiceStatus("idle");
      }
    })();

    return () => {
      cancelled = true;
      stopRecognition();
      closeRealtimeResources();
      stopAudioMeter();
      setRealtimeConnected(false);
      setInterimText("");
      setVoiceStatus("idle");
    };
  }, [
    closeRealtimeResources,
    connectOpenAIRealtimeIfConfigured,
    setVoiceStatus,
    startAudioMeter,
    stopAudioMeter,
    stopRecognition,
    submitStudentUtterance,
    voiceMode,
  ]);

  useEffect(() => {
    return () => {
      stopSpeaking();
      stopMediaRecorderFallback();
    };
  }, [stopMediaRecorderFallback, stopSpeaking]);

  return {
    voiceMode,
    voiceStatus,
    interimText,
    audioLevel,
    voiceMuted,
    realtimeConnected: voiceMode === "live" && realtimeConnected,
    speechSupported: speechSupported || micSupported,
    startPushToTalk,
    stopPushToTalk,
    handlePttPointerUp,
    submitStudentUtterance,
    speakText,
    stopSpeaking,
    toggleMute,
  };
}
