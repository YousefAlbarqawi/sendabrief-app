"use server";

import { getAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import type { SopStep, SopDefinition, InputType } from "@/types/supabase";
import { resolveStepsWithLinks } from "@/lib/resolve-sop-content-links";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export interface GuestTaskData {
  guestName: string | null;
  sop: {
    id: string;
    title: string;
    trigger: string | null;
    steps: SopStep[];
    roles: string[];
    notes: string | null;
    definitions: SopDefinition[];
    input_type: InputType;
    unattached_media: string[];
    updated_at: string;
  };
  completedAt: string | null;
}

export interface GetTaskByTokenResult {
  data?: GuestTaskData;
  error?: string;
}

export async function getTaskByToken(token: string): Promise<GetTaskByTokenResult> {
  if (!UUID_RE.test(token)) {
    return { error: "This task link is invalid or has been revoked." };
  }

  // Step 1: validate the token with the anon client (public RLS policy allows this)
  const anonClient = await createClient();
  const { data: tokenRow, error: tokenError } = await anonClient
    .from("guest_task_assignments")
    .select("guest_member_id, sop_id, completed_at")
    .eq("token", token)
    .is("revoked_at", null)
    .single();

  if (tokenError || !tokenRow) {
    return { error: "This task link is invalid or has been revoked." };
  }

  // Step 2: admin client for the actual data - safe, token already validated above.
  const admin = getAdminClient();

  const [{ data: guest }, { data: sop }] = await Promise.all([
    admin.from("guest_members").select("name, access_expires_at, removed_at").eq("id", tokenRow.guest_member_id).single(),
    admin
      .from("sops")
      .select(
        "id, workspace_id, title, trigger, steps, roles, notes, definitions, input_type, unattached_media, updated_at"
      )
      .eq("id", tokenRow.sop_id)
      .single(),
  ]);

  if (!guest || guest.removed_at) {
    return { error: "This task link is invalid or has been revoked." };
  }
  if (new Date(guest.access_expires_at) < new Date()) {
    return { error: "This task link has expired." };
  }
  if (!sop) {
    return { error: "This procedure is no longer available." };
  }

  // A SOP link resolves for a guest only if the same guest has a live task
  // for the target, and then to their own task link for it. They have no
  // account and no library, so anything else is unreachable and renders as
  // plain text.
  const { data: theirTasks } = await admin
    .from("guest_task_assignments")
    .select("sop_id, token")
    .eq("guest_member_id", tokenRow.guest_member_id)
    .is("revoked_at", null);

  const taskTokenBySopId: Record<string, string> = {};
  for (const row of theirTasks ?? []) taskTokenBySopId[row.sop_id] = row.token;

  const steps = await resolveStepsWithLinks(sop.steps as SopStep[], {
    kind: "task",
    workspaceId: sop.workspace_id,
    taskTokenBySopId,
  });

  // workspace_id is read for link resolution but never returned: this payload
  // is rendered for someone with no account.
  const sopRow: Record<string, unknown> = { ...sop, steps };
  delete sopRow.workspace_id;

  return {
    data: {
      guestName: guest.name,
      sop: sopRow as unknown as GuestTaskData["sop"],
      completedAt: tokenRow.completed_at,
    },
  };
}
