import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "σθένος",
    short_name: "σθένος",
    description: "Programme, journal et tests pour ATHX Paris et Madrid 2027.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#050d1f",
    theme_color: "#050d1f",
    lang: "fr",
    icons: [
      { src: "/icons/icon-192.png?v=5", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png?v=5", sizes: "512x512", type: "image/png" },
      { src: "/icons/icon-maskable-512.png?v=5", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
