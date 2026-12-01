"use server";

import { createClient as createAdminClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";

export interface DeleteAccountResult {
  error?: string;
}

/**
 * Buckets whose object paths are prefixed with the uploading user's id
 * (`${user.id}/...`) - see MeetingSopForm, DocumentUploadForm, RichTextEditor,
 * upload-media.ts, and the extension sessions route.
 */
const USER_SCOPED_BUCKETS = [
  "sop-audio-uploads",
  "sop-document-uploads",
  "sop-document-media",
  "sop-recording-screenshots",
  "sop-step-images",
] as const;

/** Bucket keyed by workspace id instead (`${workspaceId}/logo.ext`). */
const WORKSPACE_SCOPED_BUCKET = "workspace-logos";

const LIST_PAGE_SIZE = 1000;

function adminClient(serviceUrl: string, serviceKey: string) {
  return createAdminClient(serviceUrl, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

type AdminClient = ReturnType<typeof adminClient>;

/**
 * Deletes every object under `prefix/` in one bucket, paging through the
 * listing because Storage caps `list()` at 1000 entries per call.
 *
 * Best-effort by design: a storage failure must not surface as a failed
 * account deletion, since the auth user (and everything cascading off it) is
 * already gone by the time this runs. Failures are logged for follow-up.
 */
async function purgePrefix(
  admin: AdminClient,
  bucket: string,
  prefix: string
): Promise<void> {
  // Removed entries leave the listing, so each successful pass can re-list
  // from the start; a short page proves the prefix is drained.
  for (;;) {
    const { data: entries, error } = await admin.storage
      .from(bucket)
      .list(prefix, { limit: LIST_PAGE_SIZE });

    if (error) {
      console.error(`[delete-account] list failed bucket=${bucket} prefix=${prefix}:`, error.message);
      return;
    }
    if (!entries || entries.length === 0) return;

    const paths = entries.map((entry) => `${prefix}/${entry.name}`);
    const { error: removeError } = await admin.storage.from(bucket).remove(paths);

    if (removeError) {
      console.error(`[delete-account] remove failed bucket=${bucket} prefix=${prefix}:`, removeError.message);
      return;
    }

    if (entries.length < LIST_PAGE_SIZE) return;
  }
}

/**
 * Permanently deletes the caller's account.
 *
 * Deleting the auth user cascades through the whole data model
 * (`workspaces.owner_id -> auth.users on delete cascade`, and every
 * workspace-scoped table cascading off `workspaces`), but Supabase Storage
 * has no such cascade - uploaded documents, recordings, extension
 * screenshots, step images, and brand logos would otherwise survive
 * indefinitely, and their long-lived signed URLs would keep resolving. This
 * action purges them explicitly so the deletion promise in /privacy holds.
 *
 * Owned workspace ids are read *before* the user is deleted, because the
 * cascade removes the rows we'd need to locate their logos.
 */
export async function deleteAccount(): Promise<DeleteAccountResult> {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return { error: "Not authenticated." };

  const serviceUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!serviceUrl || !serviceKey) return { error: "Server configuration error." };

  const admin = adminClient(serviceUrl, serviceKey);

  const { data: ownedWorkspaces } = await admin
    .from("workspaces")
    .select("id")
    .eq("owner_id", user.id);

  const { error } = await admin.auth.admin.deleteUser(user.id);
  if (error) return { error: error.message };

  // Storage cleanup runs after the account is irreversibly gone, so nothing
  // here can fail the deletion itself.
  for (const bucket of USER_SCOPED_BUCKETS) {
    await purgePrefix(admin, bucket, user.id);
  }
  for (const workspace of ownedWorkspaces ?? []) {
    await purgePrefix(admin, WORKSPACE_SCOPED_BUCKET, workspace.id);
  }

  return {};
}
