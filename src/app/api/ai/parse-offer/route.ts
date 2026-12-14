import { NextRequest, NextResponse } from "next/server";
import mammoth from "mammoth";
import { extractText, getDocumentProxy } from "unpdf";
import { z } from "zod";
import { parseCompetingOfferWithAi } from "@/lib/ai/client";
import { extractAiConfigFromRequest } from "@/lib/ai/request-config";

const MAX_FILE_BYTES = 4 * 1024 * 1024; // 4 MB
const MAX_EXTRACTED_CHARS = 15_000;

const JsonBodySchema = z.object({
  rawText: z.string().min(10).max(MAX_EXTRACTED_CHARS),
  sourceLabel: z.string().min(1).max(160).optional(),
});

async function extractTextFromBuffer(
  fileName: string,
  buffer: Buffer
): Promise<string> {
  const lower = fileName.toLowerCase();

  if (lower.endsWith(".txt") || lower.endsWith(".md")) {
    return buffer.toString("utf8");
  }

  if (lower.endsWith(".pdf")) {
    const pdf = await getDocumentProxy(new Uint8Array(buffer));
    const result = await Promise.race([
      extractText(pdf, { mergePages: true }),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error("PDF parsing timed out.")), 10_000)
      ),
    ]);
    return result.text;
  }

  if (lower.endsWith(".docx")) {
    const res = await mammoth.extractRawText({ buffer });
    return res.value;
  }

  throw new Error("Unsupported file format. Upload PDF, DOCX, TXT, or MD.");
}

export async function POST(req: NextRequest) {
  try {
    const aiConfig = extractAiConfigFromRequest(req);
    const contentType = req.headers.get("content-type") ?? "";

    let rawText = "";
    let sourceLabel = "Competing Offer Letter";
    let truncated = false;

    if (contentType.includes("multipart/form-data")) {
      const formData = await req.formData();
      const file = formData.get("file");

      if (!(file instanceof File)) {
        return NextResponse.json(
          { error: "No competing offer file uploaded." },
          { status: 400 }
        );
      }

      if (file.size === 0 || file.size > MAX_FILE_BYTES) {
        return NextResponse.json(
          { error: "File must be between 1 byte and 4 MB." },
          { status: 400 }
        );
      }

      const arrayBuffer = await file.arrayBuffer();
      const extracted = await extractTextFromBuffer(
        file.name,
        Buffer.from(arrayBuffer)
      );
      const cleaned = extracted.replace(/\0/g, "").trim();
      truncated = cleaned.length > MAX_EXTRACTED_CHARS;
      rawText = cleaned.slice(0, MAX_EXTRACTED_CHARS);
      sourceLabel = file.name;

      if (rawText.length < 20) {
        return NextResponse.json(
          {
            error:
              "Could not extract readable text from this file. Scanned image PDFs without selectable text are not supported.",
          },
          { status: 422 }
        );
      }
    } else {
      const json = await req.json();
      const parsed = JsonBodySchema.parse(json);
      rawText = parsed.rawText.trim();
      sourceLabel = parsed.sourceLabel?.trim() || "Pasted Competing Offer";
    }

    const result = await parseCompetingOfferWithAi({
      rawText,
      sourceLabel,
      config: aiConfig,
    });

    return NextResponse.json({
      terms: result.terms,
      engineUsed: result.engineUsed,
      noticeReason: result.noticeReason,
      rateLimit: result.rateLimit,
      truncated,
    });
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : "Failed to parse competing offer.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
