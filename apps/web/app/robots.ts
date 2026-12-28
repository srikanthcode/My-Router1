import type { MetadataRoute } from "next";
import { isPreviewDeployment, SITE_URL } from "@/lib/seo";

export default function robots(): MetadataRoute.Robots {
  if (isPreviewDeployment()) {
    return {
      rules: [
        {
          userAgent: "*",
          disallow: "/",
        },
      ],
    };
  }

  // Note: /login, /signup, and /redeem intentionally send `noindex` headers/meta
  // instead of being blocked here, so Googlebot can crawl and honor `noindex`
  // without raising "Blocked by robots.txt" warnings in Search Console.
  const privatePaths = ["/api/", "/v1/", "/dashboard/", "/admin/"];

  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: privatePaths,
      },
      {
        userAgent: [
          "Googlebot",
          "Bingbot",
          "Applebot",
          "DuckDuckBot",
          "Baiduspider",
          "YandexBot",
        ],
        allow: "/",
        disallow: privatePaths,
      },
      {
        userAgent: [
          "OAI-SearchBot",
          "GPTBot",
          "ChatGPT-User",
          "PerplexityBot",
          "Claude-SearchBot",
          "ClaudeBot",
          "Claude-Web",
          "Google-Extended",
          "Applebot-Extended",
          "cohere-ai",
        ],
        allow: ["/", "/llms.txt", "/llms-full.txt", "/alternatives", "/free-ai-router"],
        disallow: privatePaths,
      },
      {
        userAgent: ["CCBot", "Bytespider"],
        disallow: "/",
      },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
