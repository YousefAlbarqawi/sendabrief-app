/**
 * Single source of truth for file upload ceilings.
 *
 * These were previously hardcoded in six places (two client forms, three
 * server actions, the extension's transcribe route) and had already drifted:
 * documents were 25 MB in the app but 50 MB on /try, and the meeting-recording
 * path allowed exactly 25 MB while every other audio path used 24 MB. Import
 * from here rather than redeclaring a number.
 *
 * Plain module with no server-only imports, so client components can use it
 * for their pre-upload checks and render the same figures in copy.
 */

/**
 * Documents (PDF / DOC(X) / PPT(X)).
 *
 * Bounded by the sop-document-uploads bucket (migration 055) rather than by
 * any API. The practical ceiling past this is the model's context window once
 * the file is parsed to text, which the extraction path guards separately.
 */
export const MAX_DOCUMENT_BYTES = 50 * 1024 * 1024; // 50 MB

/**
 * Audio and video for transcription.
 *
 * Groq's Whisper endpoint hard-rejects anything over 25 MB, so this sits just
 * under it. Do not raise: a larger value doesn't buy a larger upload, it just
 * moves the failure to after the file has been uploaded and the user has
 * waited, and returns an opaque provider error instead of a clear one.
 */
export const MAX_AUDIO_BYTES = 24 * 1024 * 1024; // 24 MB

/** Human-readable size, for error messages and hints. */
export function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** Whole-megabyte figure, for copy like "up to 50 MB". */
export function megabytes(bytes: number): number {
  return Math.round(bytes / (1024 * 1024));
}
