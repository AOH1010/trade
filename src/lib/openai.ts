import OpenAI, { toFile } from "openai";
import type { ResponseInputMessageContentList } from "openai/resources/responses/responses";
import { pickOpenAiSize, saveImageBase64 } from "./files";
import { ANALYSIS_PROMPT, buildRankingPrompt, JEGA_SKILL_SYSTEM_PROMPT } from "./prompts";
import type { CandidateScore, RenderCandidate, StagingBrief, UploadedImage } from "./types";

let openAiClient: OpenAI | null = null;

function getOpenAiClient() {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) throw new Error("OPENAI_API_KEY is missing.");
  openAiClient ??= new OpenAI({ apiKey });
  return openAiClient;
}

export async function createStagingBrief(
  room: UploadedImage,
  moodboard: UploadedImage,
  preferredModel?: string,
  moodboardHeroes?: UploadedImage | null,
) {
  const model = preferredModel || process.env.OPENAI_ANALYSIS_MODEL || "gpt-5.5-pro";
  const content: ResponseInputMessageContentList = [
    { type: "input_text", text: ANALYSIS_PROMPT },
    { type: "input_image", image_url: room.dataUrl, detail: "high" },
    { type: "input_image", image_url: moodboard.dataUrl, detail: "high" },
    ...(moodboardHeroes
      ? [
          {
            type: "input_text" as const,
            text: "Extra hero-product reference extracted from the moodboard. Use it to preserve exact product identity and avoid generic lookalikes.",
          },
          { type: "input_image" as const, image_url: moodboardHeroes.dataUrl, detail: "high" as const },
        ]
      : []),
  ];

  const response = await withOpenAiErrorContext("OpenAI brief analysis", () =>
    getOpenAiClient().responses.create({
      model,
      instructions: JEGA_SKILL_SYSTEM_PROMPT,
      input: [
        {
          role: "user",
          content,
        },
      ],
      text: { format: { type: "json_object" } },
    }),
  );

  return parseBrief(response.output_text);
}

export async function renderOpenAiCandidate(params: {
  briefPrompt: string;
  fileName: string;
  model?: string;
  moodboardHeroes?: UploadedImage | null;
  moodboard: UploadedImage;
  room: UploadedImage;
  runId: string;
}): Promise<RenderCandidate> {
  const model = params.model || process.env.OPENAI_IMAGE_MODEL || "gpt-image-2";
  const quality = process.env.OPENAI_IMAGE_QUALITY || "high";
  const client = getOpenAiClient();
  const roomFile = await toFile(params.room.buffer, "room.png", { type: "image/png" });
  const moodboardFile = await toFile(params.moodboard.buffer, "moodboard.png", { type: "image/png" });
  const heroFile = params.moodboardHeroes
    ? await toFile(params.moodboardHeroes.buffer, "moodboard-heroes.png", { type: "image/png" })
    : null;

  const response = await withOpenAiErrorContext("OpenAI image render", () =>
    client.images.edit({
      image: heroFile ? [roomFile, moodboardFile, heroFile] : [roomFile, moodboardFile],
      model,
      prompt: `${params.briefPrompt}\n\nUse the extracted hero-product reference to preserve exact product silhouette and base geometry. Do not paste 2D collage fragments into the room.`,
      quality,
      size: pickOpenAiSize(params.room),
    } as never),
  );

  const base64 = await extractOpenAiImage(response);
  await saveImageBase64(params.runId, params.fileName, base64);

  return {
    id: params.fileName.replace(".png", ""),
    provider: "openai",
    model,
    imageUrl: `/api/files/${params.runId}/${params.fileName}`,
    fileName: params.fileName,
  };
}

export async function rankCandidates(params: {
  brief: StagingBrief;
  candidates: RenderCandidate[];
  moodboard: UploadedImage;
  room: UploadedImage;
}) {
  const model = process.env.OPENAI_ANALYSIS_MODEL || "gpt-5.5-pro";
  const content: ResponseInputMessageContentList = [
    { type: "input_text", text: buildRankingPrompt(params.brief) },
    { type: "input_text", text: "Original room image:" },
    { type: "input_image", image_url: params.room.dataUrl, detail: "high" },
    { type: "input_text", text: "Moodboard image:" },
    { type: "input_image", image_url: params.moodboard.dataUrl, detail: "high" },
  ];

  for (const candidate of params.candidates) {
    content.push({ type: "input_text", text: `Generated ${candidate.id}:` });
    content.push({
      type: "input_image",
      image_url: await fileUrlToDataUrl(candidate.imageUrl),
      detail: "high",
    });
  }

  const response = await withOpenAiErrorContext("OpenAI ranking", () =>
    getOpenAiClient().responses.create({
      model,
      instructions: JEGA_SKILL_SYSTEM_PROMPT,
      input: [{ role: "user", content }],
      text: { format: { type: "json_object" } },
    }),
  );

  return parseRanking(response.output_text);
}

function parseBrief(raw: string | null | undefined): StagingBrief {
  if (!raw) throw new Error("OpenAI did not return a staging brief.");
  const value = JSON.parse(raw) as Partial<StagingBrief>;
  return {
    preserve: normalizeStringArray(value.preserve),
    preserveHard: normalizeStringArray(value.preserveHard),
    roomAnchors: normalizeStringArray(value.roomAnchors),
    nonEditableAnchors: normalizeStringArray(value.nonEditableAnchors),
    replace: normalizeStringArray(value.replace),
    spatialDiagnosis: normalizeStringArray(value.spatialDiagnosis),
    moodboardInventory: normalizeStringArray(value.moodboardInventory),
    exactMatchProducts: normalizeStringArray(value.exactMatchProducts),
    productIdentityRules: normalizeStringArray(value.productIdentityRules),
    materialTransferAllowed: normalizeStringArray(value.materialTransferAllowed),
    mustInclude: normalizeStringArray(value.mustInclude),
    optionalFurniture: normalizeStringArray(value.optionalFurniture),
    omitIfTight: normalizeStringArray(value.omitIfTight),
    furniturePlacement: normalizeStringArray(value.furniturePlacement),
    circulationPlan: normalizeStringArray(value.circulationPlan),
    lightingPlan: normalizeStringArray(value.lightingPlan),
    forbiddenZones: normalizeStringArray(value.forbiddenZones),
    scaleRules: normalizeStringArray(value.scaleRules),
    rejectIf: normalizeStringArray(value.rejectIf),
    architectReview: normalizeStringArray(value.architectReview),
    style: String(value.style || "Warm contemporary interior staging"),
    furniturePlan: normalizeStringArray(value.furniturePlan),
    emotionalDirection: String(value.emotionalDirection || "A calm, warm, coherent staged home."),
    renderPrompt: String(value.renderPrompt || "Create a photorealistic staged version of the room using the moodboard."),
    negativeConstraints: normalizeStringArray(value.negativeConstraints),
  };
}

function parseRanking(raw: string | null | undefined) {
  if (!raw) throw new Error("OpenAI did not return ranking data.");
  const parsed = JSON.parse(raw) as {
    scores?: Array<CandidateScore & { id: string }>;
    warnings?: string[];
  };

  return {
    scores: Array.isArray(parsed.scores) ? parsed.scores : [],
    warnings: normalizeStringArray(parsed.warnings),
  };
}

function normalizeStringArray(value: unknown) {
  if (!Array.isArray(value)) return [];
  return value.map((item) => String(item)).filter(Boolean);
}

async function extractOpenAiImage(response: unknown) {
  const data = (response as { data?: Array<{ b64_json?: string; url?: string }> }).data?.[0];
  if (!data) throw new Error("OpenAI image response was empty.");
  if (data.b64_json) return data.b64_json;
  if (data.url) {
    const fetched = await fetch(data.url);
    if (!fetched.ok) throw new Error("Could not fetch OpenAI image URL.");
    const buffer = Buffer.from(await fetched.arrayBuffer());
    return buffer.toString("base64");
  }
  throw new Error("OpenAI image response did not include image data.");
}

async function fileUrlToDataUrl(url: string) {
  const [, , , runId, fileName] = url.split("/");
  const { readRunFile } = await import("./files");
  const buffer = await readRunFile(decodeURIComponent(runId), decodeURIComponent(fileName));
  return `data:image/png;base64,${buffer.toString("base64")}`;
}

async function withOpenAiErrorContext<T>(stage: string, fn: () => Promise<T>) {
  try {
    return await fn();
  } catch (error) {
    const status = (error as { status?: number }).status;
    const message = error instanceof Error ? error.message : String(error);
    if (status === 429 || message.includes("429") || message.toLowerCase().includes("quota")) {
      throw new Error(`${stage} failed: OpenAI quota exceeded or billing is not active for this key.`);
    }
    throw new Error(`${stage} failed: ${message}`);
  }
}
