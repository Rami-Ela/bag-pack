import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { NextIntlClientProvider } from "next-intl";
import { getMessages } from "next-intl/server";
import { Providers } from "./providers";
import { ServiceWorkerRegister } from "./components/pwa/ServiceWorkerRegister";
import { IosInstallBanner } from "./components/pwa/IosInstallBanner";
import { THEME_SCRIPT } from "@/lib/theme";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Bag Pack",
  description: "Your travel packing list",
  appleWebApp: {
    capable: true,
    title: "Bag Pack",
    // No statusBarStyle on purpose: since iOS 26, any value makes iOS blur the top of the page.
    // Without the tag, the status bar takes the page colour.
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  interactiveWidget: "resizes-content",
  // The header colour (--card in globals.css) in each scheme.
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#171717" },
  ],
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const messages = await getMessages();

  return (
    // data-theme is set by THEME_SCRIPT before hydration, so the server HTML cannot match it.
    <html
      lang="fr"
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <head>
        {/* A plain blocking script, not next/script: beforeInteractive inline scripts are
            queued until Next boots, after the first paint, which would flash the wrong theme. */}
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="min-h-full flex flex-col">
        <NextIntlClientProvider messages={messages}>
          <Providers>{children}</Providers>
          <ServiceWorkerRegister />
          <IosInstallBanner />
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
