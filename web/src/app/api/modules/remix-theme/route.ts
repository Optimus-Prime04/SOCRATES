import { NextRequest, NextResponse } from "next/server";
import { remixThemeNode } from "@/lib/node3d/ingestPipeline";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: NextRequest): Promise<Response> {
  try {
    const body = (await request.json()) as {
      subject?: string;
      title?: string;
    };
    const result = await remixThemeNode({
      subject: body.subject ?? "Physics",
      title: body.title ?? "Interactive 3D Lab",
    });
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { detail: err instanceof Error ? err.message : "Failed to remix theme" },
      { status: 400 },
    );
  }
}
