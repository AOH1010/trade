import {
  createRunId,
  ensureRunDir,
  extractMoodboardHeroReference,
  normalizeUpload,
  publicRunFileUrl,
  saveJson,
  saveUploadedImage,
} from "./files";
import { createGeminiStagingBrief, rankCandidatesWithGemini, renderGeminiCandidate } from "./gemini";
import { createStagingBrief, rankCandidates, renderOpenAiCandidate } from "./openai";
import { buildCandidatePrompt, buildCreativeGeminiPrompt, buildDirectGeminiPrompt } from "./prompts";
import type { RenderCandidate, RenderResponse, StagingBrief } from "./types";

export async function runInteriorStaging(formData: FormData): Promise<RenderResponse> {
  const roomFile = formData.get("roomImage");
  const moodboardFile = formData.get("moodboardImage");

  if (!(roomFile instanceof File) || !(moodboardFile instanceof File)) {
    throw new Error("Both roomImage and moodboardImage are required.");
  }

  const runId = createRunId();
  await ensureRunDir(runId);

  const room = await normalizeUpload(roomFile, "room");
  const moodboard = await normalizeUpload(moodboardFile, "moodboard");
  const moodboardHeroes = await extractMoodboardHeroReference(moodboard);
  persistInBackground([
    saveUploadedImage(runId, room),
    saveUploadedImage(runId, moodboard),
    ...(moodboardHeroes ? [saveUploadedImage(runId, moodboardHeroes)] : []),
  ]);

  const warnings: string[] = [];
  const mode = String(formData.get("mode") || process.env.RENDER_MODE || "guided-gemini");
  const imageSize = normalizeGeminiImageSize(formData.get("imageSize"));
  const planProvider = normalizeProvider(formData.get("planProvider"), "none");
  const planModel = normalizeOptionalModel(formData.get("planModel"));
  const imageProvider = normalizeProvider(formData.get("imageProvider"), "gemini");
  const imageModel = normalizeOptionalModel(formData.get("imageModel"));

  if (mode === "combo") {
    let brief: StagingBrief;
    if (planProvider === "openai") {
      brief = hardenSpatialBrief(await createStagingBrief(room, moodboard, planModel, moodboardHeroes));
    } else if (planProvider === "gemini") {
      brief = hardenSpatialBrief(await createGeminiStagingBrief(room, moodboard, planModel, moodboardHeroes));
    } else {
      brief = createCreativeBrief();
    }
    persistInBackground([saveJson(runId, "brief.json", brief)]);

    const candidate =
      imageProvider === "openai"
        ? await renderOpenAiCandidate({
            briefPrompt: buildCandidatePrompt(brief, 1),
            fileName: "candidate-1.png",
            model: imageModel,
            moodboardHeroes,
            moodboard,
            room,
            runId,
          })
        : await renderGeminiCandidate({
            briefPrompt: planProvider === "none" ? brief.renderPrompt : buildCandidatePrompt(brief, 1),
            fileName: "candidate-1.png",
            imageSize,
            model: imageModel,
            moodboardHeroes,
            moodboard,
            room,
            runId,
          });

    const response: RenderResponse = {
      runId,
      brief,
      candidates: [
        {
          ...candidate,
          imageUrl: publicRunFileUrl(runId, candidate.fileName),
        },
      ],
      winner: {
        ...candidate,
        imageUrl: publicRunFileUrl(runId, candidate.fileName),
      },
      warnings,
    };

    persistInBackground([saveJson(runId, "result.json", response)]);
    return response;
  }

  if (mode === "creative-gemini") {
    const brief: StagingBrief = createCreativeBrief();
    persistInBackground([saveJson(runId, "brief.json", brief)]);

    const candidate = await renderGeminiCandidate({
      briefPrompt: brief.renderPrompt,
      fileName: "candidate-1.png",
      imageSize,
      moodboardHeroes,
      moodboard,
      room,
      runId,
    });

    const response: RenderResponse = {
      runId,
      brief,
      candidates: [
        {
          ...candidate,
          imageUrl: publicRunFileUrl(runId, candidate.fileName),
        },
      ],
      winner: {
        ...candidate,
        imageUrl: publicRunFileUrl(runId, candidate.fileName),
      },
      warnings,
    };

    persistInBackground([saveJson(runId, "result.json", response)]);
    return response;
  }

  if (mode === "fast-gemini") {
    const brief: StagingBrief = hardenSpatialBrief({
      preserve: [
        "camera angle",
        "room geometry",
        "wall positions",
        "ceiling",
        "doors and openings",
        "fixed kitchen/background placement",
        "same orientation and aspect ratio",
      ],
      preserveHard: [
        "same camera angle and crop",
        "same visible ceiling device count, shape family, and positions; do not infer or add vents",
        "same door, wall positions, outlets, switches, and fixed kitchenette",
      ],
      roomAnchors: [
        "visible outlets and switch plates",
        "wall-mounted intercom or thermostat",
        "entry door and door frame",
        "fixed kitchenette",
        "baseboards and wall corners",
        "visible ceiling recessed lights/devices, detectors, sprinklers, and exposed ceiling points only",
      ],
      nonEditableAnchors: [
        "do not move, erase, duplicate, blur, or redraw fixed outlets, switches, intercom/thermostat, door, kitchenette, baseboards, wall corners, or ceiling devices; low outlets may be naturally occluded by correctly scaled furniture",
      ],
      replace: ["furniture", "decor", "artwork", "lighting", "explicit material cues from moodboard when clearly visible"],
      spatialDiagnosis: [
        "Use the room image to identify entry, kitchenette/background, window/opening, long usable wall, ceiling devices, outlets, and the clear walking route.",
      ],
      moodboardInventory: [
        "curved boucle sofa",
        "round dark wood coffee table with sphere base",
        "round ottoman or pouf",
        "pendant/accent lighting cluster",
        "marble or stone wall sconce/accent",
        "textured wall art",
        "small plant",
        "warm neutral palette",
      ],
      materialTransferAllowed: ["keep original floor unless the moodboard explicitly shows a floor finish transfer", "surface-only stone/material accents from moodboard when clearly visible"],
      mustInclude: [
        "dominant moodboard sofa",
        "coffee table",
        "round ottoman or pouf if visible in the moodboard",
        "wall art or main decor",
        "marble or stone sconce/accent if visible in the moodboard",
        "pendant light if visible in the moodboard",
        "small plant if visible in the moodboard",
      ],
      optionalFurniture: ["accent chair", "ottoman", "plant", "side table", "floor lamp"],
      omitIfTight: ["full-size accent chair only if it blocks circulation; otherwise use compact chair/ottoman/pouf", "large plant", "side table"],
      furniturePlacement: ["sofa along the long blank wall", "coffee table centered in front of sofa", "walkway to door and kitchenette remains clear"],
      circulationPlan: ["keep a clear uninterrupted path from the entry door to the kitchenette/background zone"],
      lightingPlan: ["include moodboard pendant lighting above the seating/coffee-table zone if plausible; preserve existing ceiling fixtures"],
      forbiddenZones: ["door walkway", "kitchenette access", "foreground crop edge", "ceiling mechanical fixtures"],
      scaleRules: [
        "use outlets, baseboards, door height, wall edge, and kitchenette as scale references",
        "sofa should read as a real 2-3 seat curved sofa sized for the wall, not a miniature object squeezed between outlets",
        "no oversized foreground furniture",
        "keep all major furniture fully visible",
        "do not tighten camera crop",
      ],
      rejectIf: ["ceiling fixtures change", "door/kitchenette changes", "sofa is cut off", "camera zooms in", "furniture blocks circulation"],
      architectReview: ["confirm clear circulation", "confirm furniture scale", "confirm pendant if moodboard shows it", "confirm no oversized plant"],
      style: "Direct Gemini moodboard transfer",
      furniturePlan: ["Let the Gemini image model infer the furniture layout directly from the room and moodboard references."],
      emotionalDirection: "Realistic staged apartment photo with a little warmer natural light.",
      renderPrompt: buildDirectGeminiPrompt(),
      negativeConstraints: [
        "no portrait rotation",
        "no crop change",
        "no architectural redesign",
        "no collage look",
        "no warped artwork",
        "no unrealistic furniture scale",
      ],
    });
    persistInBackground([saveJson(runId, "brief.json", brief)]);

    const candidate = await renderGeminiCandidate({
      briefPrompt: brief.renderPrompt,
      fileName: "candidate-1.png",
      imageSize,
      moodboardHeroes,
      moodboard,
      room,
      runId,
    });

    const response: RenderResponse = {
      runId,
      brief,
      candidates: [
        {
          ...candidate,
          imageUrl: publicRunFileUrl(runId, candidate.fileName),
        },
      ],
      winner: {
        ...candidate,
        imageUrl: publicRunFileUrl(runId, candidate.fileName),
      },
      warnings,
    };

    persistInBackground([saveJson(runId, "result.json", response)]);
    return response;
  }

  if (mode === "guided-gemini") {
    const brief = hardenSpatialBrief(await createGeminiStagingBrief(room, moodboard, undefined, moodboardHeroes));
    persistInBackground([saveJson(runId, "brief.json", brief)]);

    const candidate = await renderGeminiCandidate({
      briefPrompt: buildCandidatePrompt(brief, 1),
      fileName: "candidate-1.png",
      imageSize,
      moodboardHeroes,
      moodboard,
      room,
      runId,
    });

    const response: RenderResponse = {
      runId,
      brief,
      candidates: [
        {
          ...candidate,
          imageUrl: publicRunFileUrl(runId, candidate.fileName),
        },
      ],
      winner: {
        ...candidate,
        imageUrl: publicRunFileUrl(runId, candidate.fileName),
      },
      warnings,
    };

    persistInBackground([saveJson(runId, "result.json", response)]);
    return response;
  }

  let brief: StagingBrief;
  try {
    brief = hardenSpatialBrief(await createStagingBrief(room, moodboard, undefined, moodboardHeroes));
  } catch (error) {
    const openAiError = error instanceof Error ? error.message : String(error);
    warnings.push(openAiError);
    try {
      brief = hardenSpatialBrief(await createGeminiStagingBrief(room, moodboard, undefined, moodboardHeroes));
    } catch (fallbackError) {
      const geminiError = fallbackError instanceof Error ? fallbackError.message : String(fallbackError);
      throw new Error(`${openAiError} Gemini analysis fallback also failed: ${geminiError}`);
    }
    warnings.push("Used Gemini analysis fallback because OpenAI analysis was unavailable.");
  }
  persistInBackground([saveJson(runId, "brief.json", brief)]);

  const renderJobs = [
    () =>
      renderOpenAiCandidate({
        briefPrompt: buildCandidatePrompt(brief, 1),
        fileName: "candidate-1.png",
        moodboardHeroes,
        moodboard,
        room,
        runId,
      }),
    () =>
      renderOpenAiCandidate({
        briefPrompt: buildCandidatePrompt(brief, 2),
        fileName: "candidate-2.png",
        moodboardHeroes,
        moodboard,
        room,
        runId,
      }),
    () =>
      renderGeminiCandidate({
        briefPrompt: buildCandidatePrompt(brief, 3),
        fileName: "candidate-3.png",
        imageSize,
        moodboardHeroes,
        moodboard,
        room,
        runId,
      }),
    () =>
      renderGeminiCandidate({
        briefPrompt: buildCandidatePrompt(brief, 4),
        fileName: "candidate-4.png",
        imageSize,
        moodboardHeroes,
        moodboard,
        room,
        runId,
      }),
  ];

  const candidates: RenderCandidate[] = [];
  const settled = await Promise.allSettled(renderJobs.map((job) => job()));

  settled.forEach((result, index) => {
    if (result.status === "fulfilled") {
      candidates.push(result.value);
      return;
    }
    warnings.push(`candidate-${index + 1} failed: ${result.reason instanceof Error ? result.reason.message : String(result.reason)}`);
  });

  if (candidates.length === 0) {
    throw new Error(`All image providers failed. ${warnings.join(" ")}`);
  }

  try {
    let ranking;
    try {
      ranking = await rankCandidates({ brief, candidates, moodboard, room });
    } catch (error) {
      warnings.push(error instanceof Error ? error.message : String(error));
      ranking = await rankCandidatesWithGemini({
        brief,
        candidateImages: await Promise.all(
          candidates.map(async (candidate) => {
            const { readRunFile } = await import("./files");
            return { id: candidate.id, buffer: await readRunFile(runId, candidate.fileName) };
          }),
        ),
        moodboard,
        room,
      });
      warnings.push("Used Gemini ranking fallback because OpenAI ranking was unavailable.");
    }
    warnings.push(...ranking.warnings);
    const scoreById = new Map(ranking.scores.map((score) => [score.id, score]));

    for (const candidate of candidates) {
      candidate.score = scoreById.get(candidate.id);
      if (candidate.score && candidate.score.total < 70) {
        candidate.warning = "needs rerender";
      }
    }
  } catch (error) {
    warnings.push(`ranking failed: ${error instanceof Error ? error.message : String(error)}`);
  }

  const sorted = [...candidates].sort((a, b) => (b.score?.total ?? 0) - (a.score?.total ?? 0));
  const winner = sorted[0];
  const response: RenderResponse = {
    runId,
    brief,
    candidates: sorted.map((candidate) => ({
      ...candidate,
      imageUrl: publicRunFileUrl(runId, candidate.fileName),
    })),
    winner: winner
      ? {
          ...winner,
          imageUrl: publicRunFileUrl(runId, winner.fileName),
        }
      : undefined,
    warnings,
  };

  persistInBackground([saveJson(runId, "result.json", response)]);
  return response;
}

function hardenSpatialBrief(brief: StagingBrief): StagingBrief {
  const editLock = [
    "CONSTRAINED PHOTO EDIT LOCK: use the original room as the source image and edit only allowed layers.",
    "Do not redraw the room as a new render. Preserve the original camera, crop, perspective, wall geometry, ceiling plane, door, kitchenette/background, baseboards, wall corners, and fixed room anchors.",
    "Every visible electrical outlet, switch plate, wall-mounted intercom/thermostat, recessed light, detector, sprinkler, and exposed ceiling point must keep the same source-image location and identity.",
    "Low outlets may be naturally hidden behind correctly scaled furniture, but they must not be moved, duplicated, or redrawn elsewhere.",
    "Do not add extra ceiling vents, square HVAC grilles, mechanical details, recessed lights, detectors, or sprinklers. Do not change ceiling device count, position, or shape family.",
  ];

  const moodboardCoverage = [
    "MOODBOARD COVERAGE LOCK: include visible representatives of the strong moodboard categories, not only the sofa and table.",
    "Represent sofa, coffee table, chair/ottoman/pouf if present, pendant/accent lighting if present, marble/stone sconce/accent if present, textured wall art, small plant/decor if present, and warm neutral palette.",
    "If a full-size chair or ottoman would block circulation, use a smaller visible equivalent instead of omitting the category.",
  ];

  const spatialOverride = [
    "Senior interior architect override: solve the room as a real floor plan before decoration.",
    "Keep the entry-to-kitchen/background circulation lane fully clear.",
    "Never place an accent chair, ottoman, stool, plant, side table, floor lamp, or decor in the walking route.",
    "Accent chair is optional; omit it if it cannot fit outside circulation.",
    "Plant is optional and must be small or medium, tucked to a side/corner, and never a dominant foreground object.",
    "If the moodboard shows a pendant/chandelier as a key item, include a plausible pendant above the seating or coffee table zone while preserving ceiling geometry and existing ceiling devices.",
    "Wall art, stone, marble, and palette cues may transfer as styling, not as architectural redesign. Keep the original floor unless the moodboard explicitly shows a floor material to transfer.",
    "Do not change lens feel, camera placement, or room shell proportions. The result must read as the same photograph after staging.",
    "If the moodboard sofa visibly includes pillows or cushions, include one or two matching pillows on the staged sofa.",
    "If a rug is used, it must read as a textile rug rather than hard tile, grout, or floor patterning.",
  ];

  return {
    ...brief,
    preserveHard: limitList(mergeUnique(brief.preserveHard, [
      "same camera angle, lens feel, crop, orientation, and perspective",
      "same ceiling plane and same visible ceiling device count, position, and shape family; do not infer or add vents/HVAC grilles",
      "same door, door swing implication, wall positions, baseboards, outlets, switches, fixed kitchenette/background, and window/opening positions",
    ]), 5),
    roomAnchors: limitList(mergeUnique(brief.roomAnchors, [
      "visible outlets and switch plates on the left wall, back wall, and right wall if present",
      "wall-mounted intercom/thermostat on the right wall if present",
      "entry door, door frame, handle, threshold, and adjacent wall edges",
      "fixed kitchenette/counter/cabinet footprint and faucet position",
      "baseboard lines, wall corners, wall breaks, and vertical column edges",
      "visible ceiling recessed lights/devices, detectors, sprinklers, and exposed ceiling points only; do not infer hidden vents",
    ]), 8),
    nonEditableAnchors: limitList(mergeUnique(brief.nonEditableAnchors, [
      "electrical outlets and switch plates must not move, disappear, duplicate, blur, or be covered by wall art; low outlets may be naturally hidden behind correctly scaled furniture",
      "wall-mounted intercom/thermostat must not move, disappear, duplicate, blur, or be covered",
      "door, kitchenette, baseboards, wall corners, and ceiling devices must not change count, position, or shape family",
      "do not add extra ceiling vents, square HVAC grilles, detectors, sprinklers, recessed lights, or mechanical grilles",
    ]), 6),
    spatialDiagnosis: limitList(mergeUnique(brief.spatialDiagnosis, [
      "identify the main usable furnishing wall/zone and keep the door-to-kitchen/background walking route clear",
      "identify visible ceiling devices by count, shape family, and position before adding pendant lighting",
      "identify outlets/switches and distinguish high visible anchors from low outlets that may sit behind furniture",
      "estimate sofa scale from outlets, baseboards, wall edges, door height, and kitchenette size",
    ]), 4),
    moodboardInventory: limitList(mergeUnique(brief.moodboardInventory, [
      "curved boucle sofa",
      "accent chair or rounded ottoman/pouf category",
      "round dark wood coffee table with sphere base",
      "round ottoman or pouf",
      "pendant/accent lighting cluster",
      "marble or stone wall sconce/accent",
      "textured wall art",
      "small plant/decor",
      "warm neutral palette",
    ]), 8),
    exactMatchProducts: limitList(mergeUnique(brief.exactMatchProducts, [
      "hero sofa if the moodboard shows a distinctive collection silhouette",
      "hero coffee table if the moodboard shows a distinctive top and base structure",
      "hero accent chair if the moodboard shows a distinctive wood frame and woven geometry",
      "hero pendant if the moodboard shows a distinctive woven or sculptural form",
    ]), 4),
    productIdentityRules: limitList(mergeUnique(brief.productIdentityRules, [
      "match hero products by silhouette first, then base or leg geometry, then material read, then proportion",
      "do not replace a hero coffee table with a generic round table of similar color",
      "if exact product identity cannot fit, omit the product rather than substitute a different design",
      "exact collection products outrank generic same-style substitutes",
    ]), 4),
    mustInclude: limitList(mergeUnique(brief.mustInclude, [
      "dominant moodboard sofa or closest equivalent",
      "coffee table or closest equivalent",
      "moodboard chair or rounded ottoman/pouf category as a compact visible piece if physically possible",
      "round ottoman or pouf if present in the moodboard and possible as a compact accent",
      "dominant moodboard wall art/material cue",
      "marble or stone sconce/accent if present in the moodboard",
      "pendant or chandelier if it is a prominent moodboard element and physically plausible",
      "small plant/decor if present in the moodboard without blocking circulation",
    ]), 5),
    optionalFurniture: limitList(mergeUnique(brief.optionalFurniture, ["accent chair", "ottoman", "plant", "side table", "floor lamp"]), 4),
    omitIfTight: limitList(mergeUnique(brief.omitIfTight, [
      "full-size accent chair only if it blocks circulation; otherwise use compact chair/ottoman/pouf",
      "large plant",
      "side table",
      "floor lamp",
    ]), 4),
    furniturePlacement: limitList(mergeUnique(brief.furniturePlacement, [
      "main sofa sits in the most usable living zone, fully visible and scaled to the wall",
      "sofa scale must be calibrated against outlets, baseboard height, wall edge, door height, and kitchenette size",
      "coffee table is centered inside the seating zone, not in the circulation path",
      "accent chair or ottoman/pouf only if it fits outside the entry-to-kitchen/background route; prefer compact scale over omission",
      "plant only as a small or medium edge/corner accent",
    ]), 5),
    circulationPlan: limitList(mergeUnique(brief.circulationPlan, [
      "reserve a clear route from entry door to kitchenette/background and window access",
      "leave the foreground and right-side walking path open when the room perspective shows the door and kitchenette on that side",
      "choose fewer furniture pieces instead of blocking circulation",
    ]), 3),
    lightingPlan: limitList(mergeUnique(brief.lightingPlan, [
      "include a moodboard-inspired pendant over the seating/coffee-table zone if the moodboard clearly contains one",
      "do not remove, move, or hallucinate existing ceiling fixtures/devices, detectors, sprinklers, or exposed ceiling points",
      "do not add square ceiling vents, HVAC grilles, extra recessed lights, extra detectors, or extra sprinklers",
      "pendant should use realistic frosted glass or fabric-glass material, warm internal glow, believable thickness, and metal rods/canopy; avoid plastic toy-like globes",
    ]), 4),
    forbiddenZones: limitList(mergeUnique(brief.forbiddenZones, [
      "door swing and entry walking route",
      "path from entry door to kitchenette/background",
      "kitchenette access zone",
      "foreground crop edge",
      "visible ceiling device positions",
      "visible outlet, switch plate, intercom, and thermostat positions",
    ]), 5),
    scaleRules: limitList(mergeUnique(brief.scaleRules, [
      "sofa must fit the wall and remain fully visible, but must not look miniature relative to outlets, baseboards, door, wall edge, and kitchenette",
      "sofa may naturally occlude low outlets if the placement is realistic; do not shrink the sofa merely to keep every low outlet visible",
      "accent chair must be secondary in size and never block the walking route",
      "plant height should stay below about 65 percent of wall height unless the moodboard clearly demands a tall plant and there is a free corner",
      "do not zoom in or crop tighter to hide layout problems",
    ]), 4),
    rejectIf: limitList(mergeUnique(brief.rejectIf, [
      "visible outlets, switches, intercom/thermostat, door, kitchenette, wall corners, baseboards, or ceiling devices are moved, erased, duplicated, or redrawn",
      "new ceiling vents, square HVAC grilles, detectors, sprinklers, recessed lights, or mechanical grilles appear",
      "two or more strong moodboard categories are missing",
      "chair/ottoman/pouf, marble/stone sconce/accent, plant/decor, or pendant is missing despite being visible in the moodboard and physically possible",
      "accent chair, ottoman, plant, or table blocks the entry-to-kitchen/background route",
      "sofa looks too small, toy-like, or squeezed between outlet plates instead of scaled from the wall and room anchors",
      "pendant lighting looks plastic, toy-like, or poorly integrated with the room lighting",
      "plant is oversized or dominates the foreground",
      "prominent moodboard pendant/chandelier is missing without a spatial reason",
      "ceiling devices, door, kitchenette/background, windows/openings, outlets, or switches change incorrectly",
      "furniture looks cramped, cut off, pasted in, or showroom-like instead of like a real apartment staging",
    ]), 6),
    architectReview: limitList(mergeUnique(brief.architectReview, [
      "all fixed outlets, switches, intercom/thermostat, ceiling devices, door, kitchenette, baseboards, and wall corners are preserved",
      "no new ceiling grilles, vents, recessed lights, detectors, or sprinklers are invented",
      "moodboard coverage includes sofa, coffee table, chair/ottoman/pouf, pendant/accent lighting, marble/stone sconce/accent, textured art, plant/decor, and palette when visible",
      "clear circulation from entry to kitchenette/background",
      "main sofa fully visible and correctly scaled against outlets, baseboards, wall edge, door, and kitchenette",
      "chair/ottoman/pouf included compactly unless it blocks circulation",
      "plant small/medium and not dominant",
      "pendant included if the moodboard shows it prominently",
      "pendant material reads as realistic frosted glass/fabric-glass, not plastic",
      "architecture and fixed ceiling/wall details preserved",
    ]), 5),
    renderPrompt: `${editLock.join("\n")}\n\n${moodboardCoverage.join("\n")}\n\n${brief.renderPrompt.trim()}\n\n${spatialOverride.join("\n")}`,
    negativeConstraints: limitList(mergeUnique(brief.negativeConstraints, [
      "no moved outlet",
      "no removed outlet",
      "no moved switch",
      "no removed switch",
      "no moved intercom or thermostat",
      "no added ceiling vent",
      "no added square HVAC grille",
      "no added recessed light",
      "no added detector or sprinkler",
      "no toy-like plastic pendant",
      "no undersized miniature sofa",
      "no missing moodboard ottoman or pouf when physically possible",
      "no missing marble or stone sconce/accent when physically possible",
      "no missing small plant/decor when physically possible",
      "no chair in walkway",
      "no ottoman in walkway",
      "no oversized plant",
      "no missing prominent moodboard pendant unless physically impossible",
      "no changed ceiling fixtures",
      "no changed door or kitchenette/background",
      "no tighter crop to hide layout issues",
      "no camera drift or lens drift",
      "no rug that reads like hard tile or grout",
      "no missing visible sofa pillows from the moodboard",
    ]), 10),
  };
}

function mergeUnique(existing: string[] | undefined, additions: string[]) {
  return Array.from(new Set([...(existing ?? []), ...additions].map((item) => item.trim()).filter(Boolean)));
}

function limitList(items: string[], limit: number) {
  return items.slice(0, limit);
}

function persistInBackground(tasks: Promise<unknown>[]) {
  void Promise.allSettled(tasks).then((results) => {
    for (const result of results) {
      if (result.status === "rejected") {
        console.error("Background persistence failed:", result.reason);
      }
    }
  });
}

function normalizeGeminiImageSize(value: FormDataEntryValue | null) {
  const requested = String(value || process.env.GEMINI_IMAGE_SIZE || "1K").toUpperCase();
  return requested === "1K" || requested === "2K" ? requested : "1K";
}

function normalizeOptionalModel(value: FormDataEntryValue | null) {
  const model = String(value || "").trim();
  return model || undefined;
}

function normalizeProvider(value: FormDataEntryValue | null, fallback: "gemini" | "none" | "openai") {
  const provider = String(value || fallback).trim().toLowerCase();
  return provider === "openai" || provider === "gemini" || provider === "none" ? provider : fallback;
}

function createCreativeBrief(): StagingBrief {
  return {
    preserve: [
      "camera angle",
      "perspective",
      "orientation",
      "main room architecture",
      "windows, doors, walls, ceiling, and fixed background",
    ],
    replace: ["movable furniture", "decor", "textiles", "lighting mood", "surface styling inspired by moodboard"],
    style: "Creative ChatGPT-like moodboard transfer",
    furniturePlan: ["Let the image model compose a beautiful real-room staging from the room and moodboard references."],
    emotionalDirection: "High-end realistic apartment photo with coherent moodboard style.",
    renderPrompt: buildCreativeGeminiPrompt(),
    negativeConstraints: [
      "no collage",
      "no different room",
      "no changed camera angle",
      "no warped furniture",
      "no plastic-looking lighting",
    ],
  };
}
