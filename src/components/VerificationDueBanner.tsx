import Link from "next/link";
import { AlertTriangle } from "lucide-react";
import styles from "./VerificationDueBanner.module.css";

export interface VerificationDueSop {
  id: string;
  title: string;
}

interface VerificationDueBannerProps {
  sops: VerificationDueSop[];
}

/** Shown to a member who is the assigned verifier on one or more overdue SOPs -
 *  distinct from the owner/admin "Due for review" report, which covers the
 *  whole workspace. */
export function VerificationDueBanner({ sops }: VerificationDueBannerProps): JSX.Element | null {
  if (sops.length === 0) return null;

  return (
    <div className={styles.banner}>
      <AlertTriangle size={16} className={styles.icon} aria-hidden="true" />
      <div className={styles.body}>
        <p className={styles.text}>
          <strong>
            {sops.length === 1 ? "A SOP needs verification." : `${sops.length} SOPs need verification.`}
          </strong>{" "}
          {sops.length === 1
            ? "You're the assigned verifier and its scheduled review is due."
            : "You're the assigned verifier and their scheduled reviews are due."}
        </p>
        <div className={styles.links}>
          {sops.map((sop) => (
            <Link key={sop.id} href={`/dashboard/sops/${sop.id}`} className={styles.link}>
              {sop.title}
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}
