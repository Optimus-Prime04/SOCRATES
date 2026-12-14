import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { CURRICULUM_MODULES } from "@/lib/curriculum";
import { CACHED_DEMO_PRESETS } from "@/lib/presets";
import { verifyModuleMathNode } from "@/lib/node3d/mathVerifier";
import {
  buildHarmonicOscillatorSpec,
  runNodeIngestPipeline,
} from "@/lib/node3d/ingestPipeline";
import { POST as ingestJsonPost } from "@/app/api/modules/ingest-json/route";
import { POST as verifyPost } from "@/app/api/modules/verify/route";
import { POST as remixPost } from "@/app/api/modules/remix-theme/route";
import { GET as presetsGet } from "@/app/api/presets/route";
import { computeBlackbodyHeat } from "@/components/lab3d/proceduralMaterials";

describe("Node.js 3D Engine & Realistic Material Helpers", () => {
  it("verifies all curriculum labs and presets deterministically in Node.js mathjs", () => {
    const allSpecs = [
      ...CURRICULUM_MODULES.map((m) => m.spec),
      ...CACHED_DEMO_PRESETS,
      buildHarmonicOscillatorSpec("Damped Spring"),
    ];

    for (const spec of allSpecs) {
      const report = verifyModuleMathNode(spec);
      expect(report.engine).toBe("node-mathjs");
      expect(report.errors).toEqual([]);
      expect(report.passed).toBe(true);
    }
  });

  it("rejects undeclared variables and unsafe syntax in mathjs AST verifier", () => {
    const broken = structuredClone(CACHED_DEMO_PRESETS[0]);
    broken.source_equations[0].expr = "unknown_hack_var * 2";
    const report = verifyModuleMathNode(broken);
    expect(report.passed).toBe(false);
    expect(report.errors.some((e) => e.includes("unknown_hack_var"))).toBe(
      true,
    );
  });

  it("synthesizes and verifies 3D scenes natively via Node.js routes without Python", async () => {
    const ingestReq = new NextRequest("http://localhost/api/modules/ingest-json", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        topic_prompt: "Magnetic field in a solenoid",
        grade: 10,
      }),
    });
    const ingestRes = await ingestJsonPost(ingestReq);
    expect(ingestRes.status).toBe(200);
    const ingestData = (await ingestRes.json()) as {
      runtime: string;
      module_spec: { module_id: string };
      verification_report: { passed: boolean; engine: string };
    };
    expect(ingestData.runtime).toBe("nodejs");
    expect(ingestData.module_spec.module_id).toBe("g10_solenoid_magnetism");
    expect(ingestData.verification_report.passed).toBe(true);
    expect(ingestData.verification_report.engine).toBe("node-mathjs");

    const verifyReq = new NextRequest("http://localhost/api/modules/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(CACHED_DEMO_PRESETS[1]),
    });
    const verifyRes = await verifyPost(verifyReq);
    expect(verifyRes.status).toBe(200);
    const verifyData = (await verifyRes.json()) as {
      passed: boolean;
      engine: string;
    };
    expect(verifyData.passed).toBe(true);
    expect(verifyData.engine).toBe("node-mathjs");

    const remixReq = new NextRequest("http://localhost/api/modules/remix-theme", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        subject: "Physics Electronics",
        title: "Ohm's Law",
      }),
    });
    const remixRes = await remixPost(remixReq);
    expect(remixRes.status).toBe(200);
    const remixData = (await remixRes.json()) as {
      runtime: string;
      theme_palette: { accent_primary: string };
    };
    expect(remixData.runtime).toBe("nodejs");
    expect(remixData.theme_palette.accent_primary).toMatch(/^#[0-9A-F]{6}$/i);

    const presetsRes = await presetsGet();
    expect(presetsRes.status).toBe(200);
    const presetsData = (await presetsRes.json()) as {
      runtime: string;
      presets: unknown[];
    };
    expect(presetsData.runtime).toBe("nodejs");
    expect(presetsData.presets.length).toBe(3);
  });

  it("synthesizes open-ended topics into harmonic 3D oscillator specs and computes blackbody heat", async () => {
    const res = await runNodeIngestPipeline({
      topic_prompt: "Spring mass harmonic vibration",
      image_base64: "data:image/png;base64,ZmFrZQ==",
      grade: 11,
    });
    expect(res.runtime).toBe("nodejs");
    expect(res.module_spec.module_id).toBe("custom_harmonic_3d");
    expect(res.module_spec.source_image_url).toBe("data:image/png;base64,ZmFrZQ==");
    expect(res.verification_report.passed).toBe(true);

    const cool = computeBlackbodyHeat(10);
    const hot = computeBlackbodyHeat(130);
    expect(hot.intensity).toBeGreaterThan(cool.intensity);
  });
});
