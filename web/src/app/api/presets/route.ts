import { NextResponse } from "next/server";
import { CACHED_DEMO_PRESETS } from "@/lib/presets";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(): Promise<Response> {
  return NextResponse.json({
    presets: CACHED_DEMO_PRESETS,
    runtime: "nodejs",
  });
}
