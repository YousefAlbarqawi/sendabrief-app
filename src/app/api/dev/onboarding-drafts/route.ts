import { writeFile } from "fs/promises";
import path from "path";
import { ROLE_META, promptForSuggestion } from "@/features/onboarding/roles-meta";
import { suggestionsForRole } from "@/features/onboarding/roles";
import { runSopGeneration } from "@/lib/sop-generation";
import type { SopDraft } from "@/features/sop-generator/types";
import { PREBUILT_DRAFTS_PATH, prebuiltKey } from "@/lib/onboarding-drafts";

/**
 * Rebuilds the pre-generated onboarding drafts. Development only.
 *
 * Onboarding's suggested processes are answered from a file of finished SOPs
 * rather than by calling the model (see src/lib/onboarding-drafts.ts). Those
 * SOPs are not written by hand: they are real generations, produced by this
 * route from the exact prompt and context the live flow would have sent, so a
 * suggestion returns what the model would have returned for it.
 *
 * It runs here, as a route, rather than as a standalone script because the
 * generation pipeline is TypeScript with path aliases: inside Next it is the
 * same code the product runs, and a script would have to duplicate the prompt
 * or the build to reach it. Duplicating the prompt is the failure mode this
 * whole file exists to avoid.
 *
 * Re-run it whenever the generation prompt changes, or the suggestion lists
 * do:
 *
 *   curl -X POST http://localhost:3000/api/dev/onboarding-drafts
 *
 * It costs one model call per (process, department) pair and takes several
 * minutes. Progress is logged to the dev server's console, and the file is
 * written after every pair, so an interrupted run keeps what it finished.
 */
export const runtime = "nodejs";
/**
 * No `maxDuration`. The run takes an hour, but it only ever runs under
 * `next dev`, which does not enforce one. Declaring 3600 broke `vercel --prod`
 * outright: the platform validates the value at build time for every route it
 * finds, before any of this file's own production guard can matter, and the
 * hobby ceiling is 300 seconds.
 */
export const dynamic = "force-dynamic";

export async function POST(): Promise<Response> {
  // Not "hidden in production" - absent. This writes to the repository and
  // spends money in a loop; it must not exist on a deployed server.
  if (process.env.NODE_ENV === "production") {
    return new Response("Not found", { status: 404 });
  }

  const pairs: Array<{ key: string; slug: string; department?: string; prompt: string }> = [];
  const seen = new Set<string>();

  // Exactly what step 2 offers: every role's five suggestions, plus the
  // list someone who skipped the role question sees.
  for (const role of [...ROLE_META, null]) {
    const department = role?.department || undefined;
    for (const suggestion of suggestionsForRole(role?.id ?? null)) {
      const key = prebuiltKey(suggestion.id, department);
      if (seen.has(key)) continue;
      seen.add(key);
      pairs.push({
        key,
        slug: suggestion.id,
        department,
        prompt: promptForSuggestion(suggestion),
      });
    }
  }

  const built: Record<string, SopDraft> = {};
  const failures: string[] = [];
  const startedAt = Date.now();

  for (let i = 0; i < pairs.length; i++) {
    const pair = pairs[i];
    const label = `${i + 1}/${pairs.length} ${pair.key}`;
    console.log(`[onboarding-drafts] ${label} …`);

    const result = await runSopGeneration(
      pair.prompt,
      "text",
      pair.department ? { department: pair.department } : undefined
    );

    if (result.error || !result.draft) {
      console.error(`[onboarding-drafts] ${label} FAILED: ${result.error}`);
      failures.push(pair.key);
      continue;
    }

    built[pair.key] = result.draft;
    console.log(`[onboarding-drafts] ${label} ok (${result.draft.steps.length} steps)`);

    // Written every time, so a run that dies halfway is still worth what it
    // spent.
    await writeFile(
      path.join(process.cwd(), PREBUILT_DRAFTS_PATH),
      JSON.stringify(built, null, 2) + "\n",
      "utf8"
    );
  }

  const seconds = Math.round((Date.now() - startedAt) / 1000);
  return Response.json({
    built: Object.keys(built).length,
    failed: failures,
    seconds,
    path: PREBUILT_DRAFTS_PATH,
  });
}
