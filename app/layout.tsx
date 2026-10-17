import type { Metadata, Viewport } from "next";
import "@fontsource/barlow-condensed/600.css";
import "@fontsource/barlow-condensed/700.css";
import "@fontsource/barlow-condensed/800.css";
import "@fontsource-variable/inter";
import "./globals.css";
import Nav from "./components/Nav";
import SwRegister from "./components/SwRegister";

export const metadata: Metadata = {
  title: "ATHX Coach",
  description: "Programme, journal et tests pour ATHX Paris et Madrid 2027.",
  applicationName: "ATHX Coach",
  appleWebApp: { capable: true, title: "ATHX Coach", statusBarStyle: "black-translucent" },
  icons: {
    icon: [{ url: "/favicon.png", sizes: "48x48", type: "image/png" }, { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180" }],
  },
};

export const viewport: Viewport = {
  themeColor: "#0b0b0c",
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
      </body>
    </html>
  );
}
