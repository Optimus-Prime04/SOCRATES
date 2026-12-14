import { NextRequest, NextResponse } from "next/server";
import { UnifiedModuleSpecSchema } from "@contracts/moduleSpec";
import { repairSandpackCodeNode } from "@/lib/node3d/ingestPipeline";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: NextRequest): Promise<Response> {
  try {
    const body = (await request.json()) as {
      module_spec?: unknown;
      code?: string;
      error?: string;
      stack?: string;
    };
    const parsedSpec = UnifiedModuleSpecSchema.safeParse(body.module_spec);
    if (!parsedSpec.success) {
      return NextResponse.json(
        { detail: "Invalid module_spec in repair request" },
        { status: 400 },
      );
    }
    const result = await repairSandpackCodeNode({
      module_spec: parsedSpec.data,
      code: body.code ?? "",
      error: body.error ?? "Runtime error",
      stack: body.stack ?? "",
    });
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { detail: err instanceof Error ? err.message : "Failed to repair module" },
      { status: 400 },
    );
  }
}
