"use server";

import { createClient } from "@/lib/supabase/server";
import { getActiveWorkspaceId } from "@/lib/get-active-workspace-id";
import { getAdminClient } from "@/lib/supabase/admin";
import { getMemberContext } from "@/lib/get-member-context";
import { getPlanLimits } from "@/lib/plan-gates";

export interface UpdateMemberPermissionsInput {
  memberId: string; // workspace_members.id
  role?: "member" | "editor" | "manager";
  canUseApi?: boolean;
  canShareWithClients?: boolean;
}

export interface UpdateMemberPermissionsResult {
  success?: boolean;
  error?: string;
}

const VALID_ROLES = ["member", "editor", "manager"] as const;

export async function updateMemberPermissions(
  input: UpdateMemberPermissionsInput
): Promise<UpdateMemberPermissionsResult> {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return { error: "Not authenticated." };

  const workspaceId = await getActiveWorkspaceId(supabase, user.id);
  if (!workspaceId) return { error: "Could not determine workspace." };

  const callerCtx = await getMemberContext(workspaceId, user.id);
  if (!callerCtx?.isOwnerOrAdmin) {
    return { error: "Only the workspace owner or a Manager can manage member permissions." };
  }

  const admin = getAdminClient();

  const { data: workspaceRow } = await admin
    .from("workspaces")
    .select("plan")
    .eq("id", workspaceId)
    .single();
  if (!getPlanLimits(workspaceRow?.plan ?? "free").teams) {
    return { error: "Team member management is available on the Sendabrief Pro plan." };
  }

  const { data: target, error: targetError } = await admin
    .from("workspace_members")
    .select("id, user_id, role, workspace_id")
    .eq("id", input.memberId)
    .eq("workspace_id", workspaceId)
    .maybeSingle();

  if (targetError || !target) return { error: "Member not found." };
  if (target.role === "owner") return { error: "The workspace owner's access can't be changed." };

  if (input.role !== undefined) {
    if (!VALID_ROLES.includes(input.role)) {
      return { error: "Invalid role." };
    }
    if (input.role !== target.role && callerCtx.role !== "owner") {
      return { error: "Only the workspace owner can change a member's role." };
    }
  }

  const update: {
    role?: "member" | "editor" | "manager";
    can_use_api?: boolean;
    can_share_with_clients?: boolean;
  } = {};
  if (input.role !== undefined) update.role = input.role;
  if (input.canUseApi !== undefined) update.can_use_api = input.canUseApi;
  if (input.canShareWithClients !== undefined) update.can_share_with_clients = input.canShareWithClients;

  if (Object.keys(update).length === 0) return { success: true };

  const { error: updateError } = await admin
    .from("workspace_members")
    .update(update)
    .eq("id", input.memberId);

  if (updateError) return { error: "Failed to update member." };

  return { success: true };
}
