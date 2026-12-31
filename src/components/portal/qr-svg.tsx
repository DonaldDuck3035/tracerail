import React from "react";
import {
  QR_ACCENT_COLOR,
  QR_DARK_COLOR,
  QR_LIGHT_COLOR,
  QR_MIN_QUIET_ZONE,
  buildOuterTicksPath,
  buildQrModulesPath,
  generateQrMatrix,
  getQrLayout,
} from "@/lib/qr";
import { cn } from "@/lib/utils";

/**
 * Synchronous, ISO/IEC 18004 scannable QR code SVG component.
 * Renders identically in Server and Client components with zero hydration drift.
 * All three 7x7 finder patterns and data modules remain 100% solid #151414 on #fffbf5
 * with a mandatory >= 4-module quiet zone; optional #ff5e1f registration L-ticks sit
 * strictly outside the quiet zone.
 */
export function QrMatrixSvg({
  value,
  size = 160,
  className,
  label,
  accentCorner = true,
}: {
  value: string;
  size?: number;
  className?: string;
  label?: string;
  accentCorner?: boolean;
}) {
  const matrix = generateQrMatrix(value);
  const layout = getQrLayout(matrix.size, QR_MIN_QUIET_ZONE, accentCorner);
  const modulesPath = buildQrModulesPath(
    matrix,
    layout.matrixOffset,
    layout.matrixOffset
  );
  const ticksPath = accentCorner ? buildOuterTicksPath(layout.total) : null;

  return (
    <svg
      role="img"
      aria-label={label ?? `Verification QR code for ${value}`}
      width={size}
      height={size}
      viewBox={`0 0 ${layout.total} ${layout.total}`}
      shapeRendering="crispEdges"
      className={cn("block rounded-[2px] bg-[#fffbf5]", className)}
    >
      <rect
        x="0"
        y="0"
        width={layout.total}
        height={layout.total}
        fill={QR_LIGHT_COLOR}
      />
      {ticksPath ? (
        <path d={ticksPath} fill={QR_ACCENT_COLOR} shapeRendering="crispEdges" />
      ) : null}
      <path d={modulesPath} fill={QR_DARK_COLOR} shapeRendering="crispEdges" />
    </svg>
  );
}
