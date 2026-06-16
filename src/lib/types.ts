export type UploadedImage = {
  buffer: Buffer;
  dataUrl: string;
  filename: string;
  height: number;
  mimeType: string;
  width: number;
};

export type StagingBrief = {
  preserve: string[];
  preserveHard?: string[];
  roomAnchors?: string[];
  nonEditableAnchors?: string[];
  replace: string[];
  spatialDiagnosis?: string[];
  moodboardInventory?: string[];
  exactMatchProducts?: string[];
  productIdentityRules?: string[];
  materialTransferAllowed?: string[];
  mustInclude?: string[];
  optionalFurniture?: string[];
  omitIfTight?: string[];
  furniturePlacement?: string[];
  circulationPlan?: string[];
  lightingPlan?: string[];
  forbiddenZones?: string[];
  scaleRules?: string[];
  rejectIf?: string[];
  architectReview?: string[];
  style: string;
  furniturePlan: string[];
  emotionalDirection: string;
  renderPrompt: string;
  negativeConstraints: string[];
};

export type CandidateScore = {
  preserveLayout: number;
  moodboardMatch: number;
  realism: number;
  furnitureLayout: number;
  emotionalMood: number;
  total: number;
  comments: string;
};

export type RenderCandidate = {
  id: string;
  provider: "openai" | "gemini";
  model: string;
  imageUrl: string;
  fileName: string;
  score?: CandidateScore;
  warning?: string;
};

export type RenderResponse = {
  runId: string;
  brief: StagingBrief;
  candidates: RenderCandidate[];
  winner?: RenderCandidate;
  warnings: string[];
};
