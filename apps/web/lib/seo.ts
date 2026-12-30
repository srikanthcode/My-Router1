import type { Metadata } from "next";

export const SITE_URL = "https://www.prorouter.in";

/**
 * Returns the public-facing production API base URL for documentation and
 * code examples. Never leaks localhost or 127.0.0.1 into public snippets.
 */
export function getProductionApiBaseUrl(): string {
  const raw = (process.env.PUBLIC_API_BASE_URL || "").trim().replace(/\/v1\/?$/i, "").replace(/\/+$/, "");
  if (!raw || /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(raw)) {
    return SITE_URL;
  }
  return raw;
}
export const SITE_NAME = "ProRouter";

export function isPreviewDeployment(): boolean {
  return (
    process.env.VERCEL_ENV === "preview" ||
    process.env.NEXT_PUBLIC_VERCEL_ENV === "preview" ||
    process.env.ALLOW_INDEXING === "false"
  );
}

export const DEFAULT_INDEXABLE_ROBOTS: Metadata["robots"] = isPreviewDeployment()
  ? {
      index: false,
      follow: false,
      googleBot: {
        index: false,
        follow: false,
      },
    }
  : {
      index: true,
      follow: true,
      googleBot: {
        index: true,
        follow: true,
        "max-video-preview": -1,
        "max-image-preview": "large",
        "max-snippet": -1,
      },
    };

export const NOINDEX_ROBOTS: Metadata["robots"] = {
  index: false,
  follow: false,
  googleBot: {
    index: false,
    follow: false,
  },
};

/** Remove trailing "| ProRouter" so root layout's `template: "%s | ProRouter"` never duplicates the brand. */
export function stripBrandSuffix(title: string): string {
  return title.replace(/\s*\|\s*ProRouter\s*$/i, "").trim();
}

export function canonicalForPath(pathname: string): string {
  if (!pathname || pathname === "/") return SITE_URL;
  const clean = pathname.startsWith("/") ? pathname : `/${pathname}`;
  return `${SITE_URL}${clean.replace(/\/+$/, "") || "/"}`;
}

export interface PageSeoInput {
  title: string;
  description: string;
  path: string;
  noindex?: boolean;
  keywords?: string[];
  openGraphTitle?: string;
  type?: "website" | "article";
  /** Use absolute title bypassing root layout template (e.g. homepage). */
  absoluteTitle?: boolean;
}

export function buildPageMetadata(input: PageSeoInput): Metadata {
  const cleanTitle = stripBrandSuffix(input.title);
  const fullTitle = `${cleanTitle} | ${SITE_NAME}`;
  const canonicalUrl = canonicalForPath(input.path);

  if (input.noindex) {
    return {
      title: input.absoluteTitle ? { absolute: cleanTitle } : cleanTitle,
      description: input.description,
      robots: NOINDEX_ROBOTS,
    };
  }

  return {
    title: input.absoluteTitle ? { absolute: input.title } : cleanTitle,
    description: input.description,
    ...(input.keywords ? { keywords: input.keywords } : {}),
    alternates: {
      canonical: canonicalUrl,
    },
    robots: DEFAULT_INDEXABLE_ROBOTS,
    openGraph: {
      title: input.openGraphTitle ?? (input.absoluteTitle ? input.title : fullTitle),
      description: input.description,
      url: canonicalUrl,
      siteName: SITE_NAME,
      locale: "en_US",
      type: input.type ?? "website",
      images: [
        {
          url: "/opengraph-image",
          width: 1200,
          height: 630,
          alt: `${SITE_NAME} — Unified AI API Gateway & Model Router`,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: input.openGraphTitle ?? (input.absoluteTitle ? input.title : fullTitle),
      description: input.description,
      images: ["/opengraph-image"],
    },
  };
}
