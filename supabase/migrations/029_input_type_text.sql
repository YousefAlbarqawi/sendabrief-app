-- Text input (AI prompts + rough/messy pasted notes, merged single input,
-- see TEXT_PROMPTS_AND_ROUGH_NOTES_INPUT_OVERVIEW.md). Voice notes reuse the
-- existing 'audio' value (already labeled "voice note transcription" in
-- generate-sop.ts) rather than adding a new one.
ALTER TYPE input_type ADD VALUE IF NOT EXISTS 'text';
