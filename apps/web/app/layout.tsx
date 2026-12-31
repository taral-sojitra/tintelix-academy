import type { Metadata, Viewport } from "next";
import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import "@fontsource/inter/400.css";
import "@fontsource/inter/500.css";
import "@fontsource/inter/600.css";
import "@fontsource/inter/700.css";
import "@fontsource/bricolage-grotesque/600.css";
import "@fontsource/bricolage-grotesque/700.css";
import "@fontsource/ibm-plex-mono/400.css";
import "@fontsource/ibm-plex-mono/500.css";
import "@fontsource/ibm-plex-mono/600.css";
import "@tintelix/theme/theme.css";
import "@tintelix/stage/stage.css";
import "./globals.css";
import { TopBar } from "../ui/TopBar";
import { StoreWatcher } from "../ui/StoreWatcher";
import { HOME_TITLE, SITE_CARD, SITE_NAME, SITE_URL } from "./site";
import { THEME_SCRIPT } from "../ui/theme";

/**
 * Site-wide defaults only. Home's own address, description and preview live on Home's page, so a page that forgets
 * its own metadata gets no canonical (Google uses its address) rather than claiming to be Home.
 */
export const metadata: Metadata = {
  metadataBase: SITE_URL,
  title: { default: HOME_TITLE, template: "%s · Tintelix" },
  applicationName: SITE_NAME,
  openGraph: { siteName: SITE_NAME, type: "website", locale: "en", images: [SITE_CARD] },
  twitter: { card: "summary_large_image", images: [SITE_CARD] },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body>
        <a className="skip" href="#main">
          Skip to content
        </a>
        <TopBar />
        <div id="main">{children}</div>
        <StoreWatcher />
        <Analytics />
        <SpeedInsights />
      </body>
    </html>
  );
}
