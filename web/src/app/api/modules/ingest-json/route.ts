import { NextRequest, NextResponse } from "next/server";
import { runNodeIngestPipeline } from "@/lib/node3d/ingestPipeline";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: NextRequest): Promise<Response> {
  try {
    const json = (await request.json()) as {
      topic_prompt?: string;
      image_base64?: string | null;
      grade?: number | null;
    };
    const result = await runNodeIngestPipeline({
      topic_prompt: json.topic_prompt ?? "Projectile motion with complementary angles",
      image_base64: json.image_base64 ?? null,
      grade: typeof json.grade === "number" ? json.grade : null,
    });
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { detail: err instanceof Error ? err.message : "Failed to synthesize 3D lab" },
      { status: 400 },
    );
  }
}
