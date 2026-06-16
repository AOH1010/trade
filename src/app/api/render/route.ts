import { runInteriorStaging } from "@/lib/pipeline";

export const runtime = "nodejs";
export const maxDuration = 300;

export async function POST(request: Request) {
  try {
    const formData = await request.formData();
    const result = await runInteriorStaging(formData);
    return Response.json(result);
  } catch (error) {
    return Response.json(
      {
        error: error instanceof Error ? error.message : "Unknown render error.",
      },
      { status: 400 },
    );
  }
}
