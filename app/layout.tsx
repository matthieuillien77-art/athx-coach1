import type { Metadata, Viewport } from "next";
import "@fontsource/fira-sans-extra-condensed/700-italic.css";
import "@fontsource/fira-sans-extra-condensed/800-italic.css";
import "@fontsource-variable/inter";
import "./globals.css";
import Nav from "./components/Nav";
import StravaAutoSync from "./components/StravaAutoSync";
import SwRegister from "./components/SwRegister";

export const metadata: Metadata = {
  title: "σθένος",
  description: "Programme, journal et tests pour ATHX Paris et Madrid 2027.",
  applicationName: "σθένος",
  appleWebApp: { capable: true, title: "σθένος", statusBarStyle: "black-translucent" },
  icons: {
    icon: [{ url: "/favicon.png", sizes: "48x48", type: "image/png" }, { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180" }],
  },
};

export const viewport: Viewport = {
  themeColor: "#0f1130",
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
