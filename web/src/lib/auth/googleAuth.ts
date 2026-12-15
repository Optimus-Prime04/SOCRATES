import {
  resolveFirebaseConfig,
  type FirebaseWebConfig,
} from "@/lib/auth/firebaseClient";

export type GradeLevel = 10 | 11 | 12;

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  username?: string | null;
  avatar_url: string | null;
  provider: "google" | "credentials" | "firebase";
}

export type AuthProgressMap = Record<string, Record<string, string>>;

export interface AuthSession {
  access_token: string;
  user: AuthUser;
  selected_grade: GradeLevel | null;
  progress: AuthProgressMap;
}

export interface AuthConfig {
  auth_mode?: "firebase" | "credentials_realtime";
  firebase_enabled?: boolean;
  firebase_config?: FirebaseWebConfig | null;
  google_oauth_enabled: boolean;
  google_client_id: string;
  modes: string[];
  realtime_stream: boolean;
}

export interface IdentifierCheckResult {
  exists: boolean;
  provider: "google" | "credentials" | null;
  display_name: string | null;
  email?: string;
}

export interface RealtimeAuthEvent {
  event:
    | "connected"
    | "session_verified"
    | "grade_updated"
    | "progress_updated"
    | "signed_out";
  selected_grade?: GradeLevel | null;
  progress?: AuthProgressMap;
  payload?: {
    selected_grade?: GradeLevel | null;
    progress?: AuthProgressMap;
    module_id?: string;
    node_id?: string;
    status?: string;
    reason?: string;
  };
}

export const GOOGLE_CLIENT_ID =
  process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID?.trim() ?? "";

export function getBackendUrl(): string {
  if (typeof window === "undefined") {
    const bound = process.env.BACKEND_URL?.trim();
    if (bound) {
      return bound.replace(/\/+$/, "");
    }
  }
  const configured = process.env.NEXT_PUBLIC_BACKEND_URL?.trim();
  if (configured) {
    return configured.replace(/\/+$/, "");
  }
  return "";
}

export const BACKEND_URL = getBackendUrl();

const STORAGE_SESSION_KEY = "socrates_auth_session_v2";
const BROADCAST_CHANNEL_NAME = "socrates_auth_sync_v1";

export function decodeGoogleJwtCredential(credential: string): AuthUser | null {
  try {
    const parts = credential.split(".");
    if (parts.length < 2) return null;
    const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
    const json = atob(padded);
    const payload = JSON.parse(json) as {
      sub?: string;
      name?: string;
      email?: string;
      picture?: string;
    };
    if (!payload.email) return null;
    return {
      id: payload.sub ?? payload.email,
      name: payload.name ?? payload.email.split("@")[0],
      email: payload.email,
      avatar_url: payload.picture ?? null,
      provider: "google",
    };
  } catch {
    return null;
  }
}

export function loadPersistedSession(): AuthSession | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AuthSession;
    if (!parsed?.access_token || !parsed?.user?.email) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function persistAuthSession(session: AuthSession | null): void {
  if (typeof window === "undefined") return;
  try {
    if (session) {
      window.localStorage.setItem(STORAGE_SESSION_KEY, JSON.stringify(session));
    } else {
      window.localStorage.removeItem(STORAGE_SESSION_KEY);
    }
  } catch {
    // Ignore storage quota errors
  }
}

export function broadcastAuthSync(event: RealtimeAuthEvent): void {
  if (typeof window === "undefined" || typeof BroadcastChannel === "undefined") {
    return;
  }
  try {
    const ch = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
    ch.postMessage(event);
    ch.close();
  } catch {
    // Ignore BroadcastChannel unavailability
  }
}

async function parseErrorDetail(res: Response, fallback: string): Promise<string> {
  try {
    const data = (await res.json()) as { detail?: string };
    return data.detail || fallback;
  } catch {
    return fallback;
  }
}

export async function fetchAuthConfig(): Promise<AuthConfig> {
  try {
    const res = await fetch(`${getBackendUrl()}/api/auth/config`, {
      cache: "no-store",
    });
    if (res.ok) {
      const data = (await res.json()) as AuthConfig;
      const clientId = data.google_client_id || GOOGLE_CLIENT_ID;
      const fbConfig = resolveFirebaseConfig(data.firebase_config);
      const fbEnabled = Boolean(fbConfig);
      return {
        ...data,
        auth_mode: fbEnabled ? "firebase" : "credentials_realtime",
        firebase_enabled: fbEnabled,
        firebase_config: fbConfig,
        google_client_id: clientId,
        google_oauth_enabled: Boolean(clientId) || fbEnabled,
      };
    }
  } catch {
    // Fallback to env config
  }
  const envFb = resolveFirebaseConfig(null);
  return {
    auth_mode: envFb ? "firebase" : "credentials_realtime",
    firebase_enabled: Boolean(envFb),
    firebase_config: envFb,
    google_oauth_enabled: Boolean(GOOGLE_CLIENT_ID) || Boolean(envFb),
    google_client_id: GOOGLE_CLIENT_ID,
    modes: envFb ? ["firebase_google", "firebase_email", "credentials"] : ["google_oauth", "credentials"],
    realtime_stream: false,
  };
}

export async function checkAuthIdentifier(
  identifier: string,
): Promise<IdentifierCheckResult> {
  const res = await fetch(`${getBackendUrl()}/api/auth/check-identifier`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ identifier }),
  });
  if (!res.ok) {
    throw new Error(await parseErrorDetail(res, "Unable to verify identifier."));
  }
  return (await res.json()) as IdentifierCheckResult;
}

export async function registerWithCredentials(input: {
  full_name: string;
  identifier: string;
  password: string;
  grade?: GradeLevel | null;
}): Promise<AuthSession> {
  const res = await fetch(`${getBackendUrl()}/api/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  if (!res.ok) {
    throw new Error(await parseErrorDetail(res, "Registration failed."));
  }
  const session = (await res.json()) as AuthSession;
  persistAuthSession(session);
  return session;
}

export async function loginWithCredentials(input: {
  identifier: string;
  password: string;
}): Promise<AuthSession> {
  const res = await fetch(`${getBackendUrl()}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  if (!res.ok) {
    throw new Error(await parseErrorDetail(res, "Invalid credentials."));
  }
  const session = (await res.json()) as AuthSession;
  persistAuthSession(session);
  return session;
}

export async function verifyGoogleCredential(input: {
  id_token?: string;
  access_token?: string;
}): Promise<AuthSession> {
  const res = await fetch(`${getBackendUrl()}/api/auth/google`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  if (!res.ok) {
    throw new Error(await parseErrorDetail(res, "Google authentication failed."));
  }
  const session = (await res.json()) as AuthSession;
  persistAuthSession(session);
  return session;
}

export async function syncFirebaseTokenWithBackend(
  id_token: string,
): Promise<AuthSession> {
  const res = await fetch(`${getBackendUrl()}/api/auth/firebase`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ id_token }),
  });
  if (!res.ok) {
    throw new Error(
      await parseErrorDetail(res, "Firebase token verification failed."),
    );
  }
  const session = (await res.json()) as AuthSession;
  persistAuthSession(session);
  return session;
}

export async function fetchCurrentSession(
  token: string,
): Promise<Omit<AuthSession, "access_token"> | null> {
  const res = await fetch(`${getBackendUrl()}/api/auth/me`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: "no-store",
  });
  if (res.status === 401) return null;
  if (!res.ok) {
    throw new Error(await parseErrorDetail(res, "Session validation error."));
  }
  return (await res.json()) as Omit<AuthSession, "access_token">;
}

export async function syncGradePreference(
  token: string,
  grade: GradeLevel,
): Promise<void> {
  if (!token || token === "judge_demo_session") return;
  const res = await fetch(`${getBackendUrl()}/api/auth/profile`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ selected_grade: grade }),
  });
  if (res.ok) {
    broadcastAuthSync({ event: "grade_updated", selected_grade: grade });
  }
}

export async function syncNodeProgress(
  token: string,
  payload: {
    module_id: string;
    node_id: string;
    status: string;
    evidence_quote?: string | null;
  },
): Promise<AuthProgressMap | null> {
  if (!token || token === "judge_demo_session") return null;
  const res = await fetch(`${getBackendUrl()}/api/auth/progress`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  });
  if (!res.ok) return null;
  const data = (await res.json()) as { progress: AuthProgressMap };
  broadcastAuthSync({ event: "progress_updated", progress: data.progress });
  return data.progress;
}

export async function logoutSession(token: string | null): Promise<void> {
  persistAuthSession(null);
  broadcastAuthSync({ event: "signed_out" });
  if (!token || token === "judge_demo_session") return;
  try {
    await fetch(`${getBackendUrl()}/api/auth/logout`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
    });
  } catch {
    // Best-effort token revocation
  }
}

export function subscribeAuthStream(
  token: string,
  onEvent: (event: RealtimeAuthEvent) => void,
  onStatusChange?: (connected: boolean) => void,
): () => void {
  let eventSource: EventSource | null = null;
  let channel: BroadcastChannel | null = null;

  if (typeof BroadcastChannel !== "undefined") {
    try {
      channel = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
      channel.onmessage = (msg: MessageEvent<RealtimeAuthEvent>) => {
        if (msg.data?.event) {
          onEvent(msg.data);
        }
      };
    } catch {
      channel = null;
    }
  }

  if (typeof EventSource !== "undefined" && token) {
    try {
      const url = `${getBackendUrl()}/api/auth/stream?token=${encodeURIComponent(token)}`;
      eventSource = new EventSource(url);
      eventSource.onopen = () => onStatusChange?.(true);
      eventSource.onerror = () => onStatusChange?.(false);

      const handleTyped = (type: RealtimeAuthEvent["event"]) => (ev: MessageEvent) => {
        try {
          const parsed = JSON.parse(ev.data) as RealtimeAuthEvent;
          onEvent({ ...parsed, event: type });
        } catch {
          onEvent({ event: type });
        }
      };

      eventSource.addEventListener("connected", handleTyped("connected"));
      eventSource.addEventListener("session_verified", handleTyped("session_verified"));
      eventSource.addEventListener("grade_updated", handleTyped("grade_updated"));
      eventSource.addEventListener("progress_updated", handleTyped("progress_updated"));
      eventSource.addEventListener("signed_out", handleTyped("signed_out"));
    } catch {
      onStatusChange?.(false);
    }
  }

  return () => {
    eventSource?.close();
    channel?.close();
    onStatusChange?.(false);
  };
}
