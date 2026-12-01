import { FadeUp, StaggerContainer, StaggerItem } from "@/components/animations";
import { CtaRow } from "./CtaRow";
import styles from "@/app/home.module.css";

/**
 * Three steps, to collapse the two Value Equation denominators: how long this
 * takes (Time Delay) and how much work it is (Effort). Named after what the
 * user does, not what the system does.
 */

const STEPS = [
  {
    title: "Hand it over, however it exists",
    text: "Record, upload, paste, or talk. Two minutes of explaining beats an afternoon of writing, and you can start from a file you already have.",
  },
  {
    title: "The AI writes the draft",
    text: "Steps get numbered, roles get assigned, if/then decisions become real branches, and screenshots land next to the step they belong to. Nothing gets invented that wasn't in your source.",
  },
  {
    title: "You approve it, then it's live",
    text: "Read the draft, fix what's off, approve. It lands in a searchable library your team can filter by folder, tag, or team, and every later edit runs through the same gate.",
  },
] as const;

export function HomeHowItWorks(): JSX.Element {
  return (
    <section id="how-it-works" className={styles.section}>
      <div className={styles.inner}>
        <FadeUp>
          <div className={styles.sectionHead}>
            <span className={styles.eyebrow}>How it works</span>
            <h2 className={styles.sectionTitle}>
              You spend the two minutes. Sendabrief spends the afternoon.
            </h2>
          </div>
        </FadeUp>

        <StaggerContainer className={styles.steps}>
          {STEPS.map(({ title, text }) => (
            <StaggerItem key={title} className={styles.step}>
              <h3 className={styles.stepTitle}>{title}</h3>
              <p className={styles.stepText}>{text}</p>
            </StaggerItem>
          ))}
        </StaggerContainer>

        <FadeUp>
          <CtaRow location="home-how-it-works" centered secondary={{ label: "See pricing", href: "/pricing" }} />
        </FadeUp>
      </div>
    </section>
  );
}
