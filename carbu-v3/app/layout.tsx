import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import type { ReactNode } from "react";
import { SCRIPT } from "@/lib/apparence-script";
import config from "@/data/config.json";
import "./globals.css";

const police = localFont({
  src: [
    { path: "./polices/FiraSans-Regular.woff", weight: "400" },
    { path: "./polices/FiraSans-SemiBold.woff", weight: "600" },
    { path: "./polices/FiraSans-ExtraBold.woff", weight: "800" },
  ],
  variable: "--police",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(config.site),
  title: `${config.nom} : ${config.slogan.toLowerCase()}`,
  description:
    "Comparez les prix officiels du gazole, SP95, E10 et E85 autour de vous et voyez ce que vous gagnez vraiment, détour déduit.",
  applicationName: config.nom,
  manifest: "/manifest.json",
  appleWebApp: { capable: true, title: config.nom, statusBarStyle: "default" },
  icons: { icon: "/icons/icon-192.png", apple: "/icons/apple-180.png" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#f5f5f6",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="fr" className={police.variable} suppressHydrationWarning>
      <body className="font-sans">
        <script dangerouslySetInnerHTML={{ __html: SCRIPT }} />
        {children}
      </body>
    </html>
  );
}
