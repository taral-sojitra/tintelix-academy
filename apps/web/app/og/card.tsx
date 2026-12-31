import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";

export const CARD_SIZE = { width: 1200, height: 630 };
export const CARD_TYPE = "image/png";

const font = (pkg: string, file: string) => readFile(join(process.cwd(), "node_modules/@fontsource", pkg, "files", file));

/** The logo as a data address, drawn from the same shapes as icon.svg. */
const LOGO = `data:image/svg+xml;base64,${Buffer.from(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#e0602f"/><stop offset="1" stop-color="#f2a65a"/></linearGradient></defs><rect width="32" height="32" rx="8" fill="url(#g)"/><g transform="translate(4 4)" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round"><path d="M6 7.5L12 16.5L18 7.5"/><circle cx="6" cy="6" r="2.4" fill="#fff" stroke="none"/><circle cx="18" cy="6" r="2.4" fill="#fff" stroke="none"/><circle cx="12" cy="18" r="2.4" fill="#fff" stroke="none"/></g></svg>',
).toString("base64")}`;

/** A shorter title gets bigger type, so every card fills its space without overflowing. */
function titleSize(title: string): number {
  if (title.length <= 28) return 84;
  if (title.length <= 44) return 70;
  if (title.length <= 64) return 58;
  return 48;
}

/**
 * A 1200×630 preview card in Warm's colours: the logo with "Tintelix · {eyebrow}", the title, a line under it,
 * and "Watch it move" with an arrow.
 */
export async function card({ eyebrow, title, sub }: { eyebrow?: string; title: string; sub?: string }): Promise<ImageResponse> {
  const [inter, bricolage, mono] = await Promise.all([
    font("inter", "inter-latin-600-normal.woff"),
    font("bricolage-grotesque", "bricolage-grotesque-latin-700-normal.woff"),
    font("ibm-plex-mono", "ibm-plex-mono-latin-500-normal.woff"),
  ]);
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "64px 72px",
          background: "radial-gradient(circle at 88% 12%, #fde0cc 0%, #f6efe3 46%, #f6efe3 100%)",
          color: "#2b2118",
          fontFamily: "Inter",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
          <img src={LOGO} width={56} height={56} alt="" />
          <div style={{ display: "flex", fontSize: 30, color: "#5c4c3b" }}>
            <span style={{ color: "#2b2118" }}>Tintelix</span>
            {eyebrow && <span style={{ marginLeft: 12 }}>· {eyebrow}</span>}
          </div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 22 }}>
          <div style={{ display: "flex", fontFamily: "Bricolage", fontSize: titleSize(title), lineHeight: 1.05, letterSpacing: "-0.02em", maxWidth: 1040 }}>{title}</div>
          {sub && <div style={{ display: "flex", fontFamily: "Plex Mono", fontSize: sub.length > 70 ? 26 : 32, color: "#b2441a", maxWidth: 1000, lineHeight: 1.3 }}>{sub}</div>}
        </div>
        <div style={{ display: "flex", justifyContent: "flex-end" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "14px 26px", borderRadius: 999, background: "#c94d1e", color: "#ffffff", fontSize: 28 }}>
            Watch it move
            {/* The arrow is drawn: the fonts' Latin set has no → glyph. */}
            <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#ffffff" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
              <path d="M5 12h14M13 6l6 6-6 6" />
            </svg>
          </div>
        </div>
      </div>
    ),
    {
      ...CARD_SIZE,
      fonts: [
        { name: "Inter", data: inter, weight: 600, style: "normal" },
        { name: "Bricolage", data: bricolage, weight: 700, style: "normal" },
        { name: "Plex Mono", data: mono, weight: 500, style: "normal" },
      ],
    },
  );
}
