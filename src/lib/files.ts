import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import type { UploadedImage } from "./types";

const DATA_ROOT = path.join(process.cwd(), "data", "runs");
const MAX_FILE_BYTES = 20 * 1024 * 1024;
const MAX_NORMALIZED_EDGE = Number(process.env.MAX_NORMALIZED_IMAGE_EDGE || 1280);
const SUPPORTED_MIME_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

export function createRunId() {
  return `${new Date().toISOString().replace(/[:.]/g, "-")}-${crypto.randomUUID().slice(0, 8)}`;
}

export function getRunDir(runId: string) {
  assertSafeSegment(runId);
  return path.join(DATA_ROOT, runId);
}

export function getRunFilePath(runId: string, fileName: string) {
  assertSafeSegment(runId);
  assertSafeSegment(fileName);
  return path.join(getRunDir(runId), fileName);
}

export async function ensureRunDir(runId: string) {
  await mkdir(getRunDir(runId), { recursive: true });
}

export async function normalizeUpload(file: File, targetName: string): Promise<UploadedImage> {
  if (!file || file.size === 0) {
    throw new Error(`${targetName} is required.`);
  }

  if (file.size > MAX_FILE_BYTES) {
    throw new Error(`${targetName} must be smaller than 20MB.`);
  }

  if (!SUPPORTED_MIME_TYPES.has(file.type)) {
    throw new Error(`${targetName} must be a JPEG, PNG, or WebP image.`);
  }

  const source = Buffer.from(await file.arrayBuffer());
  const buffer = await sharp(source)
    .rotate()
    .resize({ width: MAX_NORMALIZED_EDGE, height: MAX_NORMALIZED_EDGE, fit: "inside", withoutEnlargement: true })
    .png()
    .toBuffer();

  const metadata = await sharp(buffer).metadata();
  const width = metadata.width ?? 1024;
  const height = metadata.height ?? 1024;

  return {
    buffer,
    dataUrl: `data:image/png;base64,${buffer.toString("base64")}`,
    filename: `${targetName}.png`,
    height,
    mimeType: "image/png",
    width,
  };
}

export async function extractMoodboardHeroReference(image: UploadedImage): Promise<UploadedImage | null> {
  const { data, info } = await sharp(image.buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const width = info.width;
  const height = info.height;
  const channels = info.channels;
  const pixelCount = width * height;
  const mask = new Uint8Array(pixelCount);

  for (let index = 0; index < pixelCount; index += 1) {
    const offset = index * channels;
    const r = data[offset] ?? 255;
    const g = data[offset + 1] ?? 255;
    const b = data[offset + 2] ?? 255;
    const a = data[offset + 3] ?? 255;
    const brightness = (r + g + b) / 3;
    const chroma = Math.max(r, g, b) - Math.min(r, g, b);
    const nearWhite = brightness > 244 && chroma < 18;
    mask[index] = a > 24 && !nearWhite ? 1 : 0;
  }

  const visited = new Uint8Array(pixelCount);
  const components: Array<{ left: number; top: number; width: number; height: number; area: number; score: number }> = [];
  const queue = new Int32Array(pixelCount);
  const minArea = Math.max(900, Math.floor(pixelCount * 0.002));

  for (let start = 0; start < pixelCount; start += 1) {
    if (!mask[start] || visited[start]) continue;

    let head = 0;
    let tail = 0;
    queue[tail++] = start;
    visited[start] = 1;

    let minX = width;
    let minY = height;
    let maxX = 0;
    let maxY = 0;
    let area = 0;

    while (head < tail) {
      const index = queue[head++];
      const x = index % width;
      const y = Math.floor(index / width);
      area += 1;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;

      if (x > 0) visitNeighbor(index - 1);
      if (x < width - 1) visitNeighbor(index + 1);
      if (y > 0) visitNeighbor(index - width);
      if (y < height - 1) visitNeighbor(index + width);
    }

    const bboxWidth = maxX - minX + 1;
    const bboxHeight = maxY - minY + 1;
    const bboxArea = bboxWidth * bboxHeight;
    const fillRatio = area / bboxArea;
    const aspectRatio = bboxWidth / bboxHeight;

    if (
      area < minArea ||
      bboxWidth < 36 ||
      bboxHeight < 36 ||
      fillRatio < 0.09 ||
      aspectRatio > 6 ||
      aspectRatio < 0.12
    ) {
      continue;
    }

    const touchesCanvasEdge = minX <= 3 || minY <= 3 || maxX >= width - 4 || maxY >= height - 4;
    const rectangularPenalty = fillRatio > 0.82 ? 0.28 : fillRatio > 0.68 ? 0.55 : 1;
    const slenderPenalty = aspectRatio < 0.22 || aspectRatio > 4.5 ? 0.4 : 1;
    const edgePenalty = touchesCanvasEdge ? 0.72 : 1;
    const score = area * fillRatio * rectangularPenalty * slenderPenalty * edgePenalty;
    components.push({ left: minX, top: minY, width: bboxWidth, height: bboxHeight, area, score });

    function visitNeighbor(nextIndex: number) {
      if (!mask[nextIndex] || visited[nextIndex]) return;
      visited[nextIndex] = 1;
      queue[tail++] = nextIndex;
    }
  }

  const heroComponents = components
    .sort((a, b) => b.score - a.score)
    .filter((component) => component.width < width * 0.92 || component.height < height * 0.92)
    .slice(0, 4);

  if (heroComponents.length === 0) return null;

  const tileSize = 256;
  const padding = 18;
  const columns = heroComponents.length <= 3 ? heroComponents.length : 3;
  const rows = Math.ceil(heroComponents.length / 3);
  const canvasWidth = columns * tileSize;
  const canvasHeight = rows * tileSize;

  const composites = await Promise.all(
    heroComponents.map(async (component, index) => {
      const left = Math.max(0, component.left - padding);
      const top = Math.max(0, component.top - padding);
      const extractWidth = Math.min(width - left, component.width + padding * 2);
      const extractHeight = Math.min(height - top, component.height + padding * 2);
      const tile = await sharp(image.buffer)
        .extract({ left, top, width: extractWidth, height: extractHeight })
        .resize(tileSize - 28, tileSize - 28, { fit: "contain", background: { r: 255, g: 255, b: 255, alpha: 1 } })
        .extend({ top: 14, bottom: 14, left: 14, right: 14, background: { r: 255, g: 255, b: 255, alpha: 1 } })
        .png()
        .toBuffer();

      return {
        input: tile,
        left: (index % 3) * tileSize,
        top: Math.floor(index / 3) * tileSize,
      };
    }),
  );

  const buffer = await sharp({
    create: {
      width: canvasWidth,
      height: canvasHeight,
      channels: 4,
      background: { r: 255, g: 255, b: 255, alpha: 1 },
    },
  })
    .composite(composites)
    .png()
    .toBuffer();

  return {
    buffer,
    dataUrl: `data:image/png;base64,${buffer.toString("base64")}`,
    filename: "moodboard-heroes.png",
    height: canvasHeight,
    mimeType: "image/png",
    width: canvasWidth,
  };
}

export async function saveUploadedImage(runId: string, image: UploadedImage) {
  await writeFile(getRunFilePath(runId, image.filename), image.buffer);
}

export async function saveJson(runId: string, fileName: string, value: unknown) {
  await writeFile(getRunFilePath(runId, fileName), `${JSON.stringify(value, null, 2)}\n`, "utf8");
}

export async function saveImageBase64(runId: string, fileName: string, base64: string) {
  await writeFile(getRunFilePath(runId, fileName), Buffer.from(base64, "base64"));
}

export async function readRunFile(runId: string, fileName: string) {
  return readFile(getRunFilePath(runId, fileName));
}

export function publicRunFileUrl(runId: string, fileName: string) {
  return `/api/files/${encodeURIComponent(runId)}/${encodeURIComponent(fileName)}`;
}

export function pickOpenAiSize(room: UploadedImage) {
  const ratio = room.width / room.height;
  if (ratio > 1.2) return "1536x1024";
  if (ratio < 0.83) return "1024x1536";
  return "1024x1024";
}

export function pickGeminiAspectRatio(room: UploadedImage) {
  const ratio = room.width / room.height;
  if (ratio > 1.9) return "21:9";
  if (ratio > 1.45) return "16:9";
  if (ratio > 1.15) return "4:3";
  if (ratio > 0.9) return "1:1";
  if (ratio > 0.72) return "3:4";
  return "9:16";
}

function assertSafeSegment(value: string) {
  if (!/^[a-zA-Z0-9._-]+$/.test(value)) {
    throw new Error("Unsafe file path segment.");
  }
}
