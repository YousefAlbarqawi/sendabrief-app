import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Sendabrief: where SOPs get written, approved, and kept current",
    short_name: "Sendabrief",
    description:
      "Turn a screen walkthrough, a spoken description, a document, or a meeting recording into a structured SOP with steps, roles, and decision branches.",
    start_url: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#ffffff",
    categories: ["business", "productivity"],
    icons: [
      { src: "/icon.png", sizes: "any", type: "image/png" },
      { src: "/logo.png", sizes: "512x512", type: "image/png" },
    ],
  };
}
