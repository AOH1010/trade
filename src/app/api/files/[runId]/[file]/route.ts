import { readRunFile } from "@/lib/files";

export const runtime = "nodejs";

export async function GET(_request: Request, context: RouteContext<"/api/files/[runId]/[file]">) {
  try {
    const { runId, file } = await context.params;
    const buffer = await readRunFile(runId, file);
    return new Response(new Uint8Array(buffer), {
      headers: {
        "Cache-Control": "no-store",
        "Content-Type": "image/png",
      },
    });
  } catch {
    return Response.json({ error: "File not found." }, { status: 404 });
  }
}
