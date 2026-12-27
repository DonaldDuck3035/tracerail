import { ImageResponse } from "next/og";

export const alt =
  "TraceRail — EU Digital Product Passports for Bangladesh Exporters";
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
          backgroundColor: "#151414",
          color: "#f0e3de",
          padding: "56px 64px",
          position: "relative",
          fontFamily: "system-ui, sans-serif",
        }}
      >
        {/* Subtle dashed structural guide rails */}
        <div
          style={{
            position: "absolute",
            top: 0,
            bottom: 0,
            left: 36,
            borderLeft: "1px dashed rgba(240, 227, 222, 0.18)",
          }}
        />
        <div
          style={{
            position: "absolute",
            top: 0,
            bottom: 0,
            right: 36,
            borderRight: "1px dashed rgba(240, 227, 222, 0.18)",
          }}
        />
        {/* Warm orange ambient glow */}
        <div
          style={{
            position: "absolute",
            bottom: -160,
            right: -120,
            width: 560,
            height: 560,
            borderRadius: "9999px",
            background:
              "radial-gradient(circle, rgba(255, 94, 31, 0.38) 0%, rgba(255, 94, 31, 0.0) 70%)",
          }}
        />

        {/* Top row */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            position: "relative",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "14px" }}>
            <div
              style={{
                width: 44,
                height: 44,
                borderRadius: 10,
                backgroundColor: "#ff5e1f",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <svg width="28" height="28" viewBox="0 0 28 28" fill="none">
                <path
                  d="M6.5 10H15.5M15.5 10L12.8 7.3M15.5 10L12.8 12.7"
                  stroke="#fffbf5"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <path
                  d="M21.5 18H12.5M12.5 18L15.2 15.3M12.5 18L15.2 20.7"
                  stroke="#151414"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <circle cx="20" cy="10" r="2.2" fill="#fffbf5" />
                <circle cx="8" cy="18" r="2.2" fill="#fffbf5" />
              </svg>
            </div>
            <div style={{ display: "flex", fontSize: 30, fontWeight: 600, letterSpacing: "-0.03em" }}>
              <span style={{ color: "#fffbf5" }}>Trace</span>
              <span style={{ color: "#ff5e1f" }}>Rail</span>
            </div>
          </div>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "8px",
              borderRadius: 9999,
              border: "1px solid rgba(255, 94, 31, 0.45)",
              backgroundColor: "rgba(255, 94, 31, 0.14)",
              padding: "8px 18px",
              fontSize: 16,
              color: "#ff9a72",
              fontWeight: 500,
              letterSpacing: "0.06em",
            }}
          >
            EU ESPR 2027 · DPP INFRASTRUCTURE
          </div>
        </div>

        {/* Center headline */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "20px",
            maxWidth: "960px",
            position: "relative",
          }}
        >
          <div
            style={{
              fontSize: 64,
              lineHeight: 1.02,
              fontWeight: 600,
              letterSpacing: "-0.035em",
              color: "#fffbf5",
            }}
          >
            EU Digital Product Passports for Bangladesh apparel exporters.
          </div>
          <div
            style={{
              fontSize: 25,
              lineHeight: 1.35,
              color: "#a3a3a3",
              maxWidth: "820px",
            }}
          >
            Zero-login Bangla/English WhatsApp supplier portal, AI certificate OCR,
            and cryptographic SHA-256 chain-of-custody packs.
          </div>
        </div>

        {/* Bottom strip */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            borderTop: "1px dashed rgba(240, 227, 222, 0.18)",
            paddingTop: "24px",
            position: "relative",
            fontSize: 18,
            color: "#a3a3a3",
          }}
        >
          <div style={{ display: "flex", gap: "28px" }}>
            <span>GOTS · GRS · OEKO-TEX · ZDHC</span>
            <span style={{ color: "#ff5e1f" }}>•</span>
            <span>Dhaka · Gazipur · Rotterdam</span>
          </div>
          <div style={{ color: "#fffbf5", fontWeight: 500 }}>tracerail.bd</div>
        </div>
      </div>
    ),
    { ...size }
  );
}
