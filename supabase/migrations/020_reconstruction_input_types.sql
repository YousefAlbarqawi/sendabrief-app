-- Reconstruction: new input types for the 4 priority inputs.
-- Voice narration is not its own input_type — it attaches to a screen
-- recording capture session (see SCREEN_RECORDING / VOICE_NARRATION
-- overview docs), so it rides on 'screen_recording' with narration
-- fields on the individual step, not a separate top-level type.
ALTER TYPE input_type ADD VALUE IF NOT EXISTS 'manual';
ALTER TYPE input_type ADD VALUE IF NOT EXISTS 'document';
ALTER TYPE input_type ADD VALUE IF NOT EXISTS 'screen_recording';
