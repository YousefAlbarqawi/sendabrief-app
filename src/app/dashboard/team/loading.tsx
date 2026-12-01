import { TeamsListSkeleton } from "@/features/settings/components/TeamsListSkeleton";
import shimmer from "@/components/shimmer.module.css";
import styles from "./team.module.css";

export default function TeamLoading(): JSX.Element {
  return (
    <div className={`${styles.container} ${shimmer.root}`} aria-busy="true" aria-label="Loading team">
      <div className={styles.heading}>
        <div className={shimmer.block} style={{ height: "1.375rem", width: "5rem", marginBottom: "0.5rem" }} />
        <div className={shimmer.block} style={{ height: "0.875rem", width: "20rem" }} />
      </div>
      <TeamsListSkeleton />
    </div>
  );
}
