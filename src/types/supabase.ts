// Hand-written types matching supabase/migrations/001_init.sql + 002_billing.sql
// Replace with `supabase gen types typescript` output after connecting to a live project.

export type PlanTier = 'free' | 'pro';
export type MemberRole = 'owner' | 'manager' | 'editor' | 'member';
export type ReviewCadence = 'weekly' | 'monthly' | 'quarterly' | 'yearly' | 'none';
export type TeamMemberRole = 'manager' | 'member' | 'read_only';
export type SopGrantRole = 'manager' | 'editor' | 'read_only';
export type SopDraftStatus = 'pending' | 'approved' | 'rejected';
export type SopTranslationStatus = 'pending_review' | 'published' | 'stale';
/** Single source of truth for valid input types — the v1 API validates
 *  against this array so it can't silently drift from the real union again. */
export const INPUT_TYPES = [
  'transcript',
  'audio',
  'chat',
  'mixed',
  'manual',
  'document',
  'screen_recording',
  'text',
  'meeting',
] as const;
export type InputType = (typeof INPUT_TYPES)[number];

/** Plain sequential step (default), a branching question, or a terminal
 *  node. Absent `type` on older/AI-generated steps means `"step"` — every
 *  reader must treat `type` as optional and fall back to `"step"`. */
export type SopStepType = "step" | "decision" | "end";

/** One answer/outcome of a decision step, pointing at the step it leads
 *  to by stable id (not array position, so reordering never breaks a
 *  branch). `targetStepId: null` means that answer ends the procedure. */
export type SopStepBranch = {
  id: string;
  label: string;
  targetStepId: string | null;
};

export type SopStep = {
  /** Stable identity, independent of array position — required for
   *  decision branches to reference a step across reorders. Optional on
   *  the type because older rows and every AI-generation path predate
   *  this field; the manual editor backfills it for steps it touches. */
  id?: string;
  order: number;
  /** Defaults to `"step"` when absent. */
  type?: SopStepType;
  text: string;
  /** Rich-text HTML for the step body. Manual-writing editor's finishing
   *  layer — when present, renders instead of the plain `text` field.
   *  Sanitize on render; never `dangerouslySetInnerHTML` unsanitized. */
  richText?: string;
  /** Only meaningful when `type === "decision"`. */
  branches?: SopStepBranch[];
  /** Free-text timing expectation for this step, e.g. "Within 24 hours"
   *  or "Same business day". Optional — not every step needs an SLA. */
  sla?: string | null;
  /** Screen recording: annotated screenshot URL for this step. */
  screenshotUrl?: string;
  /** Screen recording: highlight box over the clicked element, in
   *  fractional (0-1) coordinates relative to the screenshot. */
  annotationBox?: { x: number; y: number; width: number; height: number };
  /** Voice narration: transcript text captured live for this step
   *  during a screen recording capture session. */
  narrationTranscript?: string;
  /** Document upload: which uploaded file (and page/section, if known)
   *  this step was extracted from. */
  sourceDocRef?: { fileName: string; page?: number; section?: string };
  /** Document upload: image/diagram carried over from the source file. */
  extractedMediaUrl?: string;
};

/** A glossary entry for a term used in the SOP that isn't self-explanatory
 *  to someone outside the process. Distinct from `notes` (policy-level
 *  guidance) — this is vocabulary, not instruction. */
export type SopDefinition = {
  term: string;
  definition: string;
};

export type Database = {
  public: {
    Tables: {
      workspaces: {
        Row: {
          id: string;
          name: string;
          owner_id: string;
          plan: PlanTier;
          created_at: string;
          lemonsqueezy_customer_id: string | null;
          lemonsqueezy_subscription_id: string | null;
          plan_expires_at: string | null;
          scheduled_plan: string | null;
          /** Display-only — never gate access on this. See migration 052. */
          trial_ends_at: string | null;
          onboarding_skipped: boolean;
          /** Business function the owner picked at step 1. See migration 056. */
          onboarding_role: string | null;
          /** The process they chose to write first, so it can be named back to them. */
          onboarding_process: string | null;
          onboarding_started_at: string | null;
          onboarding_completed_at: string | null;
          resume_dismissed_at: string | null;
          checklist_dismissed_at: string | null;
          total_sops_created: number;
          brand_logo_url: string | null;
          brand_color: string | null;
          brand_name: string | null;
        };
        Insert: {
          id?: string;
          name: string;
          owner_id: string;
          plan?: PlanTier;
          created_at?: string;
          lemonsqueezy_customer_id?: string | null;
          lemonsqueezy_subscription_id?: string | null;
          plan_expires_at?: string | null;
          scheduled_plan?: string | null;
          trial_ends_at?: string | null;
          onboarding_skipped?: boolean;
          onboarding_role?: string | null;
          onboarding_process?: string | null;
          onboarding_started_at?: string | null;
          onboarding_completed_at?: string | null;
          resume_dismissed_at?: string | null;
          checklist_dismissed_at?: string | null;
          total_sops_created?: number;
          brand_logo_url?: string | null;
          brand_color?: string | null;
          brand_name?: string | null;
        };
        Update: {
          id?: string;
          name?: string;
          owner_id?: string;
          plan?: PlanTier;
          created_at?: string;
          lemonsqueezy_customer_id?: string | null;
          lemonsqueezy_subscription_id?: string | null;
          plan_expires_at?: string | null;
          scheduled_plan?: string | null;
          trial_ends_at?: string | null;
          onboarding_skipped?: boolean;
          onboarding_role?: string | null;
          onboarding_process?: string | null;
          onboarding_started_at?: string | null;
          onboarding_completed_at?: string | null;
          resume_dismissed_at?: string | null;
          checklist_dismissed_at?: string | null;
          total_sops_created?: number;
          brand_logo_url?: string | null;
          brand_color?: string | null;
          brand_name?: string | null;
        };
        Relationships: [];
      };
      /**
       * One row per lifecycle email actually sent. See migration 056.
       *
       * The unique (user_id, email_key) constraint is the idempotency
       * guarantee for the daily cron: the send path inserts first and only
       * sends when the insert wins, so a duplicate run conflicts rather than
       * delivering a second copy.
       */
      lifecycle_emails: {
        Row: {
          id: string;
          user_id: string;
          /** 'onboarding_stall' | 'first_sop_live' | 'second_sop' */
          email_key: string;
          sent_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          email_key: string;
          sent_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          email_key?: string;
          sent_at?: string;
        };
        Relationships: [];
      };
      workspace_members: {
        Row: {
          id: string;
          workspace_id: string;
          user_id: string;
          role: MemberRole;
          joined_at: string;
          can_use_api: boolean;
          can_share_with_clients: boolean;
        };
        Insert: {
          id?: string;
          workspace_id: string;
          user_id: string;
          role?: MemberRole;
          joined_at?: string;
          can_use_api?: boolean;
          can_share_with_clients?: boolean;
        };
        Update: {
          id?: string;
          workspace_id?: string;
          user_id?: string;
          role?: MemberRole;
          joined_at?: string;
          can_use_api?: boolean;
          can_share_with_clients?: boolean;
        };
        Relationships: [];
      };
      sops: {
        Row: {
          id: string;
          workspace_id: string;
          title: string;
          trigger: string | null;
          steps: SopStep[];
          roles: string[];
          notes: string | null;
          definitions: SopDefinition[];
          input_type: InputType;
          created_at: string;
          updated_at: string;
          verified_at: string;
          share_token: string | null;
          content_version: number;
          unattached_media: string[];
          folder_id: string | null;
          review_cadence: ReviewCadence;
          assigned_verifier_id: string | null;
          review_due_at: string | null;
          require_review: boolean;
        };
        Insert: {
          id?: string;
          workspace_id: string;
          title: string;
          trigger?: string | null;
          steps?: SopStep[];
          roles?: string[];
          notes?: string | null;
          definitions?: SopDefinition[];
          input_type?: InputType;
          created_at?: string;
          updated_at?: string;
          verified_at?: string;
          share_token?: string | null;
          content_version?: number;
          unattached_media?: string[];
          folder_id?: string | null;
          review_cadence?: ReviewCadence;
          assigned_verifier_id?: string | null;
          review_due_at?: string | null;
          require_review?: boolean;
        };
        Update: {
          id?: string;
          workspace_id?: string;
          title?: string;
          trigger?: string | null;
          steps?: SopStep[];
          roles?: string[];
          notes?: string | null;
          definitions?: SopDefinition[];
          input_type?: InputType;
          created_at?: string;
          updated_at?: string;
          verified_at?: string;
          share_token?: string | null;
          content_version?: number;
          unattached_media?: string[];
          folder_id?: string | null;
          review_cadence?: ReviewCadence;
          assigned_verifier_id?: string | null;
          review_due_at?: string | null;
          require_review?: boolean;
        };
        Relationships: [];
      };
      sop_versions: {
        Row: {
          id: string;
          sop_id: string;
          workspace_id: string;
          version_number: number;
          title: string;
          trigger: string | null;
          steps: SopStep[];
          roles: string[];
          notes: string | null;
          definitions: SopDefinition[];
          unattached_media: string[];
          created_at: string;
          created_by: string | null;
        };
        Insert: {
          id?: string;
          sop_id: string;
          workspace_id: string;
          version_number: number;
          title: string;
          trigger?: string | null;
          steps?: SopStep[];
          roles?: string[];
          notes?: string | null;
          definitions?: SopDefinition[];
          unattached_media?: string[];
          created_at?: string;
          created_by?: string | null;
        };
        Update: {
          id?: string;
          sop_id?: string;
          workspace_id?: string;
          version_number?: number;
          title?: string;
          trigger?: string | null;
          steps?: SopStep[];
          roles?: string[];
          notes?: string | null;
          definitions?: SopDefinition[];
          unattached_media?: string[];
          created_at?: string;
          created_by?: string | null;
        };
        Relationships: [];
      };
      sop_views: {
        Row: {
          id: string;
          sop_id: string;
          workspace_id: string;
          viewer_id: string | null;
          viewed_at: string;
        };
        Insert: {
          id?: string;
          sop_id: string;
          workspace_id: string;
          viewer_id?: string | null;
          viewed_at?: string;
        };
        Update: {
          id?: string;
          sop_id?: string;
          workspace_id?: string;
          viewer_id?: string | null;
          viewed_at?: string;
        };
        Relationships: [];
      };
      sop_acknowledgements: {
        Row: {
          id: string;
          sop_id: string;
          workspace_id: string;
          user_id: string;
          acknowledged_at: string;
          content_version: number;
        };
        Insert: {
          id?: string;
          sop_id: string;
          workspace_id: string;
          user_id: string;
          acknowledged_at?: string;
          content_version: number;
        };
        Update: {
          id?: string;
          sop_id?: string;
          workspace_id?: string;
          user_id?: string;
          acknowledged_at?: string;
          content_version?: number;
        };
        Relationships: [];
      };
      api_keys: {
        Row: {
          id: string;
          workspace_id: string;
          name: string;
          key_hash: string;
          key_prefix: string;
          created_at: string;
          last_used_at: string | null;
          revoked_at: string | null;
        };
        Insert: {
          id?: string;
          workspace_id: string;
          name: string;
          key_hash: string;
          key_prefix: string;
          created_at?: string;
          last_used_at?: string | null;
          revoked_at?: string | null;
        };
        Update: {
          id?: string;
          workspace_id?: string;
          name?: string;
          key_hash?: string;
          key_prefix?: string;
          created_at?: string;
          last_used_at?: string | null;
          revoked_at?: string | null;
        };
        Relationships: [];
      };
      client_access_tokens: {
        Row: {
          id: string;
          workspace_id: string;
          label: string;
          token: string;
          created_at: string;
          revoked_at: string | null;
        };
        Insert: {
          id?: string;
          workspace_id: string;
          label?: string;
          token?: string;
          created_at?: string;
          revoked_at?: string | null;
        };
        Update: {
          id?: string;
          workspace_id?: string;
          label?: string;
          token?: string;
          created_at?: string;
          revoked_at?: string | null;
        };
        Relationships: [];
      };
      client_access_token_sops: {
        Row: {
          id: string;
          client_access_token_id: string;
          sop_id: string;
          added_at: string;
        };
        Insert: {
          id?: string;
          client_access_token_id: string;
          sop_id: string;
          added_at?: string;
        };
        Update: {
          id?: string;
          client_access_token_id?: string;
          sop_id?: string;
          added_at?: string;
        };
        Relationships: [];
      };
      extension_tokens: {
        Row: {
          id: string;
          user_id: string | null;
          workspace_id: string | null;
          token_hash: string;
          name: string;
          created_at: string;
          last_used_at: string | null;
          revoked_at: string | null;
          anon_ip_hash: string | null;
          expires_at: string | null;
        };
        Insert: {
          id?: string;
          user_id: string | null;
          workspace_id: string | null;
          token_hash: string;
          name?: string;
          created_at?: string;
          last_used_at?: string | null;
          revoked_at?: string | null;
          anon_ip_hash?: string | null;
          expires_at?: string | null;
        };
        Update: {
          id?: string;
          user_id?: string | null;
          workspace_id?: string | null;
          token_hash?: string;
          name?: string;
          created_at?: string;
          last_used_at?: string | null;
          revoked_at?: string | null;
          anon_ip_hash?: string | null;
          expires_at?: string | null;
        };
        Relationships: [];
      };
      recording_sessions: {
        Row: {
          id: string;
          user_id: string | null;
          workspace_id: string | null;
          title: string;
          status: string;
          steps: SopStep[];
          source_url: string | null;
          created_at: string;
          imported_at: string | null;
          anon_token_id: string | null;
          expires_at: string | null;
        };
        Insert: {
          id?: string;
          user_id: string | null;
          workspace_id: string | null;
          title?: string;
          status?: string;
          steps?: SopStep[];
          source_url?: string | null;
          created_at?: string;
          imported_at?: string | null;
          anon_token_id?: string | null;
          expires_at?: string | null;
        };
        Update: {
          id?: string;
          user_id?: string | null;
          workspace_id?: string | null;
          title?: string;
          status?: string;
          steps?: SopStep[];
          source_url?: string | null;
          created_at?: string;
          imported_at?: string | null;
          anon_token_id?: string | null;
          expires_at?: string | null;
        };
        Relationships: [];
      };
      teams: {
        Row: {
          id: string;
          workspace_id: string;
          name: string;
          description: string | null;
          created_at: string;
          updated_at: string;
          created_by: string | null;
        };
        Insert: {
          id?: string;
          workspace_id: string;
          name: string;
          description?: string | null;
          created_at?: string;
          updated_at?: string;
          created_by?: string | null;
        };
        Update: {
          id?: string;
          workspace_id?: string;
          name?: string;
          description?: string | null;
          created_at?: string;
          updated_at?: string;
          created_by?: string | null;
        };
        Relationships: [];
      };
      team_members: {
        Row: {
          id: string;
          team_id: string;
          user_id: string;
          added_at: string;
          role: TeamMemberRole;
        };
        Insert: {
          id?: string;
          team_id: string;
          user_id: string;
          added_at?: string;
          role?: TeamMemberRole;
        };
        Update: {
          id?: string;
          team_id?: string;
          user_id?: string;
          added_at?: string;
          role?: TeamMemberRole;
        };
        Relationships: [];
      };
      team_sops: {
        Row: {
          id: string;
          team_id: string;
          sop_id: string;
          added_at: string;
        };
        Insert: {
          id?: string;
          team_id: string;
          sop_id: string;
          added_at?: string;
        };
        Update: {
          id?: string;
          team_id?: string;
          sop_id?: string;
          added_at?: string;
        };
        Relationships: [];
      };
      sop_grants: {
        Row: {
          id: string;
          sop_id: string;
          user_id: string;
          role: SopGrantRole;
          granted_by: string | null;
          added_at: string;
        };
        Insert: {
          id?: string;
          sop_id: string;
          user_id: string;
          role?: SopGrantRole;
          granted_by?: string | null;
          added_at?: string;
        };
        Update: {
          id?: string;
          sop_id?: string;
          user_id?: string;
          role?: SopGrantRole;
          granted_by?: string | null;
          added_at?: string;
        };
        Relationships: [];
      };
      sop_access_requests: {
        Row: {
          id: string;
          workspace_id: string;
          sop_id: string;
          user_id: string;
          status: "pending" | "approved" | "denied";
          created_at: string;
          resolved_at: string | null;
          resolved_by: string | null;
        };
        Insert: {
          id?: string;
          workspace_id: string;
          sop_id: string;
          user_id: string;
          status?: "pending" | "approved" | "denied";
          created_at?: string;
          resolved_at?: string | null;
          resolved_by?: string | null;
        };
        Update: {
          id?: string;
          workspace_id?: string;
          sop_id?: string;
          user_id?: string;
          status?: "pending" | "approved" | "denied";
          created_at?: string;
          resolved_at?: string | null;
          resolved_by?: string | null;
        };
        Relationships: [];
      };
      sop_links: {
        Row: {
          id: string;
          workspace_id: string;
          source_sop_id: string;
          target_sop_id: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          workspace_id: string;
          source_sop_id: string;
          target_sop_id: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          workspace_id?: string;
          source_sop_id?: string;
          target_sop_id?: string;
          created_at?: string;
        };
        Relationships: [];
      };
      tags: {
        Row: {
          id: string;
          workspace_id: string;
          name: string;
          created_at: string;
          created_by: string | null;
        };
        Insert: {
          id?: string;
          workspace_id: string;
          name: string;
          created_at?: string;
          created_by?: string | null;
        };
        Update: {
          id?: string;
          workspace_id?: string;
          name?: string;
          created_at?: string;
          created_by?: string | null;
        };
        Relationships: [];
      };
      sop_tags: {
        Row: {
          id: string;
          sop_id: string;
          tag_id: string;
          added_at: string;
        };
        Insert: {
          id?: string;
          sop_id: string;
          tag_id: string;
          added_at?: string;
        };
        Update: {
          id?: string;
          sop_id?: string;
          tag_id?: string;
          added_at?: string;
        };
        Relationships: [];
      };
      folders: {
        Row: {
          id: string;
          workspace_id: string;
          name: string;
          parent_folder_id: string | null;
          created_at: string;
          created_by: string | null;
        };
        Insert: {
          id?: string;
          workspace_id: string;
          name: string;
          parent_folder_id?: string | null;
          created_at?: string;
          created_by?: string | null;
        };
        Update: {
          id?: string;
          workspace_id?: string;
          name?: string;
          parent_folder_id?: string | null;
          created_at?: string;
          created_by?: string | null;
        };
        Relationships: [];
      };
      sop_search_events: {
        Row: {
          id: string;
          workspace_id: string;
          member_id: string | null;
          query: string;
          result_count: number;
          clicked_sop_id: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          workspace_id: string;
          member_id?: string | null;
          query: string;
          result_count?: number;
          clicked_sop_id?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          workspace_id?: string;
          member_id?: string | null;
          query?: string;
          result_count?: number;
          clicked_sop_id?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      sop_run_events: {
        Row: {
          id: string;
          sop_id: string;
          workspace_id: string;
          member_id: string | null;
          total_steps: number;
          steps_completed: number;
          completed: boolean;
          created_at: string;
        };
        Insert: {
          id?: string;
          sop_id: string;
          workspace_id: string;
          member_id?: string | null;
          total_steps: number;
          steps_completed: number;
          completed?: boolean;
          created_at?: string;
        };
        Update: {
          id?: string;
          sop_id?: string;
          workspace_id?: string;
          member_id?: string | null;
          total_steps?: number;
          steps_completed?: number;
          completed?: boolean;
          created_at?: string;
        };
        Relationships: [];
      };
      sop_drafts: {
        Row: {
          id: string;
          /** Null means this draft, once approved, creates a brand-new SOP
           *  instead of updating an existing one. */
          sop_id: string | null;
          workspace_id: string;
          title: string;
          trigger: string | null;
          steps: SopStep[];
          roles: string[];
          notes: string | null;
          definitions: SopDefinition[];
          input_type: InputType;
          unattached_media: string[];
          status: SopDraftStatus;
          submitted_by: string | null;
          submitted_at: string;
          reviewed_by: string | null;
          reviewed_at: string | null;
          review_note: string | null;
        };
        Insert: {
          id?: string;
          sop_id?: string | null;
          workspace_id: string;
          title: string;
          trigger?: string | null;
          steps?: SopStep[];
          roles?: string[];
          notes?: string | null;
          definitions?: SopDefinition[];
          input_type: InputType;
          unattached_media?: string[];
          status?: SopDraftStatus;
          submitted_by?: string | null;
          submitted_at?: string;
          reviewed_by?: string | null;
          reviewed_at?: string | null;
          review_note?: string | null;
        };
        Update: {
          id?: string;
          sop_id?: string | null;
          workspace_id?: string;
          title?: string;
          trigger?: string | null;
          steps?: SopStep[];
          roles?: string[];
          notes?: string | null;
          definitions?: SopDefinition[];
          input_type?: InputType;
          unattached_media?: string[];
          status?: SopDraftStatus;
          submitted_by?: string | null;
          submitted_at?: string;
          reviewed_by?: string | null;
          reviewed_at?: string | null;
          review_note?: string | null;
        };
        Relationships: [];
      };
      sop_translations: {
        Row: {
          id: string;
          sop_id: string;
          workspace_id: string;
          locale: string;
          title: string;
          trigger: string | null;
          steps: SopStep[];
          roles: string[];
          notes: string | null;
          definitions: SopDefinition[];
          status: SopTranslationStatus;
          source_content_version: number;
          translated_by: string | null;
          reviewed_by: string | null;
          reviewed_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          sop_id: string;
          workspace_id: string;
          locale: string;
          title: string;
          trigger?: string | null;
          steps?: SopStep[];
          roles?: string[];
          notes?: string | null;
          definitions?: SopDefinition[];
          status?: SopTranslationStatus;
          source_content_version: number;
          translated_by?: string | null;
          reviewed_by?: string | null;
          reviewed_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          sop_id?: string;
          workspace_id?: string;
          locale?: string;
          title?: string;
          trigger?: string | null;
          steps?: SopStep[];
          roles?: string[];
          notes?: string | null;
          definitions?: SopDefinition[];
          status?: SopTranslationStatus;
          source_content_version?: number;
          translated_by?: string | null;
          reviewed_by?: string | null;
          reviewed_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      guest_members: {
        Row: {
          id: string;
          workspace_id: string;
          name: string | null;
          email: string;
          access_expires_at: string;
          created_by: string | null;
          created_at: string;
          removed_at: string | null;
        };
        Insert: {
          id?: string;
          workspace_id: string;
          name?: string | null;
          email: string;
          access_expires_at?: string;
          created_by?: string | null;
          created_at?: string;
          removed_at?: string | null;
        };
        Update: {
          id?: string;
          workspace_id?: string;
          name?: string | null;
          email?: string;
          access_expires_at?: string;
          created_by?: string | null;
          created_at?: string;
          removed_at?: string | null;
        };
        Relationships: [];
      };
      guest_task_assignments: {
        Row: {
          id: string;
          guest_member_id: string;
          sop_id: string;
          workspace_id: string;
          token: string;
          created_by: string | null;
          created_at: string;
          completed_at: string | null;
          revoked_at: string | null;
        };
        Insert: {
          id?: string;
          guest_member_id: string;
          sop_id: string;
          workspace_id: string;
          token?: string;
          created_by?: string | null;
          created_at?: string;
          completed_at?: string | null;
          revoked_at?: string | null;
        };
        Update: {
          id?: string;
          guest_member_id?: string;
          sop_id?: string;
          workspace_id?: string;
          token?: string;
          created_by?: string | null;
          created_at?: string;
          completed_at?: string | null;
          revoked_at?: string | null;
        };
        Relationships: [];
      };
      invitations: {
        Row: {
          id: string;
          workspace_id: string;
          email: string;
          token: string;
          expires_at: string;
          accepted_at: string | null;
          team_id: string | null;
          invitee_name: string | null;
          role: MemberRole;
        };
        Insert: {
          id?: string;
          workspace_id: string;
          email: string;
          token?: string;
          expires_at?: string;
          accepted_at?: string | null;
          team_id?: string | null;
          invitee_name?: string | null;
          role?: MemberRole;
        };
        Update: {
          id?: string;
          workspace_id?: string;
          email?: string;
          token?: string;
          expires_at?: string;
          accepted_at?: string | null;
          team_id?: string | null;
          invitee_name?: string | null;
          role?: MemberRole;
        };
        Relationships: [];
      };
      webhooks: {
        Row: {
          id: string;
          workspace_id: string;
          name: string;
          url: string;
          secret: string;
          events: string[];
          enabled: boolean;
          created_at: string;
          last_triggered_at: string | null;
        };
        Insert: {
          id?: string;
          workspace_id: string;
          name: string;
          url: string;
          secret: string;
          events?: string[];
          enabled?: boolean;
          created_at?: string;
          last_triggered_at?: string | null;
        };
        Update: {
          id?: string;
          workspace_id?: string;
          name?: string;
          url?: string;
          secret?: string;
          events?: string[];
          enabled?: boolean;
          created_at?: string;
          last_triggered_at?: string | null;
        };
        Relationships: [];
      };
      webhook_deliveries: {
        Row: {
          id: string;
          webhook_id: string;
          event: string;
          success: boolean;
          status_code: number | null;
          error: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          webhook_id: string;
          event: string;
          success: boolean;
          status_code?: number | null;
          error?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          webhook_id?: string;
          event?: string;
          success?: boolean;
          status_code?: number | null;
          error?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      anonymous_sops: {
        Row: {
          id: string;
          draft: Record<string, unknown>;
          input_type: string;
          created_at: string;
          expires_at: string;
          claimed_at: string | null;
          claimed_by: string | null;
          claimed_sop_id: string | null;
          ip_hash: string | null;
        };
        Insert: {
          id?: string;
          draft: Record<string, unknown>;
          input_type: string;
          created_at?: string;
          expires_at?: string;
          claimed_at?: string | null;
          claimed_by?: string | null;
          claimed_sop_id?: string | null;
          ip_hash?: string | null;
        };
        Update: {
          id?: string;
          draft?: Record<string, unknown>;
          input_type?: string;
          created_at?: string;
          expires_at?: string;
          claimed_at?: string | null;
          claimed_by?: string | null;
          claimed_sop_id?: string | null;
          ip_hash?: string | null;
        };
        Relationships: [];
      };
      anonymous_usage: {
        Row: {
          ip_hash: string;
          day: string;
          generations: number;
          updated_at: string;
        };
        Insert: {
          ip_hash: string;
          day?: string;
          generations?: number;
          updated_at?: string;
        };
        Update: {
          ip_hash?: string;
          day?: string;
          generations?: number;
          updated_at?: string;
        };
        Relationships: [];
      };
      popup_leads: {
        Row: {
          id: string;
          email: string;
          variant: string;
          trigger: string;
          created_at: string;
          ip_hash: string | null;
          draft: Record<string, unknown> | null;
        };
        Insert: {
          id?: string;
          email: string;
          variant: string;
          trigger: string;
          created_at?: string;
          ip_hash?: string | null;
          draft?: Record<string, unknown> | null;
        };
        Update: {
          id?: string;
          email?: string;
          variant?: string;
          trigger?: string;
          created_at?: string;
          ip_hash?: string | null;
          draft?: Record<string, unknown> | null;
        };
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: {
      my_workspace_id: {
        Args: Record<string, never>;
        Returns: string;
      };
      claim_anonymous_generation: {
        Args: { p_ip_hash: string };
        Returns: number;
      };
      purge_expired_anonymous_recordings: {
        Args: Record<string, never>;
        Returns: void;
      };
      purge_abandoned_anon_uploads: {
        Args: Record<string, never>;
        Returns: void;
      };
      increment_workspace_sop_count: {
        Args: { p_workspace_id: string };
        Returns: void;
      };
      transfer_workspace_ownership: {
        Args: { p_workspace_id: string; p_new_owner_user_id: string };
        Returns: void;
      };
    };
    Enums: {
      plan_tier: PlanTier;
      member_role: MemberRole;
      input_type: InputType;
      team_member_role: TeamMemberRole;
      sop_draft_status: SopDraftStatus;
      sop_translation_status: SopTranslationStatus;
    };
  };
};
