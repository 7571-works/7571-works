import { ImageResponse } from "next/og";
export const alt = "7571 Works — ERC-7579 architecture. Composable capital.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export default function Image() {
  return new ImageResponse(
    <div
      style={{
        background: "#111314",
        width: "100%",
        height: "100%",
        display: "flex",
        padding: 70,
        flexDirection: "column",
        color: "#ffffff",
        fontFamily: "sans-serif",
      }}
    >
      <div style={{ fontSize: 34, color: "#8ce7f5", display: "flex" }}>
        <svg width="42" height="42" viewBox="0 0 48 48" style={{marginRight:18}}><path d="M23 4 7 13v18l9 5V18l16-9-9-5Z" fill="#fff"/><path d="m25 44 16-9V17l-9-5v18l-16 9 9 5Z" fill="#fff"/><path d="m19 21 5-3 5 3v6l-5 3-5-3v-6Z" fill="#8ce7f5"/></svg>7571 Works
      </div>
      <div style={{ fontSize: 66, marginTop: 60, display: "flex" }}>
        ERC-7579 architecture. Composable capital.
      </div>
      <div
        style={{
          fontSize: 30,
          marginTop: 34,
          color: "#7c8389",
          display: "flex",
        }}
      >
        ERC-7579 accounts. Biconomy Nexus.
      </div>
      <div style={{ fontSize: 24, marginTop: 40, display: "flex" }}>
        Modular markets. Wallet-controlled execution.
      </div>
    </div>,
    size,
  );
}

