import { NextRequest, NextResponse } from "next/server";
import { UnifiedModuleSpecSchema } from "@contracts/moduleSpec";
import { verifyModuleMathNode } from "@/lib/node3d/mathVerifier";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: NextRequest): Promise<Response> {
  try {
    const raw = (await request.json()) as unknown;
    const parsed = UnifiedModuleSpecSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        {
          detail: "Invalid UnifiedModuleSpec payload",
          issues: parsed.error.issues,
        },
        { status: 400 },
      );
    }

    const report = verifyModuleMathNode(parsed.data);
    return NextResponse.json(report);
  } catch (err) {
    return NextResponse.json(
      { detail: err instanceof Error ? err.message : "Invalid JSON request" },
      { status: 400 },
    );
  }
}
