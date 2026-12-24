import { ImageResponse } from "next/og";

export const alt = "ProRouter — Unified AI API Gateway";
export const size = {
  width: 1200,
  height: 630,
};
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          backgroundColor: "#0D0F12",
          color: "#F2F4F7",
          padding: "64px 72px",
          fontFamily: "system-ui, -apple-system, Segoe UI, Roboto, sans-serif",
          border: "1px solid #292F38",
        }}
      >
        {/* Top Brand Row */}
        <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
          <div
            style={{
              width: 56,
              height: 56,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              borderRadius: 14,
              background: "linear-gradient(135deg, #2B64EB 0%, #1942AD 100%)",
              border: "2px solid rgba(255, 255, 255, 0.18)",
            }}
          >
            <svg width="36" height="36" viewBox="0 0 32 32" fill="none">
              <g stroke="#FFFFFF" strokeWidth="2.75" strokeLinecap="round" strokeLinejoin="round" fill="none">
                <path d="M10 23.5V8.5h5.8a4.6 4.6 0 0 1 0 9.2H10" />
                <path d="M16 17.9l4.2 3.6" />
              </g>
              <circle cx="22" cy="23" r="2.35" fill="#FFFFFF" />
            </svg>
          </div>
          <div style={{ display: "flex", fontSize: 34, fontWeight: 700, letterSpacing: "-0.02em" }}>
            <span style={{ color: "#F2F4F7" }}>Pro</span>
            <span style={{ color: "#8B95A5", fontWeight: 500 }}>Router</span>
          </div>
        </div>

        {/* Center Headline */}
        <div style={{ display: "flex", flexDirection: "column", gap: 20, maxWidth: 960 }}>
          <div
            style={{
              fontSize: 56,
              fontWeight: 700,
              lineHeight: 1.12,
              letterSpacing: "-0.03em",
              color: "#F2F4F7",
            }}
          >
            Unified AI API Gateway &amp; Model Router
          </div>
          <div
            style={{
              fontSize: 26,
              lineHeight: 1.45,
              color: "#B0B8C4",
            }}
          >
            One OpenAI-compatible API key with native INR UPI billing via Razorpay, 1M free daily tokens, and 1M-context DeepSeek V4.1 Flash 1214.
          </div>
        </div>

        {/* Bottom Metadata Row */}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", gap: 14 }}>
            <div
              style={{
                padding: "10px 18px",
                borderRadius: 8,
                backgroundColor: "#171B21",
                border: "1px solid #292F38",
                color: "#7095FF",
                fontSize: 18,
                fontWeight: 600,
              }}
            >
              https://www.prorouter.in/v1
            </div>
            <div
              style={{
                padding: "10px 18px",
                borderRadius: 8,
                backgroundColor: "#171B21",
                border: "1px solid #292F38",
                color: "#F2F4F7",
                fontSize: 18,
              }}
            >
              INR &amp; UPI from ₹1
            </div>
            <div
              style={{
                padding: "10px 18px",
                borderRadius: 8,
                backgroundColor: "#171B21",
                border: "1px solid #292F38",
                color: "#47C98A",
                fontSize: 18,
              }}
            >
              1M Free Tokens / Day
            </div>
          </div>
          <div style={{ fontSize: 18, color: "#8B95A5" }}>prorouter.in</div>
        </div>
      </div>
    ),
    {
      ...size,
    }
  );
}
