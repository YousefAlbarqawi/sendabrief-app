import type { Metadata, Viewport } from "next";
import { Inter, Space_Grotesk } from "next/font/google";
import "./globals.css";
import { JsonLd, organizationSchema, websiteSchema } from "@/components/JsonLd";
import { WebVitalsReporter } from "@/components/WebVitalsReporter";
import { VercelAnalytics } from "@/components/VercelAnalytics";
import { AnalyticsMount } from "@/components/AnalyticsMount";

const inter = Inter({ subsets: ["latin"] });

const spaceGrotesk = Space_Grotesk({
  subsets: ["latin"],
  variable: "--font-brand",
  display: "swap",
});

const SITE_URL = "https://sendabrief.com";
const SITE_NAME = "Sendabrief";
const DEFAULT_TITLE = "Sendabrief: where SOPs get written, approved, and kept current";
// Kept under ~160 characters: this is the fallback description for every page
// without its own, so it has to survive Google's truncation intact.
const DEFAULT_DESCRIPTION =
  "Build SOPs from a screen walkthrough, a description, a document, or a meeting, or write them by hand. Approval and scheduled review included. Free to start.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: DEFAULT_TITLE,
    template: "%s | Sendabrief",
  },
  description: DEFAULT_DESCRIPTION,
  applicationName: SITE_NAME,
  referrer: "origin-when-cross-origin",
  keywords: [
    "AI SOP generator",
    "SOP software",
    "meeting to SOP",
    "transcript to SOP",
    "standard operating procedure generator",
    "undocumented processes",
    "process documentation AI",
    "meeting recording to SOP",
    "document to SOP",
    "screen recording to SOP",
  ],
  authors: [{ name: "Sendabrief", url: SITE_URL }],
  creator: "Sendabrief",
  publisher: "Sendabrief",
  formatDetection: { email: false, address: false, telephone: false },
  openGraph: {
    type: "website",
    siteName: SITE_NAME,
    title: DEFAULT_TITLE,
    description: DEFAULT_DESCRIPTION,
    url: SITE_URL,
    locale: "en_US",
    images: [
      {
        url: "/opengraph-image",
        width: 1200,
        height: 630,
        alt: "Sendabrief: where your SOPs get written, approved, and kept current.",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: DEFAULT_TITLE,
    description: DEFAULT_DESCRIPTION,
    site: "@sendabrief",
    creator: "@sendabrief",
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-snippet": -1,
      "max-image-preview": "large",
      "max-video-preview": -1,
    },
  },
  category: "business",
};

export const viewport: Viewport = {
  themeColor: "#ffffff",
  width: "device-width",
  initialScale: 1,
  colorScheme: "light",
};

// No font preconnects in <head> on purpose: `next/font/google` above downloads
// Inter and Space Grotesk at build time and serves them from this origin, so
// hints pointing at fonts.googleapis.com / fonts.gstatic.com opened connections
// that were never used and competed with the real critical path. Only add them
// back if a font is ever loaded from Google directly.
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className={`${inter.className} ${spaceGrotesk.variable}`}>
        <JsonLd data={[organizationSchema, websiteSchema]} />
        <WebVitalsReporter />
        {children}
        {/* Wrapped so devices marked with ?internal=1 send no pageviews at all. */}
        <VercelAnalytics />
        {/* Starts PostHog for every visitor; stops replay on customer-data routes. */}
        <AnalyticsMount />
      </body>
    </html>
  );
}
