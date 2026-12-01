"use client";

import { motion, type Variants, type HTMLMotionProps } from "framer-motion";
import type { ReactNode } from "react";

// ── Shared variants ────────────────────────────────────────────────────────

export const fadeUpVariants: Variants = {
  hidden: { opacity: 0, y: 28 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.55, ease: [0.22, 1, 0.36, 1] },
  },
};

export const fadeInVariants: Variants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { duration: 0.5, ease: "easeOut" },
  },
};

export const staggerContainerVariants: Variants = {
  hidden: {},
  visible: {
    transition: {
      staggerChildren: 0.1,
      delayChildren: 0.05,
    },
  },
};

export const staggerItemVariants: Variants = {
  hidden: { opacity: 0, y: 24 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.5, ease: [0.22, 1, 0.36, 1] },
  },
};

export const scaleInVariants: Variants = {
  hidden: { opacity: 0, scale: 0.94 },
  visible: {
    opacity: 1,
    scale: 1,
    transition: { duration: 0.5, ease: [0.22, 1, 0.36, 1] },
  },
};

// ── Reusable primitives ────────────────────────────────────────────────────

interface AnimateProps extends HTMLMotionProps<"div"> {
  children: ReactNode;
  delay?: number;
  className?: string;
}

/** Fade up on scroll into view */
export function FadeUp({ children, delay = 0, className, ...rest }: AnimateProps): JSX.Element {
  return (
    <motion.div
      className={className}
      initial="hidden"
      whileInView="visible"
      viewport={{ once: true, margin: "-60px" }}
      variants={{
        hidden: { opacity: 0, y: 28 },
        visible: {
          opacity: 1,
          y: 0,
          transition: { duration: 0.55, ease: [0.22, 1, 0.36, 1], delay },
        },
      }}
      {...rest}
    >
      {children}
    </motion.div>
  );
}

/** Fade in on scroll into view */
export function FadeIn({ children, delay = 0, className, ...rest }: AnimateProps): JSX.Element {
  return (
    <motion.div
      className={className}
      initial="hidden"
      whileInView="visible"
      viewport={{ once: true, margin: "-60px" }}
      variants={{
        hidden: { opacity: 0 },
        visible: {
          opacity: 1,
          transition: { duration: 0.5, ease: "easeOut", delay },
        },
      }}
      {...rest}
    >
      {children}
    </motion.div>
  );
}

/** Stagger container - wraps a list of StaggerItem children */
export function StaggerContainer({ children, className, ...rest }: AnimateProps): JSX.Element {
  return (
    <motion.div
      className={className}
      initial="hidden"
      whileInView="visible"
      viewport={{ once: true, margin: "-60px" }}
      variants={staggerContainerVariants}
      {...rest}
    >
      {children}
    </motion.div>
  );
}

/** Individual item inside a StaggerContainer */
export function StaggerItem({ children, className, ...rest }: AnimateProps): JSX.Element {
  return (
    <motion.div
      className={className}
      variants={staggerItemVariants}
      {...rest}
    >
      {children}
    </motion.div>
  );
}

/** Scale + fade in on scroll */
export function ScaleIn({ children, delay = 0, className, ...rest }: AnimateProps): JSX.Element {
  return (
    <motion.div
      className={className}
      initial="hidden"
      whileInView="visible"
      viewport={{ once: true, margin: "-60px" }}
      variants={{
        hidden: { opacity: 0, scale: 0.94 },
        visible: {
          opacity: 1,
          scale: 1,
          transition: { duration: 0.55, ease: [0.22, 1, 0.36, 1], delay },
        },
      }}
      {...rest}
    >
      {children}
    </motion.div>
  );
}

/**
 * Continuous gentle float animation - great for hero cards.
 *
 * Starts at full opacity on purpose. framer-motion serialises `initial` into
 * the SSR HTML, so fading in from 0 shipped the hero card invisible and it
 * could not count towards LCP until React had hydrated and the animation had
 * run. The entrance is carried by the translate alone, which paints
 * immediately and still reads as movement.
 */
export function FloatingCard({ children, className }: { children: ReactNode; className?: string }): JSX.Element {
  return (
    <motion.div
      className={className}
      initial={{ opacity: 1, y: 32 }}
      animate={{
        opacity: 1,
        y: 0,
        transition: { duration: 0.7, ease: [0.22, 1, 0.36, 1], delay: 0.4 },
      }}
    >
      <motion.div
        animate={{
          y: [0, -10, 0],
          rotate: [0, 0.5, -0.5, 0],
        }}
        transition={{
          duration: 5,
          ease: "easeInOut",
          repeat: Infinity,
          repeatType: "loop",
        }}
      >
        {children}
      </motion.div>
    </motion.div>
  );
}

/**
 * Hero entrance - immediate on mount, not scroll-triggered.
 *
 * Opacity starts at 1 rather than 0. This wraps the h1, so fading in from 0
 * put `style="opacity:0"` on the largest element in the initial HTML and made
 * LCP wait for hydration plus a 0.6s animation. Translating into place keeps
 * the entrance while leaving the text paintable on first render.
 */
export function HeroReveal({ children, delay = 0, className }: AnimateProps): JSX.Element {
  return (
    <motion.div
      className={className}
      initial={{ opacity: 1, y: 24 }}
      animate={{
        opacity: 1,
        y: 0,
        transition: { duration: 0.6, ease: [0.22, 1, 0.36, 1], delay },
      }}
    >
      {children}
    </motion.div>
  );
}

/**
 * Nav slide down on mount.
 *
 * Visible from the first paint for the same reason as HeroReveal: the nav sits
 * at the top of every marketing page, so fading it in from 0 delayed FCP.
 */
export function NavReveal({ children, className }: { children: ReactNode; className?: string }): JSX.Element {
  return (
    <motion.div
      className={className}
      initial={{ opacity: 1, y: -16 }}
      animate={{
        opacity: 1,
        y: 0,
        transition: { duration: 0.5, ease: [0.22, 1, 0.36, 1] },
      }}
    >
      {children}
    </motion.div>
  );
}
