import type { Metadata, Viewport } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import { ToastProvider } from "@/components/ui";
import { LaunchOfferModal } from "@/components/LaunchOfferModal";
import { Unlimited7DayPopup } from "@/components/Unlimited7DayPopup";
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
    default: "ProRouter (Pro Router) — 188+ AI Models API Gateway | INR, UPI & Free DeepSeek",
    template: "%s | ProRouter",
  },
  description:
    "ProRouter (Pro Router) is India's unified OpenAI-compatible AI API gateway with 188+ AI models, Indian Rupee (INR & UPI) billing from ₹1, and free DeepSeek V3 & DeepSeek V4.1 Flash access.",
  keywords: [
    "ProRouter",
    "Pro Router",
    "188+ AI models",
    "AI API India",
    "Indian currency AI API",
    "INR AI API payment",
    "UPI AI API gateway",
    "OpenRouter alternative India",
    "free AI API",
    "free AI models",
    "deepseek-v3",
    "deepseek-v3 free",
    "DeepSeek V4.1 Flash 1214 API",
    "deepseek-v4.1-flash-1214-free",
    "DeepSeek V4.1 free API",
    "OpenAI compatible API India",
    "affordable LLM API",
  ],
  icons: {
    icon: [{ url: "/icon.svg", type: "image/svg+xml" }],
    apple: [{ url: "/apple-icon", sizes: "180x180", type: "image/png" }],
  },
  openGraph: {
    title: "ProRouter (Pro Router) — 188+ AI Models API Gateway | INR, UPI & Free DeepSeek",
    description:
      "Access 188+ AI models through ProRouter (Pro Router) with native Indian Rupee (INR & UPI) billing from ₹1, 1M free daily tokens, and free DeepSeek V3 & DeepSeek V4.1 Flash access.",
    url: SITE_URL,
    siteName: "ProRouter",
    locale: "en_IN",
    type: "website",
    images: [
      {
        url: "/opengraph-image",
        width: 1200,
        height: 630,
        alt: "ProRouter — 188+ AI Models API Gateway",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "ProRouter (Pro Router) — 188+ AI Models API Gateway | INR, UPI & Free DeepSeek",
    description:
      "Access 188+ AI models through ProRouter (Pro Router) with native Indian Rupee (INR & UPI) billing from ₹1, 1M free daily tokens, and free DeepSeek V3 & DeepSeek V4.1 Flash access.",
    images: ["/opengraph-image"],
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
      "msvalidate.01": "CC19621EB8538FF28A17CB8810F50924",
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
  alternateName: ["Pro Router", "ProRouter AI", "prorouter.in"],
  url: SITE_URL,
  logo: `${SITE_URL}/apple-icon`,
  description:
    "ProRouter (Pro Router) is a unified OpenAI- and Anthropic-compatible AI API gateway offering 188+ AI models, Indian Rupee (INR via Razorpay UPI, RuPay, cards, NetBanking) and USD billing, free daily AI models including DeepSeek V3 and DeepSeek V4.1 Flash, and coding agent routing.",
  areaServed: ["IN", "Worldwide"],
  parentOrganization: {
    "@type": "Organization",
    "@id": "https://www.aixphonic.com/#organization",
    name: "Aixphonic",
    url: "https://www.aixphonic.com/",
  },
  contactPoint: {
    "@type": "ContactPoint",
    contactType: "customer support",
    url: `${SITE_URL}/contact`,
  },
};

const websiteJsonLd = {
  "@context": "https://schema.org",
  "@type": "WebSite",
  "@id": `${SITE_URL}/#website`,
  name: "ProRouter",
  alternateName: ["Pro Router", "prorouter.in"],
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
  offers: [
    {
      "@type": "Offer",
      name: "Free Developer Tier",
      price: "0",
      priceCurrency: "INR",
      description: "Free Developer tier with 1,000,000 daily tokens across DeepSeek V4.1 Flash and Qwen3.8 27B",
    },
    {
      "@type": "Offer",
      name: "deepseek-v4.1-flash-1214-free Launch Pass",
      price: "1",
      priceCurrency: "INR",
      description: "30-day launch access to 1M-context deepseek-v4.1-flash-1214-free via INR UPI Razorpay checkout",
    },
  ],
  featureList: [
    "Unified OpenAI-compatible /v1/chat/completions and /v1/responses endpoints",
    "Anthropic-compatible /v1/messages endpoint where supported",
    "Indian Rupee (INR) UPI, RuPay, card, and NetBanking billing from ₹1 via Razorpay",
    "1M free daily tokens across DeepSeek V4.1 Flash and Qwen3.8 27B",
    "1M-context deepseek-v4.1-flash-1214-free with tool calling, reasoning, and streaming",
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
          <Unlimited7DayPopup />
        </ToastProvider>
      </body>
    </html>
  );
}
