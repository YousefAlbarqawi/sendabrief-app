import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { getTeam } from "@/app/actions/get-team";
import { getMembers } from "@/app/actions/get-members";
import { getSops } from "@/app/actions/get-sops";
import TeamDetailClient from "./TeamDetailClient";

interface Props {
  params: { id: string };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { team } = await getTeam(params.id);
  return { title: team ? `${team.name}, Sendabrief` : "Team, Sendabrief" };
}

export default async function TeamDetailPage({ params }: Props): Promise<JSX.Element> {
  const [{ team, error }, membersResult, sopsResult] = await Promise.all([
    getTeam(params.id),
    getMembers(),
    getSops(),
  ]);

  if (error || !team) notFound();

  return (
    <TeamDetailClient
      team={team}
      workspaceMembers={membersResult.members ?? []}
      workspaceSops={sopsResult.sops ?? []}
    />
  );
}
