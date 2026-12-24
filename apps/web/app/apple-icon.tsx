import { ImageResponse } from "next/og";

export const size = {
  width: 180,
  height: 180,
};

export const contentType = "image/png";

export default function AppleIcon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "linear-gradient(135deg, #2B64EB 0%, #1942AD 100%)",
          borderRadius: 42,
          border: "4px solid rgba(255, 255, 255, 0.18)",
        }}
      >
        <svg width="118" height="118" viewBox="0 0 32 32" fill="none">
          <g stroke="#FFFFFF" strokeWidth="2.75" strokeLinecap="round" strokeLinejoin="round" fill="none">
            <path d="M10 23.5V8.5h5.8a4.6 4.6 0 0 1 0 9.2H10" />
            <path d="M16 17.9l4.2 3.6" />
          </g>
          <circle cx="22" cy="23" r="2.35" fill="#FFFFFF" />
        </svg>
      </div>
    ),
    {
      ...size,
    }
  );
}
