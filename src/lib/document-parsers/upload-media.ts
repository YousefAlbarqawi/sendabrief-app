import { randomUUID } from "crypto";
import { getAdminClient } from "@/lib/supabase/admin";

const MEDIA_BUCKET = "sop-document-media";
// Matches RichTextEditor.tsx's convention for step-embedded images.
const SIGNED_URL_TTL_SECONDS = 60 * 60 * 24 * 365 * 10; // 10 years

const EXT_BY_CONTENT_TYPE: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/gif": "gif",
  "image/webp": "webp",
};

export function extFromContentType(contentType: string): string {
  return EXT_BY_CONTENT_TYPE[contentType] ?? "png";
}

/**
 * Hard ceiling on images taken from one document, in count and in bytes.
 *
 * Measured on a 700-page 24 MB PDF: 2,100 images and 1.2 GB written to
 * Storage from a single upload, 150s spent doing it. That is a cost and
 * storage problem as much as a slow one.
 *
 * Both limits are needed. Count alone says nothing about size, and the
 * documents with the largest images are exactly the ones where it matters:
 * eighty 300-DPI page scans at 2550x3300 are ~33 MB of raw pixels each.
 * Bytes alone would admit thousands of tiny icons.
 *
 * These live here, next to the upload they bound, so PDF, DOCX and PPTX
 * cannot drift apart on what "too many images" means.
 */
export const MAX_EXTRACTED_IMAGES = 80;
export const MAX_EXTRACTED_IMAGE_BYTES = 50 * 1024 * 1024;

/** Which limit stopped extraction before the document ran out of images. */
export type ImageTruncation = "count" | "bytes";

export interface ImageBudget {
  /** Accepts an image of this size, or refuses it and records which cap
   *  stopped it. A refusal is terminal for the document: once either limit
   *  is reached nothing later can fit either, so callers should stop rather
   *  than skip this one and continue. */
  tryTake(bytes: number): boolean;
  /** True once a cap has been hit. Lets an outer loop (pages, slides) break
   *  without first reading another image it cannot use. */
  isExhausted(): boolean;
  /** Which cap bound, or null while everything still fits. */
  readonly truncated: ImageTruncation | null;
}

/**
 * Tracks one document's image allowance across every page, slide or
 * paragraph of it.
 *
 * Deliberately counts at the point an image is accepted rather than when its
 * upload finishes, so the budget tracks the memory and storage committed
 * rather than lagging behind the network.
 */
export function createImageBudget(): ImageBudget {
  let count = 0;
  let bytes = 0;
  let truncated: ImageTruncation | null = null;

  return {
    get truncated() {
      return truncated;
    },
    isExhausted() {
      return truncated !== null;
    },
    tryTake(size: number) {
      if (count >= MAX_EXTRACTED_IMAGES) {
        truncated ??= "count";
        return false;
      }
      if (bytes + size > MAX_EXTRACTED_IMAGE_BYTES) {
        truncated ??= "bytes";
        return false;
      }
      count++;
      bytes += size;
      return true;
    },
  };
}

export interface UploadSlots {
  /** Resolves once a slot is free. Every acquire needs a matching release. */
  acquire(): Promise<void>;
  release(): void;
}

/**
 * A counting semaphore for in-flight image uploads.
 *
 * Each `uploadExtractedImage` call is two Supabase round trips, so a document
 * whose images upload one at a time spends most of its parse waiting on the
 * network: a long illustrated PDF can burn the whole function budget before
 * the model is even called, and the request dies with no response at all.
 * Running them concurrently fixes that, but running them *unbounded* trades
 * the time limit for a memory limit, since every encoded image would then sit
 * in memory at once.
 *
 * Callers acquire before encoding and release when the upload settles, which
 * caps both at once - see queuePageImageUploads in pdf.ts for the pattern,
 * and why acquiring that early also matters for pdf.js's page lifetime.
 */
export function createUploadSlots(max: number): UploadSlots {
  let active = 0;
  const waiting: (() => void)[] = [];

  return {
    async acquire() {
      if (active < max) {
        active++;
        return;
      }
      await new Promise<void>((resolve) => waiting.push(resolve));
      active++;
    },
    release() {
      active--;
      waiting.shift()?.();
    },
  };
}

/**
 * Uploads one extracted document image to the shared sop-document-media
 * bucket (scoped to userId's folder) and returns a long-lived signed URL.
 * Shared by every document parser (DOCX, PPTX, PDF) so the bucket/TTL/path
 * convention only lives in one place. Returns null on upload failure -
 * callers treat that as "skip this image" rather than failing the whole
 * document.
 */
export async function uploadExtractedImage(
  buffer: Buffer,
  contentType: string,
  userId: string
): Promise<string | null> {
  const admin = getAdminClient();
  const ext = extFromContentType(contentType);
  const path = `${userId}/${randomUUID()}.${ext}`;

  const { error: uploadError } = await admin.storage
    .from(MEDIA_BUCKET)
    .upload(path, buffer, { contentType, upsert: false });

  if (uploadError) return null;

  const { data: signedData } = await admin.storage
    .from(MEDIA_BUCKET)
    .createSignedUrl(path, SIGNED_URL_TTL_SECONDS);

  return signedData?.signedUrl ?? null;
}
