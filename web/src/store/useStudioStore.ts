import { create, type StoreApi, type UseBoundStore } from "zustand";
import {
  UnifiedModuleSpecSchema,
  type Focus3DElementArgs,
  type NodeMasteryStatus,
  type ThemePalette,
  type UnifiedModuleSpec,
  type UnlockNextMissionArgs,
  type UpdateNodeMasteryArgs,
} from "@contracts/moduleSpec";
import projectileMotionRaw from "@fixtures/projectile_motion.json";

import { signOutFirebaseIfActive } from "@/lib/auth/firebaseClient";
import {
  logoutSession,
  persistAuthSession,
  syncGradePreference,
  syncNodeProgress,
  type AuthProgressMap,
  type AuthSession,
  type AuthUser,
  type GradeLevel,
  type RealtimeAuthEvent,
} from "@/lib/auth/googleAuth";

export type ParamSource = "manual" | "voice_agent" | "mission_reveal" | "replay";
export type VoiceMode = "ptt" | "live" | "text";
export type VoiceStatus = "idle" | "listening" | "thinking" | "speaking";
export type AppScreen = "auth" | "grade_select" | "dashboard" | "lab";

export interface TranscriptEntry {
  id: string;
  speaker: "student" | "socrates" | "system";
  text: string;
  timestamp: string;
  tool_badges?: string[];
}

export interface ToolAuditEntry {
  id: string;
  tool_name: string;
  accepted: boolean;
  summary: string;
  timestamp: string;
}

export interface MissionAttempt {
  selected_index: number;
  is_correct: boolean;
}

export interface StudioState {
  auth_token: string | null;
  auth_user: AuthUser | null;
  auth_progress: AuthProgressMap;
  realtime_auth_connected: boolean;
  session_epoch: number;
  selected_grade: GradeLevel | null;
  active_screen: AppScreen;
  active_nav_tab: "explore" | "doubts" | "labs";

  module_spec: UnifiedModuleSpec;
  lab_params: Record<string, number>;
  previous_lab_params: Record<string, number> | null;
  last_param_source: ParamSource;
  highlighted_variable: string | null;
  param_change_reason: string | null;

  selected_node_id: string | null;
  hovered_node_id: string | null;
  focused_3d_part_id: string | null;
  camera_preset: string;
  camera_fly_nonce: number;
  active_3d_annotation: { part_id: string | null; text: string } | null;
  explode_factor: number;
  show_3d_labels: boolean;
  is_animating: boolean;
  active_view_mode: "3d_diagram" | "2d_lab";

  active_mission_id: string | null;
  unlocked_mission_ids: string[];
  completed_mission_ids: string[];
  mission_predictions: Record<string, MissionAttempt>;
  mission_locked: boolean;

  voice_mode: VoiceMode;
  voice_status: VoiceStatus;
  transcript: TranscriptEntry[];
  tool_audit_log: ToolAuditEntry[];
  theme_override: ThemePalette | null;
  showcase_auto_start: boolean;

  // Actions
  loadModule: (spec: UnifiedModuleSpec) => void;
  setManualParam: (varId: string, value: number) => void;
  applyScenarioPreset: (
    params: Record<string, number>,
    highlightVariable: string | null,
    reason: string,
  ) => void;
  applyVoiceParams: (
    params: Record<string, number>,
    highlightVariable: string | null,
    reason: string,
    source?: ParamSource,
  ) => void;
  updateNodeMastery: (args: UpdateNodeMasteryArgs) => void;
  focus3DElement: (args: Focus3DElementArgs) => void;
  unlockNextMission: (args: UnlockNextMissionArgs) => void;
  submitMissionPrediction: (missionId: string, choiceIndex: number) => void;
  setMissionLocked: (locked: boolean) => void;
  selectNode: (nodeId: string | null) => void;
  setHoveredNode: (nodeId: string | null) => void;
  setVoiceMode: (mode: VoiceMode) => void;
  setVoiceStatus: (status: VoiceStatus) => void;
  appendTranscript: (
    entry: Omit<TranscriptEntry, "id" | "timestamp"> & {
      id?: string;
      timestamp?: string;
    },
  ) => void;
  logToolAudit: (
    entry: Omit<ToolAuditEntry, "id" | "timestamp"> & {
      id?: string;
      timestamp?: string;
    },
  ) => void;
  setExplodeFactor: (value: number) => void;
  setShow3DLabels: (show: boolean) => void;
  setIsAnimating: (animating: boolean) => void;
  setActiveViewMode: (mode: "3d_diagram" | "2d_lab") => void;
  setCameraPreset: (preset: string) => void;
  resetCameraView: () => void;
  setThemeOverride: (palette: ThemePalette | null) => void;
  resetAllNodeStatuses: (status?: NodeMasteryStatus) => void;
  togglePinComparison: () => void;
  resetLabParams: () => void;
  signInWithSession: (session: AuthSession) => void;
  setRealtimeAuthConnected: (connected: boolean) => void;
  applyRealtimeAuthEvent: (event: RealtimeAuthEvent) => void;
  signOut: () => void;
  selectGrade: (grade: GradeLevel) => void;
  openGradeSelector: () => void;
  setActiveScreen: (screen: AppScreen) => void;
  setActiveNavTab: (tab: "explore" | "doubts" | "labs") => void;
  openLabModule: (
    spec: UnifiedModuleSpec,
    options?: { startShowcase?: boolean },
  ) => void;
  clearShowcaseAutoStart: () => void;
}

export function buildDefaultParams(spec: UnifiedModuleSpec): Record<string, number> {
  const params: Record<string, number> = {};
  for (const v of spec.variables) {
    params[v.id] = v.default;
  }
  return params;
}

export function clampParam(
  spec: UnifiedModuleSpec,
  varId: string,
  rawValue: number,
): number {
  const def = spec.variables.find((v) => v.id === varId);
  if (!def) return rawValue;
  return Math.min(def.max, Math.max(def.min, rawValue));
}

function makeId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

export const DEFAULT_MODULE_SPEC: UnifiedModuleSpec =
  UnifiedModuleSpecSchema.parse(projectileMotionRaw);

export function createStudioStore(
  initialSpec: UnifiedModuleSpec = DEFAULT_MODULE_SPEC,
): UseBoundStore<StoreApi<StudioState>> {
  const validated = UnifiedModuleSpecSchema.parse(initialSpec);
  const firstMission = validated.prediction_missions[0]?.id ?? null;

  return create<StudioState>((set, get) => ({
    auth_token: null,
    auth_user: null,
    auth_progress: {},
    realtime_auth_connected: false,
    session_epoch: 0,
    selected_grade: null,
    active_screen: "auth",
    active_nav_tab: "explore",

    module_spec: validated,
    lab_params: buildDefaultParams(validated),
    previous_lab_params: null,
    last_param_source: "manual",
    highlighted_variable: null,
    param_change_reason: null,

    selected_node_id: null,
    hovered_node_id: null,
    focused_3d_part_id: null,
    camera_preset: validated.scene_3d_spec.default_camera_preset,
    camera_fly_nonce: 0,
    active_3d_annotation: null,
    explode_factor: 0,
    show_3d_labels: true,
    is_animating: true,
    active_view_mode:
      validated.visual_mode === "2d_lab" ? "2d_lab" : "3d_diagram",

    active_mission_id: firstMission,
    unlocked_mission_ids: firstMission ? [firstMission] : [],
    completed_mission_ids: [],
    mission_predictions: {},
    mission_locked: false,

    voice_mode: "ptt",
    voice_status: "idle",
    transcript: [
      {
        id: "welcome_msg",
        speaker: "socrates",
        text: `Welcome to ${validated.title}. Explain in your own words how ${validated.concept_graph.nodes[0]?.label ?? "this system"} works, or try the Demo Misconception Replay.`,
        timestamp: new Date().toISOString(),
      },
    ],
    tool_audit_log: [],
    theme_override: null,
    showcase_auto_start: false,

    loadModule: (spec) => {
      const parsed = UnifiedModuleSpecSchema.parse(spec);
      const firstM = parsed.prediction_missions[0]?.id ?? null;
      const savedNodeStatuses = get().auth_progress[parsed.module_id];
      const hydratedSpec: UnifiedModuleSpec =
        savedNodeStatuses && Object.keys(savedNodeStatuses).length > 0
          ? {
              ...parsed,
              concept_graph: {
                ...parsed.concept_graph,
                nodes: parsed.concept_graph.nodes.map((node) => {
                  const s = savedNodeStatuses[node.id];
                  const nextStatus: NodeMasteryStatus =
                    s === "untested" ||
                    s === "red" ||
                    s === "amber" ||
                    s === "green"
                      ? s
                      : node.status;
                  return { ...node, status: nextStatus };
                }),
              },
            }
          : parsed;
      set({
        module_spec: hydratedSpec,
        lab_params: buildDefaultParams(hydratedSpec),
        previous_lab_params: null,
        last_param_source: "manual",
        highlighted_variable: null,
        param_change_reason: null,
        selected_node_id: null,
        hovered_node_id: null,
        focused_3d_part_id: null,
        camera_preset: hydratedSpec.scene_3d_spec.default_camera_preset,
        camera_fly_nonce: get().camera_fly_nonce + 1,
        active_3d_annotation: null,
        explode_factor: 0,
        active_view_mode:
          hydratedSpec.visual_mode === "2d_lab" ? "2d_lab" : "3d_diagram",
        active_mission_id: firstM,
        unlocked_mission_ids: firstM ? [firstM] : [],
        completed_mission_ids: [],
        mission_predictions: {},
        mission_locked: false,
        theme_override: null,
        showcase_auto_start: false,
        transcript: [
          {
            id: makeId("welcome"),
            speaker: "socrates",
            text: `Loaded "${hydratedSpec.title}". Walk me through ${hydratedSpec.concept_graph.nodes[0]?.label ?? "the core mechanism"} — what drives the behavior here?`,
            timestamp: new Date().toISOString(),
          },
        ],
        tool_audit_log: [],
      });
    },

    setManualParam: (varId, value) => {
      const { module_spec, lab_params, mission_locked } = get();
      if (mission_locked) return;
      if (!module_spec.variables.some((v) => v.id === varId)) return;
      set({
        lab_params: {
          ...lab_params,
          [varId]: clampParam(module_spec, varId, value),
        },
        last_param_source: "manual",
        highlighted_variable: varId,
        param_change_reason: null,
      });
    },

    applyScenarioPreset: (params, highlightVariable, reason) => {
      const { module_spec, lab_params, mission_locked } = get();
      if (mission_locked) return;
      const next = { ...lab_params };
      for (const [key, val] of Object.entries(params)) {
        if (module_spec.variables.some((v) => v.id === key)) {
          next[key] = clampParam(module_spec, key, val);
        }
      }
      set({
        previous_lab_params: { ...lab_params },
        lab_params: next,
        last_param_source: "manual",
        highlighted_variable: highlightVariable,
        param_change_reason: reason,
      });
    },

    applyVoiceParams: (params, highlightVariable, reason, source = "voice_agent") => {
      const { module_spec, lab_params } = get();
      const next = { ...lab_params };
      for (const [key, val] of Object.entries(params)) {
        if (module_spec.variables.some((v) => v.id === key)) {
          next[key] = clampParam(module_spec, key, val);
        }
      }
      set({
        previous_lab_params: { ...lab_params },
        lab_params: next,
        last_param_source: source,
        highlighted_variable: highlightVariable,
        param_change_reason: reason,
      });
    },

    updateNodeMastery: (args) => {
      const { module_spec, auth_token, auth_progress } = get();
      const updatedNodes = module_spec.concept_graph.nodes.map((node) =>
        node.id === args.node_id
          ? {
              ...node,
              status: args.status,
              evidence_quote: args.evidence_quote,
              missing_concept: args.missing_concept,
            }
          : node,
      );
      const nextProgress: AuthProgressMap = {
        ...auth_progress,
        [module_spec.module_id]: {
          ...(auth_progress[module_spec.module_id] ?? {}),
          [args.node_id]: args.status,
        },
      };
      set({
        module_spec: {
          ...module_spec,
          concept_graph: {
            ...module_spec.concept_graph,
            nodes: updatedNodes,
          },
        },
        auth_progress: nextProgress,
      });

      if (auth_token) {
        void syncNodeProgress(auth_token, {
          module_id: module_spec.module_id,
          node_id: args.node_id,
          status: args.status,
          evidence_quote: args.evidence_quote,
        });
      }
    },

    focus3DElement: (args) => {
      const { module_spec, camera_preset, explode_factor, camera_fly_nonce } =
        get();
      const nextPreset =
        args.camera_preset &&
        Object.prototype.hasOwnProperty.call(
          module_spec.scene_3d_spec.camera_presets,
          args.camera_preset,
        )
          ? args.camera_preset
          : camera_preset;

      set({
        focused_3d_part_id: args.part_id,
        camera_preset: nextPreset,
        camera_fly_nonce: camera_fly_nonce + 1,
        explode_factor:
          args.explode_factor !== null ? args.explode_factor : explode_factor,
        active_3d_annotation: args.annotation_text
          ? { part_id: args.part_id, text: args.annotation_text }
          : null,
      });
    },

    unlockNextMission: (args) => {
      const { unlocked_mission_ids, completed_mission_ids, active_mission_id } =
        get();
      const nextUnlocked = unlocked_mission_ids.includes(args.mission_id)
        ? unlocked_mission_ids
        : [...unlocked_mission_ids, args.mission_id];
      const nextCompleted =
        active_mission_id && !completed_mission_ids.includes(active_mission_id)
          ? [...completed_mission_ids, active_mission_id]
          : completed_mission_ids;
      set({
        active_mission_id: args.mission_id,
        unlocked_mission_ids: nextUnlocked,
        completed_mission_ids: nextCompleted,
      });
    },

    submitMissionPrediction: (missionId, choiceIndex) => {
      const { module_spec, mission_predictions, completed_mission_ids, lab_params } =
        get();
      const mission = module_spec.prediction_missions.find(
        (m) => m.id === missionId,
      );
      if (!mission) return;
      const isCorrect = choiceIndex === mission.correct_choice_index;
      const nextParams = { ...lab_params };
      for (const [k, v] of Object.entries(mission.reveal_params)) {
        if (module_spec.variables.some((item) => item.id === k)) {
          nextParams[k] = clampParam(module_spec, k, v);
        }
      }
      set({
        previous_lab_params: { ...mission.starting_params },
        mission_predictions: {
          ...mission_predictions,
          [missionId]: { selected_index: choiceIndex, is_correct: isCorrect },
        },
        completed_mission_ids: completed_mission_ids.includes(missionId)
          ? completed_mission_ids
          : [...completed_mission_ids, missionId],
        mission_locked: false,
        lab_params: nextParams,
        last_param_source: "mission_reveal",
        param_change_reason: `Prediction reveal: ${mission.prompt}`,
      });
    },

    setMissionLocked: (locked) => set({ mission_locked: locked }),
    selectNode: (nodeId) => set({ selected_node_id: nodeId }),
    setHoveredNode: (nodeId) => set({ hovered_node_id: nodeId }),
    setVoiceMode: (mode) => set({ voice_mode: mode }),
    setVoiceStatus: (status) => set({ voice_status: status }),

    appendTranscript: (entry) =>
      set((state) => ({
        transcript: [
          ...state.transcript.slice(-29),
          {
            id: entry.id ?? makeId("utt"),
            speaker: entry.speaker,
            text: entry.text,
            timestamp: entry.timestamp ?? new Date().toISOString(),
            tool_badges: entry.tool_badges,
          },
        ],
      })),

    logToolAudit: (entry) =>
      set((state) => ({
        tool_audit_log: [
          ...state.tool_audit_log.slice(-49),
          {
            id: entry.id ?? makeId("tool"),
            tool_name: entry.tool_name,
            accepted: entry.accepted,
            summary: entry.summary,
            timestamp: entry.timestamp ?? new Date().toISOString(),
          },
        ],
      })),

    setExplodeFactor: (value) =>
      set({ explode_factor: Math.min(1, Math.max(0, value)) }),
    setShow3DLabels: (show) => set({ show_3d_labels: show }),
    setIsAnimating: (animating) => set({ is_animating: animating }),
    setActiveViewMode: (mode) => set({ active_view_mode: mode }),
    setCameraPreset: (preset) =>
      set((state) => ({
        camera_preset: preset,
        camera_fly_nonce: state.camera_fly_nonce + 1,
      })),
    resetCameraView: () =>
      set((state) => ({
        camera_preset: state.module_spec.scene_3d_spec.default_camera_preset,
        camera_fly_nonce: state.camera_fly_nonce + 1,
        focused_3d_part_id: null,
        active_3d_annotation: null,
      })),
    setThemeOverride: (palette) => set({ theme_override: palette }),

    resetAllNodeStatuses: (status = "untested") =>
      set((state) => ({
        module_spec: {
          ...state.module_spec,
          concept_graph: {
            ...state.module_spec.concept_graph,
            nodes: state.module_spec.concept_graph.nodes.map((n) => ({
              ...n,
              status,
              evidence_quote: null,
              missing_concept: null,
            })),
          },
        },
      })),

    togglePinComparison: () =>
      set((state) => ({
        previous_lab_params: state.previous_lab_params
          ? null
          : { ...state.lab_params },
      })),

    resetLabParams: () =>
      set((state) => ({
        lab_params: buildDefaultParams(state.module_spec),
        previous_lab_params: null,
        last_param_source: "manual",
        highlighted_variable: null,
        param_change_reason: null,
      })),

    signInWithSession: (session) => {
      persistAuthSession(session);
      set((state) => ({
        session_epoch: state.session_epoch + 1,
        auth_token: session.access_token,
        auth_user: session.user,
        auth_progress: session.progress ?? {},
        selected_grade: session.selected_grade ?? null,
        active_screen: session.selected_grade ? "dashboard" : "grade_select",
      }));
    },

    setRealtimeAuthConnected: (connected) =>
      set({ realtime_auth_connected: connected }),

    applyRealtimeAuthEvent: (event) => {
      const state = get();
      if (event.event === "signed_out") {
        persistAuthSession(null);
        set({
          session_epoch: state.session_epoch + 1,
          auth_token: null,
          auth_user: null,
          auth_progress: {},
          selected_grade: null,
          realtime_auth_connected: false,
          active_screen: "auth",
        });
        return;
      }

      const nextGrade =
        event.payload?.selected_grade ??
        event.selected_grade ??
        state.selected_grade;
      const nextProgress =
        event.payload?.progress ?? event.progress ?? state.auth_progress;

      if (state.auth_token && state.auth_user) {
        persistAuthSession({
          access_token: state.auth_token,
          user: state.auth_user,
          selected_grade: nextGrade,
          progress: nextProgress,
        });
      }

      set({
        selected_grade: nextGrade,
        auth_progress: nextProgress,
      });
    },

    signOut: () => {
      const token = get().auth_token;
      void signOutFirebaseIfActive();
      void logoutSession(token);
      set((state) => ({
        session_epoch: state.session_epoch + 1,
        auth_token: null,
        auth_user: null,
        auth_progress: {},
        selected_grade: null,
        realtime_auth_connected: false,
        active_screen: "auth",
      }));
    },

    selectGrade: (grade) => {
      const state = get();
      if (state.auth_token && state.auth_user) {
        persistAuthSession({
          access_token: state.auth_token,
          user: state.auth_user,
          selected_grade: grade,
          progress: state.auth_progress,
        });
        void syncGradePreference(state.auth_token, grade);
      }
      set({
        selected_grade: grade,
        active_screen: "dashboard",
        active_nav_tab: "explore",
      });
    },

    openGradeSelector: () => set({ active_screen: "grade_select" }),

    setActiveScreen: (screen) => set({ active_screen: screen }),

    setActiveNavTab: (tab) => set({ active_nav_tab: tab }),

    openLabModule: (spec, options) => {
      get().loadModule(spec);
      set({
        active_screen: "lab",
        showcase_auto_start: Boolean(options?.startShowcase),
      });
    },

    clearShowcaseAutoStart: () => set({ showcase_auto_start: false }),
  }));
}

export const useStudioStore = createStudioStore();
