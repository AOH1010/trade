# Jega Interior Staging MVP

Local web app for the MVP flow:

1. Upload a real room image.
2. Upload an interior moodboard image.
3. Generate 4 staged room candidates, rank them, and inspect the winning result.

The app uses a Jega Interior Staging Skill implemented as prompt templates, a staging brief JSON schema, and a QC rubric. It does not fine-tune any model.

## Setup

Fill in `.env.local`:

```bash
OPENAI_API_KEY=
GEMINI_API_KEY=

OPENAI_ANALYSIS_MODEL=gpt-5.5-pro
OPENAI_IMAGE_MODEL=gpt-image-2
OPENAI_IMAGE_QUALITY=high
RENDER_MODE=guided-gemini

GEMINI_IMAGE_MODEL=gemini-3.1-flash-image
GEMINI_IMAGE_SIZE=1K
GEMINI_ANALYSIS_MODEL=gemini-3.1-flash-lite
GEMINI_ANALYSIS_FALLBACK_MODEL=gemini-2.5-flash
MAX_NORMALIZED_IMAGE_EDGE=1280
```

Run the development server:

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Pipeline

- `POST /api/render` accepts multipart `roomImage` and `moodboardImage`.
- Images are normalized and stored under `data/runs/{runId}`.
- The UI exposes two useful modes:
  - `Creative`: ChatGPT-like direct moodboard transfer with a short prompt, usually best for fast aesthetic iteration.
  - `Fast strict`: direct room + moodboard Gemini image call with harder preservation rules.
  - `Quality`: Gemini planner/brief first, then Gemini image render; slower but better for constraint-heavy tests.
- The current UI also lets you mix planner and image models independently:
  - planner: no planner, Gemini, or GPT;
  - image generation: Gemini image or GPT image.
- Default server `guided-gemini` mode creates a short Gemini brief, then sends the room, moodboard, and brief to Gemini image generation for 1 output.
- Benchmark mode is still available by setting `RENDER_MODE=benchmark`; it creates a brief, renders 4 candidates, and ranks them.

## Verification

```bash
npm run lint
npm run build
```

## Notes

- Generated images and run metadata are local only.
- The MVP output is a concept/render direction, not exact SKU placement.
- Fine-tuning should wait until there are at least 100-300 accepted/rejected examples.

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
