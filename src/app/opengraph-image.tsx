import { ImageResponse } from "next/og";
import raw from "@content/site/seo";
import { load } from "@/content/load";
import { schema } from "@/content/schema/site-seo";

// The words on the share image are in content/site/seo.ts (T-212).
const copy = load(schema, raw, "site/seo.ts").shareImage;

export const alt = copy.alt;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function Image() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          background: "#ffffff",
          color: "#1a1c1c",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "80px",
          fontFamily: "system-ui, -apple-system, Segoe UI, sans-serif",
        }}
      >
        <div
          style={{
            display: "flex",
            fontSize: 18,
            letterSpacing: 6,
            textTransform: "uppercase",
            color: "rgba(26, 28, 28, 0.55)",
          }}
        >
          {copy.eyebrow}
        </div>

        <div style={{ display: "flex", flexDirection: "column" }}>
          {copy.headline.map((line) => (
            <div
              key={line}
              style={{
                fontSize: 124,
                fontWeight: 700,
                letterSpacing: -3,
                lineHeight: 1.02,
                color: "#1a1c1c",
              }}
            >
              {line}
            </div>
          ))}
          <div
            style={{
              marginTop: 28,
              fontSize: 28,
              lineHeight: 1.5,
              color: "rgba(42, 58, 72, 0.85)",
              maxWidth: 760,
            }}
          >
            {copy.sub}
          </div>
        </div>

        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "flex-end",
            fontSize: 18,
            letterSpacing: 4,
            textTransform: "uppercase",
            color: "rgba(26, 28, 28, 0.55)",
          }}
        >
          <div style={{ display: "flex" }}>{copy.domain}</div>
          <div style={{ display: "flex" }}>{copy.brokerage}</div>
        </div>
      </div>
    ),
    { ...size },
  );
}
