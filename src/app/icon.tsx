import { ImageResponse } from "next/og";

export const size = {
  width: 32,
  height: 32,
};
export const contentType = "image/png";

export default function Icon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#ff5e1f",
          borderRadius: "7px",
        }}
      >
        <svg
          width="22"
          height="22"
          viewBox="0 0 28 28"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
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
    ),
    { ...size }
  );
}
