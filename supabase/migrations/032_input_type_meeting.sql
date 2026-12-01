-- Meeting recordings/transcripts get their own tag, distinct from the
-- generic "transcript" value (kept for existing rows/other callers).
ALTER TYPE input_type ADD VALUE IF NOT EXISTS 'meeting';
