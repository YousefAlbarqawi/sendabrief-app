import styles from "./embed.module.css";

export default function EmbedNotFound(): JSX.Element {
  return (
    <div className={styles.root} style={{ display: "flex", alignItems: "center", justifyContent: "center", textAlign: "center" }}>
      <p style={{ fontSize: "0.8125rem", color: "var(--muted-foreground)" }}>
        This SOP is no longer available. The link may have been revoked.
      </p>
    </div>
  );
}
