import Link from "next/link";
import Image from "next/image";
import styles from "./share.module.css";

export default function ShareNotFound(): JSX.Element {
  return (
    <div className={styles.root}>
      <header className={styles.navbar}>
        <Link href="/" className={styles.brand}>
          <Image
            src="/logo.png"
            alt=""
            width={32}
            height={25}
            style={{ objectFit: "contain" }}
            aria-hidden="true"
          />
          <span className={styles.brandName}>Sendabrief</span>
        </Link>
      </header>
      <main className={styles.main} style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", textAlign: "center", paddingTop: "6rem" }}>
        <p style={{ fontSize: "0.875rem", color: "var(--muted-foreground)", marginBottom: "0.75rem" }}>This link is no longer active.</p>
        <h1 style={{ fontSize: "1.375rem", fontWeight: 700, letterSpacing: "-0.03em", marginBottom: "1.5rem" }}>SOP not found</h1>
        <p style={{ fontSize: "0.875rem", color: "var(--muted-foreground)", maxWidth: "26rem" }}>
          The share link may have been revoked by the owner, or the link is incorrect.
        </p>
        <Link href="/" style={{ marginTop: "2rem", fontSize: "0.875rem", color: "var(--foreground)", textDecoration: "underline", textUnderlineOffset: "2px" }}>
          Go to Sendabrief
        </Link>
      </main>
    </div>
  );
}
