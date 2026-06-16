import { readRunFile, saveJson } from "@/lib/files";

export const runtime = "nodejs";

type FeedbackPayload = {
  runId?: string;
  comment?: string;
  resultSummary?: unknown;
};

export async function POST(request: Request) {
  try {
    const payload = (await request.json()) as FeedbackPayload;
    const runId = payload.runId?.trim();
    const comment = payload.comment?.trim();

    if (!runId || !comment) {
      return Response.json({ error: "runId and comment are required." }, { status: 400 });
    }

    const existing = await readExistingFeedback(runId);
    await saveJson(runId, "feedback.json", [
      ...existing,
      {
        comment,
        createdAt: new Date().toISOString(),
        resultSummary: payload.resultSummary ?? null,
      },
    ]);

    return Response.json({ ok: true, count: existing.length + 1 });
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "Could not save feedback." },
      { status: 400 },
    );
  }
}

async function readExistingFeedback(runId: string) {
  try {
    const buffer = await readRunFile(runId, "feedback.json");
    const parsed = JSON.parse(buffer.toString("utf8"));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}
