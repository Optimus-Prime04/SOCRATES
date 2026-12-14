import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getBackendUrl } from "@/lib/auth/googleAuth";

vi.mock("next/server", async () => {
  const actual = await vi.importActual<typeof import("next/server")>(
    "next/server",
  );
  return {
    ...actual,
    connection: vi.fn(async () => undefined),
  };
});

describe("Vercel Services routing and runtime bindings", () => {
  const originalBackendUrl = process.env.BACKEND_URL;
  const originalPublicBackendUrl = process.env.NEXT_PUBLIC_BACKEND_URL;

  beforeEach(() => {
    delete process.env.BACKEND_URL;
    delete process.env.NEXT_PUBLIC_BACKEND_URL;
  });

  afterEach(() => {
    if (originalBackendUrl === undefined) {
      delete process.env.BACKEND_URL;
    } else {
      process.env.BACKEND_URL = originalBackendUrl;
    }
    if (originalPublicBackendUrl === undefined) {
      delete process.env.NEXT_PUBLIC_BACKEND_URL;
    } else {
      process.env.NEXT_PUBLIC_BACKEND_URL = originalPublicBackendUrl;
    }
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("uses same-origin /api relative paths in the browser when NEXT_PUBLIC_BACKEND_URL is unset", () => {
    expect(getBackendUrl()).toBe("");
    process.env.NEXT_PUBLIC_BACKEND_URL = "https://custom.example.com///";
    expect(getBackendUrl()).toBe("https://custom.example.com");
  });

  it("returns 500 when BACKEND_URL service binding is missing at runtime", async () => {
    const { GET } = await import("@/app/api/[...path]/route");
    const req = new NextRequest("http://localhost:3000/api/auth/config");
    const res = await GET(req, {
      params: Promise.resolve({ path: ["auth", "config"] }),
    });
    expect(res.status).toBe(500);
    const body = (await res.json()) as { detail: string };
    expect(body.detail).toContain("BACKEND_URL");
  });

  it("proxies GET and POST requests to the bound BACKEND_URL service cleanly", async () => {
    process.env.BACKEND_URL = "http://127.0.0.1:49200";
    const capturedCalls: Array<{ url: string; method: string; auth: string | null }> = [];
    const mockFetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const headers = new Headers(init?.headers);
      capturedCalls.push({
        url: String(input),
        method: init?.method ?? "GET",
        auth: headers.get("authorization"),
      });
      return new Response(JSON.stringify({ status: "ok" }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    });
    vi.stubGlobal("fetch", mockFetch);

    const { GET, POST } = await import("@/app/api/[...path]/route");

    const getReq = new NextRequest(
      "http://localhost:3000/api/auth/config?grade=10",
      {
        headers: { authorization: "Bearer test-token" },
      },
    );
    const getRes = await GET(getReq, {
      params: Promise.resolve({ path: ["auth", "config"] }),
    });
    expect(getRes.status).toBe(200);
    expect(capturedCalls[0]).toEqual({
      url: "http://127.0.0.1:49200/api/auth/config?grade=10",
      method: "GET",
      auth: "Bearer test-token",
    });

    const postReq = new NextRequest("http://localhost:3000/api/socrates/turn", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ student_text: "Angle 45 maximizes range" }),
    });
    const postRes = await POST(postReq, {
      params: Promise.resolve({ path: ["socrates", "turn"] }),
    });
    expect(postRes.status).toBe(200);
    expect(capturedCalls[1]?.url).toBe(
      "http://127.0.0.1:49200/api/socrates/turn",
    );
    expect(capturedCalls[1]?.method).toBe("POST");
  });
});
