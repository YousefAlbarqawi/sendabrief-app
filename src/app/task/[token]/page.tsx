import type { Metadata } from "next";
import { getTaskByToken } from "@/app/actions/get-task-by-token";
import { TaskCompletionClient } from "./TaskCompletionClient";
import styles from "./task.module.css";

interface TaskPageProps {
  params: Promise<{ token: string }>;
}

export async function generateMetadata({ params }: TaskPageProps): Promise<Metadata> {
  const { token } = await params;
  const result = await getTaskByToken(token);
  return {
    title: result.data ? `${result.data.sop.title} - Task | Sendabrief` : "Task | Sendabrief",
    robots: { index: false, follow: false },
  };
}

export default async function TaskPage({ params }: TaskPageProps): Promise<JSX.Element> {
  const { token } = await params;
  const result = await getTaskByToken(token);

  if (result.error || !result.data) {
    return (
      <div className={styles.page} style={{ alignItems: "center", justifyContent: "center" }}>
        <div className={styles.notFoundCard}>
          <svg width="40" height="40" viewBox="0 0 40 40" fill="none" aria-hidden="true">
            <circle cx="20" cy="20" r="19" stroke="var(--border)" strokeWidth="2" />
            <path d="M20 12v10M20 26v2" stroke="var(--muted-foreground)" strokeWidth="2" strokeLinecap="round" />
          </svg>
          <h1 className={styles.notFoundTitle}>Task not found</h1>
          <p className={styles.notFoundBody}>
            {result.error ?? "This task link is invalid or has been revoked. Please ask whoever assigned it for a new link."}
          </p>
        </div>
      </div>
    );
  }

  return <TaskCompletionClient data={result.data} token={token} />;
}
