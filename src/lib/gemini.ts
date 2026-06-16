import { GoogleGenAI } from "@google/genai";
import { pickGeminiAspectRatio, saveImageBase64 } from "./files";
import { ANALYSIS_PROMPT, buildRankingPrompt, JEGA_SKILL_SYSTEM_PROMPT } from "./prompts";
import type { CandidateScore, RenderCandidate, StagingBrief, UploadedImage } from "./types";

let geminiClient: GoogleGenAI | null = null;

function getGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error("GEMINI_API_KEY is missing.");
  geminiClient ??= new GoogleGenAI({ apiKey });
  return geminiClient;
}

export async function renderGeminiCandidate(params: {
  briefPrompt: string;
  fileName: string;
  imageSize?: string;
  model?: string;
  moodboardHeroes?: UploadedImage | null;
  moodboard: UploadedImage;
  room: UploadedImage;
  runId: string;
}): Promise<RenderCandidate> {
  const model = params.model || process.env.GEMINI_IMAGE_MODEL || "gemini-3-pro-image";
  const imageSize = params.imageSize || process.env.GEMINI_IMAGE_SIZE || "1K";
  const response = await getGeminiClient().models.generateContent({
    model,
    contents: [
      { text: params.briefPrompt },
      { text: "Image 1 is the real room photograph." },
      {
        inlineData: {
          mimeType: params.room.mimeType,
          data: params.room.buffer.toString("base64"),
        },
      },
      { text: "Image 2 is the full moodboard / collection board." },
      {
        inlineData: {
          mimeType: params.moodboard.mimeType,
          data: params.moodboard.buffer.toString("base64"),
        },
      },
      ...(params.moodboardHeroes
        ? [
            { text: "Image 3 is a hero-product reference board extracted from the moodboard. Use it to reconstruct product form, silhouette, and base geometry, not as a flat collage to paste." },
            {
              inlineData: {
                mimeType: params.moodboardHeroes.mimeType,
                data: params.moodboardHeroes.buffer.toString("base64"),
              },
            },
          ]
        : []),
    ],
    config: {
      responseModalities: ["IMAGE"],
      imageConfig: {
        aspectRatio: pickGeminiAspectRatio(params.room),
        imageSize,
      },
    },
  });

  const base64 = extractGeminiImage(response);
  await saveImageBase64(params.runId, params.fileName, base64);

  return {
    id: params.fileName.replace(".png", ""),
    provider: "gemini",
    model,
    imageUrl: `/api/files/${params.runId}/${params.fileName}`,
    fileName: params.fileName,
  };
}

export async function createGeminiStagingBrief(
  room: UploadedImage,
  moodboard: UploadedImage,
  preferredModel?: string,
  moodboardHeroes?: UploadedImage | null,
) {
  const models = [
    preferredModel || process.env.GEMINI_ANALYSIS_MODEL || "gemini-2.5-flash",
    process.env.GEMINI_ANALYSIS_FALLBACK_MODEL || "gemini-3.1-flash-lite",
  ].filter((model, index, list) => model && list.indexOf(model) === index);

  let lastError: unknown;
  for (const model of models) {
    try {
      const response = await withGeminiErrorContext(`Gemini brief analysis (${model})`, () =>
        getGeminiClient().models.generateContent({
          model,
          contents: [
            { text: `${JEGA_SKILL_SYSTEM_PROMPT}\n\n${ANALYSIS_PROMPT}` },
            { inlineData: { mimeType: room.mimeType, data: room.buffer.toString("base64") } },
            { inlineData: { mimeType: moodboard.mimeType, data: moodboard.buffer.toString("base64") } },
            ...(moodboardHeroes
              ? [
                  { text: "Hero-product extraction from the moodboard. Use this extra image to identify distinctive collection products and avoid generic substitutions." },
                  {
                    inlineData: {
                      mimeType: moodboardHeroes.mimeType,
                      data: moodboardHeroes.buffer.toString("base64"),
                    },
                  },
                ]
              : []),
          ],
          config: {
            responseMimeType: "application/json",
          },
        }),
      );

      return parseBrief(extractGeminiText(response));
    } catch (error) {
      lastError = error;
      if (!isModelAvailabilityError(error)) {
        throw error;
      }
    }
  }

  throw lastError instanceof Error ? lastError : new Error("Gemini brief analysis failed.");
}

export async function rankCandidatesWithGemini(params: {
  brief: StagingBrief;
  candidateImages: Array<{ id: string; buffer: Buffer }>;
  moodboard: UploadedImage;
  room: UploadedImage;
}) {
  const model = process.env.GEMINI_ANALYSIS_MODEL || "gemini-2.5-flash";
  const contents = [
    { text: `${JEGA_SKILL_SYSTEM_PROMPT}\n\n${buildRankingPrompt(params.brief)}` },
    { text: "Original room image:" },
    {
      inlineData: {
        mimeType: params.room.mimeType,
        data: params.room.buffer.toString("base64"),
      },
    },
    { text: "Moodboard image:" },
    {
      inlineData: {
        mimeType: params.moodboard.mimeType,
        data: params.moodboard.buffer.toString("base64"),
      },
    },
    ...params.candidateImages.flatMap((candidate) => [
      { text: `Generated ${candidate.id}:` },
      {
        inlineData: {
          mimeType: "image/png",
          data: candidate.buffer.toString("base64"),
        },
      },
    ]),
  ];

  const response = await withGeminiErrorContext("Gemini ranking", () =>
    getGeminiClient().models.generateContent({
      model,
      contents,
      config: {
        responseMimeType: "application/json",
      },
    }),
  );

  return parseRanking(extractGeminiText(response));
}

function extractGeminiImage(response: unknown) {
  const candidates = (response as {
    candidates?: Array<{ content?: { parts?: Array<{ inlineData?: { data?: string } }> } }>;
  }).candidates;

  for (const candidate of candidates ?? []) {
    for (const part of candidate.content?.parts ?? []) {
      if (part.inlineData?.data) return part.inlineData.data;
    }
  }

  throw new Error("Gemini image response did not include image data.");
}

function extractGeminiText(response: unknown) {
  const directText = (response as { text?: string }).text;
  if (directText) return directText;

  const candidates = (response as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  }).candidates;

  const text = (candidates ?? [])
    .flatMap((candidate) => candidate.content?.parts ?? [])
    .map((part) => part.text)
    .filter(Boolean)
    .join("\n");

  if (!text) throw new Error("Gemini response did not include text.");
  return text;
}

function parseBrief(raw: string): StagingBrief {
  const value = JSON.parse(extractJsonObject(raw)) as Partial<StagingBrief>;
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

function parseRanking(raw: string) {
  const parsed = JSON.parse(extractJsonObject(raw)) as {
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

function stripJsonFence(value: string) {
  return value.replace(/^```json\s*/i, "").replace(/^```\s*/i, "").replace(/\s*```$/i, "").trim();
}

function extractJsonObject(value: string) {
  const stripped = stripJsonFence(value);
  try {
    JSON.parse(stripped);
    return stripped;
  } catch {
    const start = stripped.indexOf("{");
    if (start < 0) throw new Error("Gemini response did not contain a JSON object.");

    let depth = 0;
    let inString = false;
    let escaped = false;

    for (let index = start; index < stripped.length; index += 1) {
      const char = stripped[index];

      if (escaped) {
        escaped = false;
        continue;
      }

      if (char === "\\") {
        escaped = true;
        continue;
      }

      if (char === "\"") {
        inString = !inString;
        continue;
      }

      if (inString) continue;
      if (char === "{") depth += 1;
      if (char === "}") {
        depth -= 1;
        if (depth === 0) return stripped.slice(start, index + 1);
      }
    }
  }

  throw new Error("Gemini response JSON object was incomplete.");
}

async function withGeminiErrorContext<T>(stage: string, fn: () => Promise<T>) {
  try {
    return await fn();
  } catch (error) {
    const status = (error as { status?: number }).status;
    const message = error instanceof Error ? error.message : String(error);
    if (status === 429 || message.includes("429") || message.toLowerCase().includes("quota")) {
      throw new Error(`${stage} failed: Gemini quota exceeded or billing is not active for this key.`);
    }
    throw new Error(`${stage} failed: ${message}`);
  }
}

function isModelAvailabilityError(error: unknown) {
  const message = error instanceof Error ? error.message : String(error);
  return message.includes("404") || message.includes("NOT_FOUND") || message.includes("not found");
}
