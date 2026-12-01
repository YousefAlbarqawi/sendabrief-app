import type { Metadata } from "next";
import { getWorkspace } from "@/app/actions/get-workspace";
import { getPlanLimits } from "@/lib/plan-gates";
import { UpgradePrompt } from "@/components/UpgradePrompt";
import CreateTeamClient from "./CreateTeamClient";

export const metadata: Metadata = { title: "Create team" };

export default async function CreateTeamPage(): Promise<JSX.Element> {
  const { workspace } = await getWorkspace();
  if (!getPlanLimits(workspace?.plan ?? "free").teams) {
    return <UpgradePrompt feature="teams" requiredPlan="pro" />;
  }
  return <CreateTeamClient />;
}
