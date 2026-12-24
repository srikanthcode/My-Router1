import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "ProRouter — AI API Gateway",
    short_name: "ProRouter",
    description:
      "Unified OpenAI-compatible AI API gateway with native INR UPI billing via Razorpay, 1M free daily tokens, and 1M-context DeepSeek V4.1 Flash 1214.",
    start_url: "/",
    display: "standalone",
    background_color: "#0D0F12",
    theme_color: "#2458D3",
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
      },
      {
        src: "/apple-icon",
        sizes: "180x180",
        type: "image/png",
      },
    ],
  };
}
