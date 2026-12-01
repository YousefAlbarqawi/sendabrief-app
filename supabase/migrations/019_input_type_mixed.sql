-- Add 'mixed' variant for SOPs generated from multiple sources.
ALTER TYPE input_type ADD VALUE IF NOT EXISTS 'mixed';
