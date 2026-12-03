import { ImageResponse } from "next/og";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default function AppleIcon() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: "#142E26" }}>
        <svg viewBox="0 0 64 64" width="150" height="150">
          <path d="M20 14h11c10.5 0 18 7.6 18 18s-7.5 18-18 18H20z" fill="none" stroke="#D5E9A7" strokeWidth="6" strokeLinejoin="round" />
          <path d="M27 32.5l4.5 4.5 8-9" fill="none" stroke="#D5E9A7" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </div>
    ),
    size,
  );
}
