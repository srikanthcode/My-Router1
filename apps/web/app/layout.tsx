import type { Metadata, Viewport } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import { ToastProvider } from "@/components/ui";
import { LaunchOfferModal } from "@/components/LaunchOfferModal";
import { DEFAULT_INDEXABLE_ROBOTS, SITE_URL } from "@/lib/seo";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "ProRouter — Free & Affordable AI Models, Unified AI API Gateway",
    template: "%s | ProRouter",
  },
  description:
    "Explore free and affordable AI models through ProRouter's unified OpenAI-compatible AI API. Access developer-friendly model routing, transparent INR and USD pricing, and flexible subscriptions.",
  openGraph: {
    title: "ProRouter — Unified AI API Gateway & Model Marketplace",
    description:
      "Access free and affordable AI models through one unified OpenAI-compatible API with transparent pricing, model routing, and prepaid INR/USD billing.",
    url: SITE_URL,
    siteName: "ProRouter",
    locale: "en_US",
    type: "website",
    images: [
      {
        url: "/icon.svg",
        width: 512,
        height: 512,
        alt: "ProRouter — Unified AI API Gateway",
      },
    ],
  },
  twitter: {
    card: "summary",
    title: "ProRouter — Unified AI API Gateway & Model Marketplace",
    description:
      "One unified OpenAI-compatible API for free and affordable AI models with transparent pricing and developer-first infrastructure.",
    images: ["/icon.svg"],
  },
  robots: DEFAULT_INDEXABLE_ROBOTS,
  category: "technology",
  applicationName: "ProRouter",
  authors: [{ name: "ProRouter", url: SITE_URL }],
  creator: "ProRouter",
  publisher: "ProRouter",
  verification: {
    google: "google616b6046b33b1d2d",
    other: {
      "google-site-verification": [
        "google616b6046b33b1d2d",
        "google616b6046b33b1d2d.html",
      ],
    },
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#FFFFFF" },
    { media: "(prefers-color-scheme: dark)", color: "#0D0F12" },
  ],
  width: "device-width",
  initialScale: 1,
};

const organizationJsonLd = {
  "@context": "https://schema.org",
  "@type": "Organization",
  "@id": `${SITE_URL}/#organization`,
  name: "ProRouter",
  url: SITE_URL,
  logo: `${SITE_URL}/icon.svg`,
  description:
    "ProRouter is a unified AI API gateway, model marketplace, and inference routing platform for developers.",
  contactPoint: {
    "@type": "ContactPoint",
    contactType: "customer support",
    url: `${SITE_URL}/status`,
  },
};

const websiteJsonLd = {
  "@context": "https://schema.org",
  "@type": "WebSite",
  "@id": `${SITE_URL}/#website`,
  name: "ProRouter",
  url: SITE_URL,
  publisher: { "@id": `${SITE_URL}/#organization` },
  potentialAction: {
    "@type": "SearchAction",
    target: `${SITE_URL}/models?q={search_term_string}`,
    "query-input": "required name=search_term_string",
  },
};

const softwareApplicationJsonLd = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: "ProRouter AI API Gateway",
  applicationCategory: "DeveloperApplication",
  operatingSystem: "Cross-platform",
  url: SITE_URL,
  offers: {
    "@type": "Offer",
    price: "0",
    priceCurrency: "INR",
    description: "Free Developer tier with 1,000,000 daily tokens across 2 designated models",
  },
  featureList: [
    "Unified OpenAI-compatible /v1/chat/completions endpoint",
    "Anthropic-compatible /v1/messages endpoint where supported",
    "Free daily token tier and flexible INR/USD metered billing",
    "Side-by-side model comparison and live testing playground",
    "API key budgets, model allowlists, and request logs",
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`light ${inter.variable} ${jetbrainsMono.variable}`} suppressHydrationWarning>
      <head>
        {/* Resolves light, dark, or system theme before first paint to prevent flash. */}
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var p=localStorage.getItem("prorouter-theme");var eff=p==="dark"?"dark":p==="light"?"light":(window.matchMedia&&window.matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light");var r=document.documentElement;r.classList.toggle("light",eff==="light");r.classList.toggle("dark",eff==="dark")}catch(e){}})()`,
          }}
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(organizationJsonLd) }}
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(websiteJsonLd) }}
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(softwareApplicationJsonLd) }}
        />
      </head>
      <body className="min-h-screen antialiased">
        <ToastProvider>
          {children}
          <LaunchOfferModal />
        </ToastProvider>
      </body>
    </html>
  );
}
