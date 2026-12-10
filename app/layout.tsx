import type { Metadata, Viewport } from "next";
import "@fontsource-variable/archivo/wdth.css";
import "@fontsource-variable/inter/wght.css";
import "@fontsource-variable/noto-serif-display/wght.css";
import "./globals.css";
import Nav from "./components/Nav";
import StravaAutoSync from "./components/StravaAutoSync";
import NoShakeUndo from "./components/NoShakeUndo";
import SwRegister from "./components/SwRegister";
import SmoothScroll from "./components/SmoothScroll";
import Splash from "./components/Splash";
import PaletteIcon from "./components/PaletteIcon";
import { THEME_SCRIPT } from "@/lib/theme";

export const metadata: Metadata = {
  title: "σθένος",
  description: "Programme, journal et tests pour ATHX Paris et Madrid 2027.",
  applicationName: "σθένος",
  appleWebApp: { capable: true, title: "σθένος", statusBarStyle: "default" },
  icons: {
    icon: [{ url: "/favicon.png?v=5", sizes: "48x48", type: "image/png" }, { url: "/icons/icon-192.png?v=5", sizes: "192x192", type: "image/png" }],
    apple: [{ url: "/icons/apple-touch-icon.png?v=5", sizes: "180x180" }],
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f2f6fd" },
    { media: "(prefers-color-scheme: dark)", color: "#050d1f" },
  ],
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr" data-palette="saphir" suppressHydrationWarning>
      <head>
        {/* thème et apparence choisis dans Réglages, posés avant le premier affichage */}
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body>
        <Splash />
        <PaletteIcon />
        <main className="shell">{children}</main>
        <Nav />
        <SwRegister />
        <SmoothScroll />
        <StravaAutoSync />
        <NoShakeUndo />
      </body>
    </html>
  );
}
