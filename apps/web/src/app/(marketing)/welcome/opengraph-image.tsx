import { ImageResponse } from "next/og";

// The share card: the page's headline in ink on paper. Plain type; the drawings are not used here.
export const alt = "Orbit: LinkedIn posts that sound like you wrote them";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function Image() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: 72,
          background: "#EEE7D5",
          color: "#141A3A",
        }}
      >
        <div style={{ fontSize: 38, color: "#2B3FA0" }}>Orbit</div>
        <div style={{ display: "flex", flexDirection: "column", fontSize: 96, lineHeight: 0.98, letterSpacing: -3 }}>
          <span>Posts that sound like</span>
          <span style={{ color: "#2B3FA0" }}>you wrote them.</span>
        </div>
      </div>
    ),
    size,
  );
}
