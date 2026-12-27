import React from "react";
import { cn } from "@/lib/utils";

/**
 * Deterministic architectural QR-style verification matrix generator.
 * Renders a crisp high-contrast 25x25 inline SVG with authentic 7x7 finder
 * patterns, timing tracks, alignment pattern, and deterministic data modules
 * derived from the input string (passport ID / URL). Zero external deps.
 */

const SIZE = 25;

function fnv1aHash(str: string, seed = 0x811c9dc5): number {
  let hash = seed >>> 0;
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash >>> 0;
}

function createBitStream(input: string) {
  let s1 = fnv1aHash(input, 0x811c9dc5);
  let s2 = fnv1aHash(`${input}:tr-dpp-2027`, 0x9e3779b9);
  return () => {
    // xorshift-like deterministic PRNG mixing s1/s2
    s1 ^= s1 << 13;
    s1 ^= s1 >>> 17;
    s1 ^= s1 << 5;
    s2 = Math.imul(s2 ^ (s2 >>> 15), 0x85ebca6b) >>> 0;
    return ((s1 ^ s2) >>> 0) & 1;
  };
}

function isFinderArea(r: number, c: number): boolean {
  const inTopLeft = r < 8 && c < 8;
  const inTopRight = r < 8 && c >= SIZE - 8;
  const inBottomLeft = r >= SIZE - 8 && c < 8;
  return inTopLeft || inTopRight || inBottomLeft;
}

function isAlignmentArea(r: number, c: number): boolean {
  // 5x5 alignment pattern at (16,16)..(20,20)
  return r >= 16 && r <= 20 && c >= 16 && c <= 20;
}

function buildMatrix(value: string): boolean[][] {
  const grid: boolean[][] = Array.from({ length: SIZE }, () =>
    Array.from({ length: SIZE }, () => false)
  );

  const placeFinder = (rowOffset: number, colOffset: number) => {
    for (let r = 0; r < 7; r++) {
      for (let c = 0; c < 7; c++) {
        const isBorder = r === 0 || r === 6 || c === 0 || c === 6;
        const isCenter = r >= 2 && r <= 4 && c >= 2 && c <= 4;
        grid[rowOffset + r][colOffset + c] = isBorder || isCenter;
      }
    }
  };

  placeFinder(0, 0);
  placeFinder(0, SIZE - 7);
  placeFinder(SIZE - 7, 0);

  // Alignment pattern (5x5)
  for (let r = 0; r < 5; r++) {
    for (let c = 0; c < 5; c++) {
      const isBorder = r === 0 || r === 4 || c === 0 || c === 4;
      const isCenter = r === 2 && c === 2;
      grid[16 + r][16 + c] = isBorder || isCenter;
    }
  }

  // Timing patterns
  for (let i = 8; i < SIZE - 8; i++) {
    grid[6][i] = i % 2 === 0;
    grid[i][6] = i % 2 === 0;
  }

  // Dark module
  grid[SIZE - 8][8] = true;

  // Deterministic payload modules
  const nextBit = createBitStream(value || "TR-2027-DPP");
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      if (isFinderArea(r, c) || isAlignmentArea(r, c)) continue;
      if (r === 6 || c === 6) continue;
      // Leave quiet format border next to dark module
      if (r === SIZE - 8 && c === 8) continue;
      grid[r][c] = nextBit() === 1;
    }
  }

  return grid;
}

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
  const matrix = buildMatrix(value);
  const quiet = 2;
  const viewSize = SIZE + quiet * 2;

  return (
    <svg
      role="img"
      aria-label={label ?? `Verification QR matrix for ${value}`}
      width={size}
      height={size}
      viewBox={`0 0 ${viewSize} ${viewSize}`}
      shapeRendering="crispEdges"
      className={cn("block rounded-[2px] bg-[#fffbf5]", className)}
    >
      <rect x="0" y="0" width={viewSize} height={viewSize} fill="#fffbf5" />
      {matrix.map((row, r) =>
        row.map((filled, c) => {
          if (!filled) return null;
          // Highlight the bottom-left finder inner core in vermilion orange as brand signature
          const isAccentCenter =
            accentCorner && r >= SIZE - 5 && r <= SIZE - 3 && c >= 2 && c <= 4;
          return (
            <rect
              key={`${r}-${c}`}
              x={c + quiet}
              y={r + quiet}
              width={1}
              height={1}
              fill={isAccentCenter ? "#ff5e1f" : "#151414"}
            />
          );
        })
      )}
    </svg>
  );
}
