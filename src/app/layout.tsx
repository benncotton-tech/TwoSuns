import type { Metadata, Viewport } from "next"
import { Bodoni_Moda, Geist, Geist_Mono } from "next/font/google"
import { DeferredAnalytics } from "@/components/deferred-analytics"
import { JsonLd } from "@/components/json-ld"
import { SiteShell } from "@/components/site-shell"
import { robotsMetadata } from "@/lib/indexing"
import { landingControlsScript } from "@/lib/landing-controls-script"
import { organizationJsonLd, pageMeta } from "@/lib/seo"
import { site } from "@/lib/site"
import "./globals.css"

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
  display: "swap",
})

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
  display: "swap",
  preload: false,
})

const bodoni = Bodoni_Moda({
  variable: "--font-bodoni",
  subsets: ["latin"],
  display: "swap",
})

const homeTitle =
  "TwoSuns — Drama and narrative film production, Stockholm"
const homeMeta = pageMeta({
  title: homeTitle,
  description: site.description,
  path: "/",
  absoluteTitle: true,
  image: "/og.jpg",
  imageAlt: "TwoSuns — Swedish drama and narrative film production in Stockholm",
})

export const metadata: Metadata = {
  metadataBase: new URL(site.url),
  title: {
    default: homeTitle,
    template: "%s · TwoSuns",
  },
  description: homeMeta.description,
  alternates: homeMeta.alternates,
  openGraph: homeMeta.openGraph,
  twitter: homeMeta.twitter,
  applicationName: site.name,
  robots: robotsMetadata(),
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "any" },
      { url: "/favicon-16.png", type: "image/png", sizes: "16x16" },
      { url: "/favicon-32.png", type: "image/png", sizes: "32x32" },
      { url: "/favicon-48.png", type: "image/png", sizes: "48x48" },
      { url: "/favicon.png", type: "image/png", sizes: "192x192" },
    ],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180" }],
  },
}

export const viewport: Viewport = {
  themeColor: "#050505",
  viewportFit: "cover",
}

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`dark ${geistSans.variable} ${geistMono.variable} ${bodoni.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-ink text-cream">
        <JsonLd data={organizationJsonLd()} />
        <script dangerouslySetInnerHTML={{ __html: landingControlsScript }} />
        <SiteShell>{children}</SiteShell>
        <DeferredAnalytics />
      </body>
    </html>
  )
}
