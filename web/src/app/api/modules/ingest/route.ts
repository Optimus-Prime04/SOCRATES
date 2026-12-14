import { NextRequest, NextResponse } from "next/server";
import { runNodeIngestPipeline } from "@/lib/node3d/ingestPipeline";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: NextRequest): Promise<Response> {
  try {
    const contentType = request.headers.get("content-type") ?? "";
    let topicPrompt = "";
    let grade: number | null = null;
    let imageBase64: string | null = null;

    if (contentType.includes("multipart/form-data")) {
      const form = await request.formData();
      const rawTopic = form.get("topic_prompt");
      const rawGrade = form.get("grade");
      const rawFile = form.get("file");

      topicPrompt = typeof rawTopic === "string" ? rawTopic.trim() : "";
      if (typeof rawGrade === "string" && rawGrade.trim()) {
        const parsedGrade = Number(rawGrade);
        grade = Number.isFinite(parsedGrade) ? parsedGrade : null;
      }

      if (rawFile && typeof rawFile === "object" && "arrayBuffer" in rawFile) {
        const fileObj = rawFile as File;
        const buf = Buffer.from(await fileObj.arrayBuffer());
        if (buf.byteLength > 0) {
          const mime = fileObj.type || "image/png";
          imageBase64 = `data:${mime};base64,${buf.toString("base64")}`;
        }
        if (!topicPrompt && fileObj.name) {
          topicPrompt = fileObj.name;
        }
      }
    } else {
      const json = (await request.json()) as {
        topic_prompt?: string;
        grade?: number | null;
        image_base64?: string | null;
      };
      topicPrompt = (json.topic_prompt ?? "").trim();
      grade = typeof json.grade === "number" ? json.grade : null;
      imageBase64 = json.image_base64 ?? null;
    }

    const result = await runNodeIngestPipeline({
      topic_prompt: topicPrompt || "Simple Harmonic Oscillator",
      image_base64: imageBase64,
      grade,
    });
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { detail: err instanceof Error ? err.message : "Failed to synthesize 3D lab" },
      { status: 500 },
    );
  }
}
