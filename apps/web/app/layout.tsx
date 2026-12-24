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
    default: "ProRouter — Affordable AI API Gateway & Free DeepSeek V4.1 Models (INR & UPI)",
    template: "%s | ProRouter",
  },
  description:
    "Unified OpenAI-compatible AI API gateway built for Indian & global developers. Pay in Indian Rupees (INR) via UPI & Razorpay from ₹1, access free AI models (1M tokens/day), and unlock 1M-context DeepSeek V4.1 Flash 1214 (deepseek-v4.1-flash-1214-free).",
  keywords: [
    "ProRouter",
    "AI API India",
    "INR AI API payment",
    "UPI AI API gateway",
    "OpenRouter alternative India",
    "free AI API",
    "free AI models",
    "DeepSeek V4.1 Flash 1214 API",
    "deepseek-v4.1-flash-1214-free",
    "DeepSeek V4.1 free API",
    "OpenAI compatible API India",
    "affordable LLM API",
  ],
  openGraph: {
    title: "ProRouter — AI API Gateway with INR UPI Billing & Free AI Models",
    description:
      "Pay in INR via UPI from ₹1 or start with 1M free tokens/day. Access DeepSeek V4.1 Flash 1214 (1M context), Qwen3.8 27B, and GPT-OSS via one OpenAI-compatible API.",
    url: SITE_URL,
    siteName: "ProRouter",
    locale: "en_IN",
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
    title: "ProRouter — AI API Gateway with INR UPI Billing & Free AI Models",
    description:
      "Access free AI models (1M tokens/day), 1M-context DeepSeek V4.1 Flash 1214, and INR UPI payments via one unified OpenAI-compatible API.",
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
  url: SITE_URL,
  logo: `${SITE_URL}/icon.svg`,
  description:
    "ProRouter is a unified OpenAI- and Anthropic-compatible AI API gateway supporting INR (Razorpay UPI, RuPay, cards, NetBanking) and USD billing, free daily AI models, and coding agent routing.",
  areaServed: ["IN", "Worldwide"],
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
        </ToastProvider>
      </body>
    </html>
  );
}
