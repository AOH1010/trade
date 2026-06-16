/* eslint-disable @next/next/no-img-element */
"use client";

import { AlertCircle, Check, ImagePlus, Loader2, MessageSquare, Sparkles, UploadCloud } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import type { RenderResponse } from "@/lib/types";

type FileSlot = {
  file: File | null;
  previewUrl: string | null;
};

type ImageSize = "1K" | "2K";

const planOptions = [
  { label: "No planner", provider: "none", model: "none", note: "ChatGPT-like direct" },
  { label: "Gemini Flash Lite", provider: "gemini", model: "gemini-3.1-flash-lite", note: "fast planner" },
  { label: "Gemini 2.5 Flash", provider: "gemini", model: "gemini-2.5-flash", note: "default planner" },
  { label: "GPT 5.5 Pro", provider: "openai", model: "gpt-5.5-pro", note: "strong planner" },
  { label: "GPT 5 Mini", provider: "openai", model: "gpt-5-mini", note: "cheaper planner" },
] as const;

const imageOptions = [
  { label: "Gemini Flash Image", provider: "gemini", model: "gemini-3.1-flash-image", note: "Gemini render" },
  { label: "GPT Image 2", provider: "openai", model: "gpt-image-2", note: "OpenAI render" },
] as const;

type PlanOption = (typeof planOptions)[number];
type ImageOption = (typeof imageOptions)[number];

const emptySlot: FileSlot = { file: null, previewUrl: null };
const defaultPlanOption = planOptions[2];
const defaultImageOption = imageOptions[0];

export default function StagingApp() {
  const [room, setRoom] = useState<FileSlot>(emptySlot);
  const [moodboard, setMoodboard] = useState<FileSlot>(emptySlot);
  const [planOption, setPlanOption] = useState<PlanOption>(defaultPlanOption);
  const [imageOption, setImageOption] = useState<ImageOption>(defaultImageOption);
  const [imageSize, setImageSize] = useState<ImageSize>("1K");
  const [result, setResult] = useState<RenderResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [isGenerating, setIsGenerating] = useState(false);

  const canGenerate = Boolean(room.file && moodboard.file && !isGenerating);
  const statusText = useMemo(() => {
    if (!isGenerating) return "Ready";
    return `${planOption.label} -> ${imageOption.label}`;
  }, [imageOption.label, isGenerating, planOption.label]);

  useEffect(() => {
    if (!isGenerating) return;
    const startedAt = Date.now();
    const interval = window.setInterval(() => {
      setElapsedSeconds(Math.floor((Date.now() - startedAt) / 1000));
    }, 1000);
    return () => window.clearInterval(interval);
  }, [isGenerating]);

  async function handleGenerate() {
    if (!room.file || !moodboard.file) return;

    setIsGenerating(true);
    setElapsedSeconds(0);
    setError(null);
    setResult(null);

    const formData = new FormData();
    formData.append("roomImage", room.file);
    formData.append("moodboardImage", moodboard.file);
    formData.append("mode", "combo");
    formData.append("planProvider", planOption.provider);
    formData.append("planModel", planOption.model === "none" ? "" : planOption.model);
    formData.append("imageProvider", imageOption.provider);
    formData.append("imageModel", imageOption.model);
    formData.append("imageSize", imageSize);

    try {
      const response = await fetch("/api/render", {
        method: "POST",
        body: formData,
      });
      const payload = await response.json();

      if (!response.ok) {
        throw new Error(payload.error || "Render failed.");
      }

      setResult(payload as RenderResponse);
    } catch (renderError) {
      setError(renderError instanceof Error ? renderError.message : "Render failed.");
    } finally {
      setIsGenerating(false);
    }
  }

  return (
    <main className="min-h-screen bg-[#f7f7f4] text-[#181818]">
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-5 py-5 sm:px-6 lg:px-8">
        <header className="flex flex-col gap-3 border-b border-[#d8d6cf] pb-5 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-[#c5161d]">
              <Sparkles size={16} strokeWidth={2} />
              Jega Interior Staging
            </div>
            <h1 className="text-2xl font-semibold tracking-normal text-[#181818]">
              Room + moodboard renderer
            </h1>
          </div>
          <div className="flex items-center gap-2 text-sm text-[#57534a]">
            {isGenerating ? <Loader2 className="animate-spin" size={16} /> : <Check size={16} />}
            <span>{statusText}</span>
          </div>
        </header>

        <section className="grid gap-4 lg:grid-cols-[minmax(0,420px)_1fr]">
          <div className="flex flex-col gap-4">
            <UploadPanel
              index="1"
              label="Room image"
              slot={room}
              onChange={(nextFile) => setRoom(makeSlot(nextFile, room.previewUrl))}
            />
            <UploadPanel
              index="2"
              label="Moodboard image"
              slot={moodboard}
              onChange={(nextFile) => setMoodboard(makeSlot(nextFile, moodboard.previewUrl))}
            />

            <div className="rounded-md border border-[#d8d6cf] bg-white p-4">
              <div className="mb-3 flex items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-semibold">Generate</div>
                  <div className="mt-1 text-sm text-[#6b665d]">
                    {planOption.label} {"->"} {imageOption.label} ({imageOption.provider === "gemini" ? imageSize : "OpenAI"})
                  </div>
                </div>
                <button
                  className="inline-flex h-10 items-center justify-center gap-2 rounded-md bg-[#c5161d] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#a71117] disabled:cursor-not-allowed disabled:bg-[#d8d6cf] disabled:text-[#77736b]"
                  disabled={!canGenerate}
                  onClick={handleGenerate}
                  type="button"
                >
                  {isGenerating ? <Loader2 className="animate-spin" size={17} /> : <UploadCloud size={17} />}
                  Run
                </button>
              </div>

              <div className="mb-3 grid gap-3">
                <div>
                  <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-[#6b665d]">Plan model</div>
                  <div className="grid grid-cols-2 gap-2">
                    {planOptions.map((option) => (
                      <ModeButton
                        active={planOption.model === option.model}
                        description={`${option.provider === "none" ? "direct" : option.provider} - ${option.note}`}
                        key={option.model}
                        label={option.label}
                        onClick={() => {
                          setPlanOption(option);
                          if (option.provider === "none") setImageSize("1K");
                        }}
                      />
                    ))}
                  </div>
                </div>

                <div>
                  <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-[#6b665d]">Image model</div>
                  <div className="grid grid-cols-2 gap-2">
                    {imageOptions.map((option) => (
                      <ModeButton
                        active={imageOption.model === option.model}
                        description={`${option.provider} - ${option.note}`}
                        key={option.model}
                        label={option.label}
                        onClick={() => setImageOption(option)}
                      />
                    ))}
                  </div>
                </div>

                {imageOption.provider === "gemini" ? (
                  <div>
                    <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-[#6b665d]">Gemini image size</div>
                    <div className="grid grid-cols-2 gap-2">
                      <ModeButton
                        active={imageSize === "1K"}
                        description="cheaper, faster"
                        label="1K"
                        onClick={() => setImageSize("1K")}
                      />
                      <ModeButton
                        active={imageSize === "2K"}
                        description="slower test"
                        label="2K"
                        onClick={() => setImageSize("2K")}
                      />
                    </div>
                  </div>
                ) : null}
              </div>

              {error ? (
                <div className="flex gap-2 rounded-md border border-[#f0c8c8] bg-[#fff6f6] p-3 text-sm text-[#8a1f1f]">
                  <AlertCircle className="mt-0.5 shrink-0" size={16} />
                  <span>{error}</span>
                </div>
              ) : null}

              {result?.warnings.length ? (
                <div className="mt-3 rounded-md border border-[#e3dcc6] bg-[#fffaf0] p-3 text-sm text-[#6f5821]">
                  {result.warnings.join(" ")}
                </div>
              ) : null}
            </div>
          </div>

          <ResultsPanel
            elapsedSeconds={elapsedSeconds}
            imageOption={imageOption}
            imageSize={imageSize}
            isGenerating={isGenerating}
            planOption={planOption}
            result={result}
          />
        </section>
      </div>
    </main>
  );
}

function ModeButton({
  active,
  description,
  label,
  onClick,
}: {
  active: boolean;
  description: string;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      className={`rounded-md border px-3 py-2 text-left transition-colors ${
        active ? "border-[#c5161d] bg-[#fff4f4] text-[#181818]" : "border-[#d8d6cf] bg-white text-[#4f4a42] hover:bg-[#f7f7f4]"
      }`}
      onClick={onClick}
      type="button"
    >
      <div className="text-sm font-semibold">{label}</div>
      <div className="mt-0.5 text-xs text-[#6b665d]">{description}</div>
    </button>
  );
}

function ThinkingPanel({
  elapsedSeconds,
  imageOption,
  imageSize,
  planOption,
}: {
  elapsedSeconds: number;
  imageOption: ImageOption;
  imageSize: ImageSize;
  planOption: PlanOption;
}) {
  const steps = getThinkingSteps(planOption, imageOption, imageSize);
  const activeIndex = Math.min(
    steps.findLastIndex((step) => elapsedSeconds >= step.afterSeconds),
    steps.length - 1,
  );
  const activeStep = steps[Math.max(activeIndex, 0)];
  const estimate = estimateDuration(planOption, imageOption, imageSize);

  return (
    <div className="rounded-md border border-[#d8d6cf] bg-[#fbfaf7] p-3 text-[#6b665d]">
      <div className="mb-2 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-[#181818]">
          <Loader2 className="animate-spin" size={15} />
          AI thinking
        </div>
        <div className="font-mono text-xs text-[#8a857c]">{elapsedSeconds}s</div>
      </div>

      <div className="mb-3 text-sm leading-5">
        <span className="font-semibold text-[#181818]">{activeStep.label}</span>
        <br />
        {activeStep.description}
      </div>

      <div className="space-y-2">
        {steps.map((step, index) => {
          const state = index < activeIndex ? "done" : index === activeIndex ? "active" : "pending";
          return (
            <div className="flex items-start gap-2 text-xs" key={step.label}>
              <span
                className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
                  state === "done"
                    ? "border-[#2f7d4f] bg-[#2f7d4f] text-white"
                    : state === "active"
                      ? "border-[#c5161d] bg-[#fff4f4] text-[#c5161d]"
                      : "border-[#c9c6be] bg-white text-[#9a958d]"
                }`}
              >
                {state === "done" ? <Check size={10} /> : index + 1}
              </span>
              <div>
                <div className={state === "pending" ? "text-[#8a857c]" : "font-medium text-[#4f4a42]"}>{step.label}</div>
                <div className="text-[#77736b]">{step.short}</div>
              </div>
            </div>
          );
        })}
      </div>

      <div className="mt-3 rounded-md bg-white p-2 text-xs leading-5 text-[#77736b]">
        Stack: {planOption.label} {"->"} {imageOption.label}
        {imageOption.provider === "gemini" ? ` (${imageSize})` : ""}. Expected: {estimate}. This panel shows pipeline progress, not hidden chain-of-thought.
      </div>
    </div>
  );
}

function getThinkingSteps(planOption: PlanOption, imageOption: ImageOption, imageSize: ImageSize) {
  const hasPlanner = planOption.provider !== "none";
  const renderDescription =
    imageOption.provider === "gemini"
      ? `Rendering with Gemini image at ${imageSize}.`
      : "Rendering with OpenAI image model.";

  return [
    {
      afterSeconds: 0,
      description: "Normalizing uploads and preparing local run files.",
      label: "Preparing images",
      short: "Resize, orient, save room + moodboard.",
    },
    ...(hasPlanner
      ? [
          {
            afterSeconds: 3,
            description: `${planOption.label} is reading room anchors, moodboard inventory, and spatial constraints.`,
            label: "Planning staging brief",
            short: "Room analysis + moodboard analysis.",
          },
          {
            afterSeconds: 12,
            description: "Converting the plan into a concise image-render prompt.",
            label: "Building render brief",
            short: "Preserve rules + furniture plan.",
          },
        ]
      : [
          {
            afterSeconds: 3,
            description: "Using a short ChatGPT-like direct prompt without a separate planner call.",
            label: "Direct creative prompt",
            short: "Room + moodboard direct transfer.",
          },
        ]),
    {
      afterSeconds: hasPlanner ? 18 : 6,
      description: renderDescription,
      label: "Rendering image",
      short: "Image model is generating pixels.",
    },
    {
      afterSeconds: imageSize === "2K" ? 55 : 35,
      description: "Waiting for provider response, then saving image artifacts in the background.",
      label: "Finalizing result",
      short: "Provider wait + background save.",
    },
  ];
}

function estimateDuration(planOption: PlanOption, imageOption: ImageOption, imageSize: ImageSize) {
  if (imageOption.provider === "openai") return planOption.provider === "none" ? "varies by quota/model" : "slower, varies by quota/model";
  if (planOption.provider === "none") return imageSize === "2K" ? "35-80s" : "20-50s";
  return imageSize === "2K" ? "60-120s" : "35-75s";
}

function UploadPanel({
  index,
  label,
  onChange,
  slot,
}: {
  index: string;
  label: string;
  onChange: (file: File | null) => void;
  slot: FileSlot;
}) {
  return (
    <div className="rounded-md border border-[#d8d6cf] bg-white p-4">
      <div className="mb-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="flex h-6 w-6 items-center justify-center rounded-md border border-[#d8d6cf] text-sm font-semibold">
            {index}
          </span>
          <div className="text-sm font-semibold">{label}</div>
        </div>
        <label className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-md border border-[#c9c6be] px-3 text-sm font-medium transition-colors hover:bg-[#f2f0ea]">
          <ImagePlus size={16} />
          Choose
          <input
            accept="image/jpeg,image/png,image/webp"
            className="sr-only"
            onChange={(event) => onChange(event.target.files?.[0] ?? null)}
            type="file"
          />
        </label>
      </div>

      <div className="flex aspect-[4/3] items-center justify-center overflow-hidden rounded-md border border-[#e3e0d8] bg-[#f5f4ef]">
        {slot.previewUrl ? (
          <img alt={label} className="h-full w-full object-contain" src={slot.previewUrl} />
        ) : (
          <div className="flex flex-col items-center gap-2 text-sm text-[#77736b]">
            <ImagePlus size={22} />
            <span>No image selected</span>
          </div>
        )}
      </div>

      {slot.file ? (
        <div className="mt-3 truncate text-sm text-[#6b665d]">
          {slot.file.name} · {(slot.file.size / 1024 / 1024).toFixed(2)} MB
        </div>
      ) : null}
    </div>
  );
}

function ResultsPanel({
  elapsedSeconds,
  imageOption,
  imageSize,
  isGenerating,
  planOption,
  result,
}: {
  elapsedSeconds: number;
  imageOption: ImageOption;
  imageSize: ImageSize;
  isGenerating: boolean;
  planOption: PlanOption;
  result: RenderResponse | null;
}) {
  if (isGenerating) {
    return (
      <div className="min-h-[520px] rounded-md border border-[#d8d6cf] bg-white p-5">
        <div className="mb-4 flex items-center gap-2 text-sm font-semibold">
          <Loader2 className="animate-spin" size={17} />
          Rendering
        </div>
        <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_324px]">
          <div className="grid content-start gap-4 md:grid-cols-2">
            {Array.from({ length: 4 }).map((_, index) => (
              <div className="aspect-[4/3] rounded-md border border-[#e3e0d8] bg-[#f1f0eb]" key={index} />
            ))}
          </div>
          <ThinkingPanel
            elapsedSeconds={elapsedSeconds}
            imageOption={imageOption}
            imageSize={imageSize}
            planOption={planOption}
          />
        </div>
      </div>
    );
  }

  if (!result) {
    return (
      <div className="flex min-h-[520px] items-center justify-center rounded-md border border-[#d8d6cf] bg-white p-5 text-sm text-[#77736b]">
        Upload both images, then run the staging pipeline.
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {result.winner ? (
        <div className="rounded-md border border-[#c9c6be] bg-white p-4">
          <div className="mb-3 flex items-center justify-between gap-3">
            <div>
              <div className="text-sm font-semibold">Winner</div>
              <div className="mt-1 text-sm text-[#6b665d]">
                {result.winner.provider} - {modelLabel(result.winner.model)} - score {result.winner.score?.total ?? "not ranked"}
              </div>
            </div>
            {result.winner.warning ? (
              <span className="rounded-md border border-[#e3dcc6] px-2 py-1 text-xs text-[#6f5821]">
                {result.winner.warning}
              </span>
            ) : null}
          </div>
          <img
            alt="Winning staged interior"
            className="aspect-[16/10] w-full rounded-md border border-[#e3e0d8] object-contain"
            src={result.winner.imageUrl}
          />
          <div className="mt-3 text-sm text-[#6b665d]">Model: {modelLabel(result.winner.model)}</div>
        </div>
      ) : null}

      <div className="grid gap-4 md:grid-cols-2">
        {result.candidates.map((candidate) => (
          <div className="rounded-md border border-[#d8d6cf] bg-white p-3" key={candidate.id}>
            <img
              alt={`${candidate.provider} candidate`}
              className="aspect-[4/3] w-full rounded-md border border-[#e3e0d8] object-contain"
              src={candidate.imageUrl}
            />
            <div className="mt-3 flex items-start justify-between gap-3">
              <div>
                <div className="text-sm font-semibold">{candidate.id}</div>
                <div className="mt-1 text-sm text-[#6b665d]">{candidate.provider}</div>
                <div className="mt-1 text-sm text-[#6b665d]">Model: {modelLabel(candidate.model)}</div>
              </div>
              <div className="text-right text-sm font-semibold">{candidate.score?.total ?? "-"}/100</div>
            </div>
            {candidate.score?.comments ? (
              <p className="mt-2 text-sm leading-5 text-[#6b665d]">{candidate.score.comments}</p>
            ) : null}
          </div>
        ))}
      </div>

      <div className="rounded-md border border-[#d8d6cf] bg-white p-4">
        <div className="mb-2 text-sm font-semibold">Planner report</div>
        <div className="grid gap-3 text-sm text-[#4f4a42] md:grid-cols-2">
          <BriefList label="1. Room reading" values={mergePreview(result.brief.spatialDiagnosis, result.brief.roomAnchors)} />
          <BriefList label="2. Moodboard reading" values={result.brief.moodboardInventory ?? []} />
          <BriefList label="3. Layout plan" values={mergePreview(result.brief.furniturePlacement, result.brief.furniturePlan)} />
          <BriefList label="4. Circulation" values={result.brief.circulationPlan ?? []} />
          <BriefList label="5. Lighting plan" values={result.brief.lightingPlan ?? []} />
          <BriefList label="6. Guardrails" values={mergePreview(result.brief.preserveHard, result.brief.negativeConstraints)} />
        </div>
        <div className="mt-3 border-t border-[#e3e0d8] pt-3 text-sm leading-6 text-[#4f4a42]">
          <strong className="font-semibold text-[#181818]">Style:</strong> {result.brief.style}
          <br />
          <strong className="font-semibold text-[#181818]">Mood:</strong> {result.brief.emotionalDirection}
        </div>
      </div>

      <FeedbackPanel result={result} />
    </div>
  );
}

function FeedbackPanel({ result }: { result: RenderResponse }) {
  const [comment, setComment] = useState("");
  const [status, setStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [error, setError] = useState<string | null>(null);

  async function saveFeedback() {
    const trimmed = comment.trim();
    if (!trimmed) return;

    setStatus("saving");
    setError(null);

    const resultSummary = {
      winner: result.winner
        ? {
            id: result.winner.id,
            provider: result.winner.provider,
            model: result.winner.model,
            score: result.winner.score?.total ?? null,
          }
        : null,
      candidates: result.candidates.map((candidate) => ({
        id: candidate.id,
        provider: candidate.provider,
        model: candidate.model,
        score: candidate.score?.total ?? null,
      })),
      brief: result.brief,
    };

    try {
      const response = await fetch("/api/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          runId: result.runId,
          comment: trimmed,
          resultSummary,
        }),
      });
      const payload = await response.json();

      if (!response.ok) {
        throw new Error(payload.error || "Could not save feedback.");
      }

      setStatus("saved");
      setComment("");
    } catch (feedbackError) {
      setStatus("error");
      setError(feedbackError instanceof Error ? feedbackError.message : "Could not save feedback.");
    }
  }

  return (
    <div className="rounded-md border border-[#d8d6cf] bg-white p-4">
      <div className="mb-3 flex items-center gap-2 text-sm font-semibold">
        <MessageSquare size={16} />
        Comment for learning
      </div>
      <textarea
        className="min-h-28 w-full resize-y rounded-md border border-[#c9c6be] bg-white p-3 text-sm leading-6 outline-none transition-colors placeholder:text-[#8a857c] focus:border-[#c5161d]"
        onChange={(event) => {
          setComment(event.target.value);
          if (status !== "saving") setStatus("idle");
        }}
        placeholder="Example: layout is good, sofa is too large, mood is close, next run should use warmer lighting and a smaller rug."
        value={comment}
      />
      <div className="mt-3 flex items-center justify-between gap-3">
        <div className="text-sm text-[#6b665d]">
          {status === "saved" ? "Saved to feedback.json" : null}
          {status === "error" ? error : null}
        </div>
        <button
          className="inline-flex h-9 items-center justify-center rounded-md bg-[#181818] px-3 text-sm font-semibold text-white transition-colors hover:bg-[#33302b] disabled:cursor-not-allowed disabled:bg-[#d8d6cf] disabled:text-[#77736b]"
          disabled={!comment.trim() || status === "saving"}
          onClick={saveFeedback}
          type="button"
        >
          {status === "saving" ? "Saving" : "Save comment"}
        </button>
      </div>
    </div>
  );
}

function BriefList({ label, values }: { label: string; values: string[] }) {
  const visibleValues = values.filter(Boolean).slice(0, 7);
  return (
    <div>
      <div className="mb-1 font-semibold text-[#181818]">{label}</div>
      {visibleValues.length ? (
        <ul className="space-y-1">
          {visibleValues.map((value) => (
            <li key={value}>{value}</li>
          ))}
        </ul>
      ) : (
        <div className="text-[#8a857c]">Not available for this run.</div>
      )}
    </div>
  );
}

function mergePreview(primary: string[] | undefined, secondary: string[] | undefined) {
  return [...(primary ?? []), ...(secondary ?? [])];
}

function modelLabel(model: string | undefined) {
  return model || "not recorded";
}

function makeSlot(file: File | null, oldPreviewUrl: string | null): FileSlot {
  if (oldPreviewUrl) URL.revokeObjectURL(oldPreviewUrl);
  if (!file) return emptySlot;
  return { file, previewUrl: URL.createObjectURL(file) };
}
