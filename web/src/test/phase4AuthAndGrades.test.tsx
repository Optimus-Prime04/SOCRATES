import React from "react";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { UnifiedModuleSpecSchema } from "@contracts/moduleSpec";
import HomePage from "@/app/page";
import * as firebaseClient from "@/lib/auth/firebaseClient";
import { decodeGoogleJwtCredential } from "@/lib/auth/googleAuth";
import {
  CURRICULUM_MODULES,
  getModulesForGrade,
  getSyllabusForGrade,
} from "@/lib/curriculum";
import {
  evaluateSourceEquations,
  sampleParametricCurve,
} from "@/lib/math/evalMath";
import { useStudioStore } from "@/store/useStudioStore";

describe("Phase 4: Real-Time Auth, Grade 10/11/12 NCERT Portion, and Animated Labs", () => {
  beforeEach(() => {
    window.localStorage.clear();
    useStudioStore.setState({
      auth_token: null,
      auth_user: null,
      auth_progress: {},
      realtime_auth_connected: false,
      selected_grade: null,
      active_screen: "auth",
      active_nav_tab: "explore",
    });
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("validates all 12 Grade 10, 11, and 12 curriculum labs and official NCERT syllabus portions", () => {
    expect(getModulesForGrade(10)).toHaveLength(4);
    expect(getModulesForGrade(11)).toHaveLength(4);
    expect(getModulesForGrade(12)).toHaveLength(4);

    expect(getSyllabusForGrade(10).length).toBeGreaterThanOrEqual(10);
    expect(getSyllabusForGrade(11).length).toBeGreaterThanOrEqual(10);
    expect(getSyllabusForGrade(12).length).toBeGreaterThanOrEqual(8);

    for (const item of CURRICULUM_MODULES) {
      expect(UnifiedModuleSpecSchema.safeParse(item.spec).success).toBe(true);
      const defaults: Record<string, number> = {};
      for (const v of item.spec.variables) defaults[v.id] = v.default;
      const outputs = evaluateSourceEquations(item.spec.source_equations, defaults);
      expect(
        outputs.every((o) => o.value !== null && Number.isFinite(o.value)),
      ).toBe(true);

      for (const curve of item.spec.scene_3d_spec.parametric_curves) {
        const pts = sampleParametricCurve(curve, defaults);
        expect(pts.length).toBe(curve.samples);
        expect(
          pts.every(([x, y, z]) => [x, y, z].every(Number.isFinite)),
        ).toBe(true);
      }
    }
  });

  it("decodes Google JWT credentials cleanly", () => {
    const payload = btoa(
      JSON.stringify({
        sub: "google-uid-123",
        name: "Maya Patel",
        email: "maya.patel@gmail.com",
        picture: "https://example.com/avatar.png",
      }),
    )
      .replace(/\+/g, "-")
      .replace(/\//g, "_")
      .replace(/=+$/, "");
    const user = decodeGoogleJwtCredential(`header.${payload}.sig`);
    expect(user).toEqual({
      id: "google-uid-123",
      name: "Maya Patel",
      email: "maya.patel@gmail.com",
      avatar_url: "https://example.com/avatar.png",
      provider: "google",
    });
  });

  it("checks identifier live, registers real account, picks Grade 10/11/12 NCERT labs, and launches 3D lab", async () => {
    const mockFetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.endsWith("/api/auth/config")) {
        return new Response(
          JSON.stringify({
            google_oauth_enabled: false,
            google_client_id: "",
            modes: ["google_oauth", "credentials"],
            realtime_stream: true,
          }),
          { status: 200 },
        );
      }
      if (url.endsWith("/api/auth/check-identifier")) {
        return new Response(
          JSON.stringify({
            exists: false,
            provider: null,
            display_name: null,
          }),
          { status: 200 },
        );
      }
      if (url.endsWith("/api/auth/register")) {
        const body = JSON.parse(String(init?.body ?? "{}")) as {
          full_name: string;
          identifier: string;
          grade: number | null;
        };
        return new Response(
          JSON.stringify({
            access_token: "signed.live.token",
            user: {
              id: "usr_123",
              name: body.full_name || "Riya Nair",
              email: body.identifier,
              avatar_url: null,
              provider: "credentials",
            },
            selected_grade: body.grade ?? null,
            progress: {},
          }),
          { status: 200 },
        );
      }
      if (url.endsWith("/api/auth/profile")) {
        const body = JSON.parse(String(init?.body ?? "{}")) as {
          selected_grade: number;
        };
        return new Response(
          JSON.stringify({ selected_grade: body.selected_grade }),
          { status: 200 },
        );
      }
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    });

    vi.stubGlobal("fetch", mockFetch);

    render(<HomePage />);

    // 1. Lands on split login screen
    expect(screen.getByText(/Welcome back/i)).toBeInTheDocument();

    // Clicking Google without Firebase/Google Client ID does NOT spoof auth
    fireEvent.click(
      screen.getByRole("button", { name: /Continue with Google/i }),
    );
    expect(
      screen.getByText(/To open a live Google popup, add your Firebase Web App keys/i),
    ).toBeInTheDocument();

    // 2. Real-time check-identifier flow -> new account creates password & registers
    const emailInput = screen.getByPlaceholderText(/Enter email or username/i);
    fireEvent.change(emailInput, { target: { value: "riya.nair@gmail.com" } });
    fireEvent.click(screen.getByRole("button", { name: /^Continue$/i }));

    expect(await screen.findByText(/Create your account/i)).toBeInTheDocument();

    fireEvent.change(screen.getByPlaceholderText(/Full name/i), {
      target: { value: "Riya Nair" },
    });
    fireEvent.change(screen.getByPlaceholderText(/Create password/i), {
      target: { value: "socrates2026" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Create account/i }));

    // 3. Transitions to Grade 10 / 11 / 12 selector
    expect(
      await screen.findByText(/Choose your grade focus/i),
    ).toBeInTheDocument();
    expect(screen.getByText(/Welcome, Riya Nair/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Select Grade 10/i }));
    await waitFor(() => {
      expect(
        screen.getByText(/Interactive 3D Labs · Grade 10/i),
      ).toBeInTheDocument();
    });
    expect(
      screen.getByText(/Mastery Donut & Doubt Check · Grade 10/i),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("img", { name: /Grade 10 mastery/i }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Verified \(0\)/i)).toBeInTheDocument();
    expect(
      screen.getAllByText(/Light: Refraction & Snell's Law/i).length,
    ).toBeGreaterThanOrEqual(1);

    // Check Notifications popover opens cleanly
    fireEvent.click(screen.getByRole("button", { name: /^Notifications$/i }));
    expect(
      screen.getByRole("region", { name: /Study activity notifications/i }),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /^Notifications$/i }));

    // Verify Photo-to-3D upload modal opens cleanly from Doubt Clinic & portals to document.body
    fireEvent.click(screen.getByRole("button", { name: /^Photo to 3D$/i }));
    const dialog = screen.getByRole("dialog", { name: /Photo to 3D Experiment/i });
    expect(dialog).toBeInTheDocument();
    expect(dialog.parentElement).toBe(document.body);
    expect(
      screen.getByRole("button", { name: /Snap Sample Diagram/i }),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Optics Refraction/i }));
    expect(
      screen.getByDisplayValue(/Snell law refraction in glass slab/i),
    ).toBeInTheDocument();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(
      screen.queryByRole("dialog", { name: /Photo to 3D Experiment/i }),
    ).not.toBeInTheDocument();

    // Switch grade to Grade 12
    fireEvent.click(screen.getByRole("button", { name: /Change grade/i }));
    fireEvent.click(screen.getByRole("button", { name: /Select Grade 12/i }));
    expect(
      await screen.findByText(/Interactive 3D Labs · Grade 12/i),
    ).toBeInTheDocument();
    expect(
      screen.getAllByText(/Alternating Current: Series LCR Resonance/i).length,
    ).toBeGreaterThanOrEqual(1);

    // Launch first Grade 12 Lab -> 3-Pane Studio
    fireEvent.click(screen.getAllByRole("button", { name: /Open Lab/i })[0]);
    expect(await screen.findByText(/Source notes/i)).toBeInTheDocument();
    expect(screen.getByText(/Concept map/i)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Hold to Speak/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Mute Socrates voice/i }),
    ).toBeInTheDocument();
  }, 20000);

  it("supports returning user password login and invalid password error", async () => {
    const mockFetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.endsWith("/api/auth/config")) {
        return new Response(
          JSON.stringify({
            google_oauth_enabled: false,
            google_client_id: "",
            modes: ["google_oauth", "credentials"],
            realtime_stream: true,
          }),
          { status: 200 },
        );
      }
      if (url.endsWith("/api/auth/check-identifier")) {
        return new Response(
          JSON.stringify({
            exists: true,
            provider: "credentials",
            display_name: "Aarav Verma",
          }),
          { status: 200 },
        );
      }
      if (url.endsWith("/api/auth/login")) {
        const body = JSON.parse(String(init?.body ?? "{}")) as {
          password: string;
        };
        if (body.password !== "correctpass") {
          return new Response(
            JSON.stringify({ detail: "Invalid email/username or password." }),
            { status: 401 },
          );
        }
        return new Response(
          JSON.stringify({
            access_token: "signed.live.token2",
            user: {
              id: "usr_456",
              name: "Aarav Verma",
              email: "aarav@gmail.com",
              avatar_url: null,
              provider: "credentials",
            },
            selected_grade: 11,
            progress: {},
          }),
          { status: 200 },
        );
      }
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    });
    vi.stubGlobal("fetch", mockFetch);

    render(<HomePage />);
    fireEvent.change(screen.getByPlaceholderText(/Enter email or username/i), {
      target: { value: "aarav@gmail.com" },
    });
    fireEvent.click(screen.getByRole("button", { name: /^Continue$/i }));

    expect(await screen.findByText(/Welcome back, Aarav/i)).toBeInTheDocument();

    fireEvent.change(screen.getByPlaceholderText(/Enter password/i), {
      target: { value: "badpass" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Sign in/i }));
    expect(
      await screen.findByText(/Invalid email\/username or password/i),
    ).toBeInTheDocument();

    fireEvent.change(screen.getByPlaceholderText(/Enter password/i), {
      target: { value: "correctpass" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Sign in/i }));

    expect(
      await screen.findByText(/Interactive 3D Labs · Grade 11/i),
    ).toBeInTheDocument();
  }, 20000);

  it("wires live Firebase onAuthStateChanged + Google popup when Firebase config is present", async () => {
    const fakeAuth = { name: "mock-firebase-auth" } as unknown as ReturnType<
      typeof firebaseClient.getFirebaseAuthInstance
    >;
    vi.spyOn(firebaseClient, "getFirebaseAuthInstance").mockReturnValue(fakeAuth);
    vi.spyOn(firebaseClient, "subscribeFirebaseAuthState").mockImplementation(
      () => () => {},
    );
    vi.spyOn(firebaseClient, "signInWithFirebaseGooglePopup").mockResolvedValue(
      {
        uid: "fb-uid-777",
        email: "devika.rao@gmail.com",
        displayName: "Devika Rao",
        photoURL: null,
        getIdToken: async () => "mock-firebase-id-token",
      } as unknown as Awaited<
        ReturnType<typeof firebaseClient.signInWithFirebaseGooglePopup>
      >,
    );

    const mockFetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith("/api/auth/config")) {
        return new Response(
          JSON.stringify({
            auth_mode: "firebase",
            firebase_enabled: true,
            firebase_config: {
              apiKey: "test-key",
              authDomain: "test.firebaseapp.com",
              projectId: "test-proj",
              appId: "1:123:web:abc",
            },
            google_oauth_enabled: true,
            google_client_id: "",
            modes: ["firebase_google", "firebase_email", "credentials"],
            realtime_stream: true,
          }),
          { status: 200 },
        );
      }
      if (url.endsWith("/api/auth/firebase")) {
        return new Response(
          JSON.stringify({
            access_token: "signed.fb.session",
            user: {
              id: "goog_fb-uid-777",
              name: "Devika Rao",
              email: "devika.rao@gmail.com",
              avatar_url: null,
              provider: "google",
            },
            selected_grade: 12,
            progress: {},
          }),
          { status: 200 },
        );
      }
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    });
    vi.stubGlobal("fetch", mockFetch);

    const { container } = render(<HomePage />);

    await waitFor(() => {
      expect(firebaseClient.getFirebaseAuthInstance).toHaveBeenCalled();
    });
    expect(
      screen.queryByText(/Firebase Live|Live Auth/i),
    ).not.toBeInTheDocument();
    const heroVideo = container.querySelector("video");
    expect(heroVideo).not.toBeNull();
    expect(heroVideo?.querySelector("source")?.getAttribute("src")).toBe(
      "/videos/login-hero.mp4",
    );

    fireEvent.click(
      screen.getByRole("button", { name: /Continue with Google/i }),
    );

    expect(
      await screen.findByText(/Interactive 3D Labs · Grade 12/i),
    ).toBeInTheDocument();
    expect(screen.getByText(/Devika Rao/i)).toBeInTheDocument();
  }, 20000);
});
