"use client";

import React, { useEffect } from "react";
import Link from "next/link";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("TraceRail fatal global error:", error);
  }, [error]);

  return (
    <html lang="en" data-theme="dark">
      <body
        style={{
          margin: 0,
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: "#151414",
          color: "#f0e3de",
          fontFamily: "system-ui, -apple-system, BlinkMacSystemFont, sans-serif",
          padding: "24px",
        }}
      >
        <main
          style={{
            width: "100%",
            maxWidth: "600px",
            border: "1px dashed rgba(240, 227, 222, 0.2)",
            backgroundColor: "#191817",
            padding: "48px 32px",
            textAlign: "center",
            borderRadius: "4px",
          }}
        >
          <div
            style={{
              fontFamily: "ui-monospace, SFMono-Regular, monospace",
              fontSize: "11px",
              letterSpacing: "0.08em",
              textTransform: "uppercase",
              color: "#ff5e1f",
              marginBottom: "12px",
            }}
          >
            HTTP 500 · Critical Application Error
          </div>
          <h1
            style={{
              fontSize: "32px",
              lineHeight: 1.08,
              letterSpacing: "-0.025em",
              fontWeight: 500,
              color: "#fffbf5",
              margin: 0,
            }}
          >
            TraceRail hit an unexpected error.
          </h1>
          <p
            style={{
              marginTop: "14px",
              fontSize: "15px",
              lineHeight: 1.5,
              color: "#a3a3a3",
            }}
          >
            Please try again. If this persists, check system status at /status or reload the page.
          </p>
          {error?.digest && (
            <div
              style={{
                marginTop: "18px",
                display: "inline-block",
                padding: "6px 12px",
                borderRadius: "4px",
                border: "1px solid rgba(240, 227, 222, 0.14)",
                backgroundColor: "#1a1a1a",
                fontFamily: "ui-monospace, SFMono-Regular, monospace",
                fontSize: "11px",
                color: "#a3a3a3",
              }}
            >
              Digest: {error.digest}
            </div>
          )}
          <div
            style={{
              marginTop: "28px",
              display: "flex",
              flexWrap: "wrap",
              justifyContent: "center",
              gap: "12px",
            }}
          >
            <button
              type="button"
              onClick={() => reset()}
              style={{
                height: "46px",
                padding: "0 24px",
                borderRadius: "9999px",
                border: "none",
                backgroundColor: "#ff5e1f",
                color: "#fffbf5",
                fontSize: "14px",
                fontWeight: 500,
                cursor: "pointer",
              }}
            >
              Try again
            </button>
            <Link
              href="/"
              style={{
                display: "inline-flex",
                alignItems: "center",
                height: "46px",
                padding: "0 24px",
                borderRadius: "9999px",
                border: "1px solid rgba(240, 227, 222, 0.22)",
                backgroundColor: "transparent",
                color: "#f0e3de",
                textDecoration: "none",
                fontSize: "14px",
                fontWeight: 500,
              }}
            >
              Return home
            </Link>
          </div>
        </main>
      </body>
    </html>
  );
}
