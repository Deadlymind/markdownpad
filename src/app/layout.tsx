import type { Metadata, Viewport } from "next";
import { Courier_Prime, Hanken_Grotesk, Literata } from "next/font/google";
import type { ReactNode } from "react";
import { Shell } from "@/components/site/shell";
import { DesignArrives } from "@/design/arrive";
import { Arrive } from "@/kit/Arrive";
import { siteConfig } from "@/lib/site";
import { LanguageRuntime } from "./language";
import "./globals.css";

/* What is typed, what is printed, and the words on the controls. */
const literata = Literata({ variable: "--font-literata", subsets: ["latin"], axes: ["opsz"], display: "swap" });
const courier = Courier_Prime({ variable: "--font-courier", subsets: ["latin"], weight: "400", display: "swap" });
const hanken = Hanken_Grotesk({ variable: "--font-hanken", subsets: ["latin"], display: "swap" });

const title = `${siteConfig.name} — ${siteConfig.tagline}`;
const picture = { url: "/social/en.png", width: 1200, height: 630, alt: title };

export const metadata: Metadata = {
  metadataBase: new URL(siteConfig.url),
  title: { default: title, template: `%s · ${siteConfig.name}` },
  description: siteConfig.description,
  keywords: siteConfig.keywords,
  applicationName: siteConfig.name,
  alternates: { canonical: "/" },
  icons: { icon: [{ url: "/icon.svg", type: "image/svg+xml", sizes: "any" }], apple: "/icons/apple.png" },
  openGraph: { type: "website", siteName: siteConfig.name, title, description: siteConfig.description, url: "/", images: [picture] },
  twitter: { card: "summary_large_image", title, description: siteConfig.description, images: [picture] },
  robots: { index: true, follow: true },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#005f86" },
    { media: "(prefers-color-scheme: dark)", color: "#00506f" },
  ],
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning className={`${literata.variable} ${courier.variable} ${hanken.variable}`}>
      <head>
        <DesignArrives here="new" />
      </head>
      <body>
        <Arrive />
        <a className="skip" href="#content">
          Skip to the content
        </a>
        <Shell>{children}</Shell>
        <LanguageRuntime />
      </body>
    </html>
  );
}
