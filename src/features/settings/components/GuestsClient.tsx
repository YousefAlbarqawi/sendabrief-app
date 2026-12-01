"use client";

import { useState, useCallback } from "react";
import { inviteGuestMember } from "@/app/actions/invite-guest-member";
import { removeGuestMember } from "@/app/actions/remove-guest-member";
import type { GuestMemberRow } from "@/app/actions/get-guest-members";
import styles from "./Team.module.css";

interface GuestsClientProps {
  guests: GuestMemberRow[];
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

function initials(label: string): string {
  return label.slice(0, 2).toUpperCase();
}

export function GuestsClient({ guests: initialGuests }: GuestsClientProps): JSX.Element {
  const [guests, setGuests] = useState(initialGuests);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState("");
  const [removingId, setRemovingId] = useState<string | null>(null);

  const handleAdd = useCallback(async () => {
    if (!email.trim() || adding) return;
    setAdding(true);
    setError("");
    const result = await inviteGuestMember(email.trim(), name.trim() || undefined);
    setAdding(false);
    if (result.error || !result.guestId) {
      setError(result.error ?? "Failed to add guest.");
      return;
    }
    setGuests((prev) => [
      {
        id: result.guestId!,
        name: name.trim() || null,
        email: email.trim(),
        accessExpiresAt: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString(),
        createdAt: new Date().toISOString(),
        taskCount: 0,
      },
      ...prev,
    ]);
    setName("");
    setEmail("");
  }, [email, name, adding]);

  const handleRemove = useCallback(async (guestId: string) => {
    setRemovingId(guestId);
    const result = await removeGuestMember(guestId);
    setRemovingId(null);
    if (result.error) {
      setError(result.error);
      return;
    }
    setGuests((prev) => prev.filter((g) => g.id !== guestId));
  }, []);

  return (
    <div className={styles.page}>
      <section className={styles.section}>
        <div className={styles.sectionHeader}>
          <h2 className={styles.sectionTitle}>Guests</h2>
          <p className={styles.sectionDesc}>
            Guests don&apos;t have a login. Add them here, then use &quot;Assign as Task&quot; on a procedure
            to send them a one-off link. No invitation email is sent until then. Access expires 14 days
            after being added by default.
          </p>
        </div>

        <div className={styles.card}>
          <div className={styles.inviteRow}>
            <input
              type="text"
              className={styles.input}
              placeholder="Name (optional)"
              value={name}
              onChange={(e) => setName(e.target.value)}
              disabled={adding}
            />
            <input
              type="email"
              className={styles.input}
              placeholder="guest@company.com"
              value={email}
              onChange={(e) => { setEmail(e.target.value); setError(""); }}
              disabled={adding}
              autoComplete="email"
            />
            <button className={styles.btnPrimary} onClick={handleAdd} disabled={adding || !email.trim()}>
              {adding ? "Adding…" : "Add guest"}
            </button>
          </div>
          {error && <p className={styles.fieldError}>{error}</p>}
        </div>
      </section>

      <section className={styles.section}>
        <div className={styles.card}>
          <ul className={styles.memberList}>
            {guests.map((guest) => (
              <li key={guest.id} className={styles.memberRow}>
                <div className={styles.avatar} style={{ background: "#94a3b8" }} aria-hidden>
                  {initials(guest.name || guest.email)}
                </div>
                <div className={styles.memberInfo}>
                  <span className={styles.memberEmail}>{guest.name ? `${guest.name} · ${guest.email}` : guest.email}</span>
                  <span className={styles.joinedDate}>
                    Access until {formatDate(guest.accessExpiresAt)} · {guest.taskCount} active task{guest.taskCount !== 1 ? "s" : ""}
                  </span>
                </div>
                <button
                  className={styles.removeBtn}
                  onClick={() => handleRemove(guest.id)}
                  disabled={removingId === guest.id}
                  aria-label={`Remove ${guest.email}`}
                  title="Remove guest"
                >
                  ×
                </button>
              </li>
            ))}
          </ul>
          {guests.length === 0 && <p className={styles.emptyState}>No guests yet.</p>}
        </div>
      </section>
    </div>
  );
}
