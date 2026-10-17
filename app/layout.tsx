import type { Metadata, Viewport } from "next";
import "@fontsource/gfs-didot/400.css";
import "@fontsource/ibm-plex-sans/400.css";
import "@fontsource/ibm-plex-sans/500.css";
import "@fontsource/ibm-plex-sans/600.css";
import "@fontsource/ibm-plex-sans/700.css";
import "./globals.css";
import Nav from "./components/Nav";
import StravaAutoSync from "./components/StravaAutoSync";
import SwRegister from "./components/SwRegister";

export const metadata: Metadata = {
  title: "σθένος",
  description: "Programme, journal et tests pour ATHX Paris et Madrid 2027.",
  applicationName: "σθένος",
  appleWebApp: { capable: true, title: "σθένος", statusBarStyle: "default" },
  icons: {
    icon: [{ url: "/favicon.png", sizes: "48x48", type: "image/png" }, { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180" }],
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#efe8dd" },
    { media: "(prefers-color-scheme: dark)", color: "#0b1026" },
  ],
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr">
      <body>
        <main className="shell">{children}</main>
        <Nav />
        <SwRegister />
        <StravaAutoSync />
      </body>
    </html>
  );
}
