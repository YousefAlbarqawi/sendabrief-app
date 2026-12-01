import Image from "next/image";
import Link from "next/link";
import { AuthBackground } from "./AuthBackground";
import styles from "./AuthShell.module.css";

interface AuthShellProps {
  title: string;
  description: string;
  children: React.ReactNode;
}

export function AuthShell({ title, description, children }: AuthShellProps): JSX.Element {
  return (
    <main className={styles.shell}>
      <AuthBackground />

      <Link href="/" className={styles.brand}>
        <Image src="/logo.png" alt="Sendabrief logo" width={96} height={76} style={{ objectFit: "contain", flexShrink: 0 }} priority />
        <span className={styles.brandName}>Sendabrief</span>
      </Link>

      <div className={styles.card} style={{ border: "1px solid var(--border)", borderRadius: "var(--radius)", backgroundColor: "var(--card)" }}>
        <div className={styles.cardHeader}>
          <h2 className={styles.cardTitle}>{title}</h2>
          <p className={styles.cardDescription}>{description}</p>
        </div>
        <div className={styles.cardContent}>{children}</div>
      </div>
    </main>
  );
}
