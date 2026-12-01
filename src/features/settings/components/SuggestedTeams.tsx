"use client";

import { useMemo, useState, useCallback } from "react";
import { Users, Plus, Loader2 } from "lucide-react";
import { createTeam } from "@/app/actions/create-team";
import type { TeamListRow } from "@/app/actions/get-teams";
import styles from "./TeamsList.module.css";

const PRESET_TEAMS = [
  "Management",
  "Marketing",
  "Sales",
  "Operations",
  "Accounting",
  "HR",
  "IT",
  "Customer Service",
];

interface SuggestedTeamsProps {
  existingNames: string[];
  onCreated: (team: TeamListRow) => void;
}

function toTeamRow(id: string, name: string): TeamListRow {
  return {
    id,
    name,
    description: null,
    created_at: new Date().toISOString(),
    memberCount: 0,
    procedureCount: 0,
  };
}

export function SuggestedTeams({ existingNames, onCreated }: SuggestedTeamsProps): JSX.Element | null {
  const [pending, setPending] = useState<string | null>(null);
  const [customName, setCustomName] = useState("");
  const [error, setError] = useState<string | null>(null);

  const existingLower = useMemo(() => new Set(existingNames.map((n) => n.toLowerCase())), [existingNames]);
  const suggestions = useMemo(
    () => PRESET_TEAMS.filter((name) => !existingLower.has(name.toLowerCase())),
    [existingLower]
  );

  const handleAdd = useCallback(
    async (name: string) => {
      setPending(name);
      setError(null);
      const result = await createTeam(name, null);
      setPending(null);
      if (result.error || !result.id) {
        setError(result.error ?? "Failed to create team.");
        return;
      }
      onCreated(toTeamRow(result.id, name));
    },
    [onCreated]
  );

  const handleAddCustom = useCallback(async () => {
    const trimmed = customName.trim();
    if (!trimmed) return;
    setPending(trimmed);
    setError(null);
    const result = await createTeam(trimmed, null);
    setPending(null);
    if (result.error || !result.id) {
      setError(result.error ?? "Failed to create team.");
      return;
    }
    onCreated(toTeamRow(result.id, trimmed));
    setCustomName("");
  }, [customName, onCreated]);

  return (
    <div className={styles.suggestedSection}>
      <p className={styles.suggestedLabel}>Quick add a team</p>
      {error && <p className={styles.errorText}>{error}</p>}

      {suggestions.length > 0 && (
        <div className={styles.suggestedGrid}>
          {suggestions.map((name) => (
            <button
              key={name}
              type="button"
              className={styles.suggestedChip}
              onClick={() => handleAdd(name)}
              disabled={pending !== null}
            >
              <span className={styles.suggestedChipLeft}>
                <Users size={14} strokeWidth={1.75} aria-hidden="true" />
                {name}
              </span>
              {pending === name ? (
                <Loader2 size={14} className="animate-spin" aria-hidden="true" />
              ) : (
                <span className={styles.suggestedChipAction}>
                  <Plus size={12} strokeWidth={2.5} aria-hidden="true" />
                  Add
                </span>
              )}
            </button>
          ))}
        </div>
      )}

      <div className={styles.customAddRow}>
        <input
          type="text"
          value={customName}
          onChange={(e) => setCustomName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              handleAddCustom();
            }
          }}
          placeholder="Or type your own team name…"
          className={styles.customAddInput}
          disabled={pending !== null}
        />
        <button
          type="button"
          className={styles.customAddBtn}
          onClick={handleAddCustom}
          disabled={pending !== null || !customName.trim()}
        >
          {pending === customName.trim() ? (
            <Loader2 size={14} className="animate-spin" aria-hidden="true" />
          ) : (
            <>
              <Plus size={13} strokeWidth={2.5} aria-hidden="true" />
              Add
            </>
          )}
        </button>
      </div>
    </div>
  );
}
