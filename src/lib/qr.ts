import QRCode from "qrcode";

/**
 * ISO/IEC 18004 compliant QR matrix & EU ESPR 2027 print-ready care-label SVG generators.
 * Styled strictly in TraceRail's warm-obsidian / bone palette (DESIGN.md).
 *
 * Scanability invariants:
 * - Error correction level H (up to ~30% codeword recovery).
 * - Mandatory >= 4-module quiet zone around the entire symbol matrix.
 * - All three 7x7 finder patterns and all data modules are 100% solid darkColor (#151414)
 *   on lightColor (#fffbf5) — never tinted with accent orange.
 * - Optional #ff5e1f corner registration L-ticks live strictly in an outer padding ring
 *   outside the 4-module quiet zone (4.5 modules clear of the matrix on every side).
 */

export const QR_DEFAULT_VALUE = "https://tracerail.vercel.app";
export const QR_DARK_COLOR = "#151414";
export const QR_LIGHT_COLOR = "#fffbf5";
export const QR_ACCENT_COLOR = "#ff5e1f";
export const QR_MIN_QUIET_ZONE = 4;
export const QR_OUTER_TICK_PAD = 1;

const MONO_FONT_STACK =
  "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace";

export interface QrMatrix {
  size: number;
  modules: boolean[][];
}

export interface RenderQrSvgOptions {
  size?: number;
  darkColor?: string;
  lightColor?: string;
  quietZone?: number;
  accentCorner?: boolean;
  label?: string;
}

export interface CareLabelMeta {
  passportId: string;
  url: string;
  productName?: string;
  styleCode?: string;
  manufacturerName?: string;
  bgmeaId?: string;
  originCountry?: string;
  composition?: string;
  recycledContentPercent?: number;
  schemaVersion?: string;
}

function stripControlChars(value: string): string {
  return value.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim();
}

function escapeXml(value: string): string {
  return stripControlChars(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function truncateText(value: string, maxLen: number): string {
  const clean = stripControlChars(value);
  const chars = Array.from(clean);
  if (chars.length <= maxLen) return clean;
  if (maxLen <= 1) return chars.slice(0, maxLen).join("");
  return `${chars.slice(0, maxLen - 1).join("").trimEnd()}…`;
}

function wrapLines(value: string, maxCharsPerLine: number, maxLines: number): string[] {
  const clean = stripControlChars(value);
  if (!clean) return [];
  const words = clean.split(" ");
  const lines: string[] = [];
  let current = "";

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (Array.from(candidate).length <= maxCharsPerLine) {
      current = candidate;
      continue;
    }

    if (current) {
      lines.push(current);
      if (lines.length >= maxLines) {
        lines[maxLines - 1] = truncateText(`${lines[maxLines - 1]} ${word}`, maxCharsPerLine);
        return lines;
      }
      current = truncateText(word, maxCharsPerLine);
    } else {
      lines.push(truncateText(word, maxCharsPerLine));
      if (lines.length >= maxLines) return lines;
      current = "";
    }
  }

  if (current) {
    if (lines.length >= maxLines) {
      lines[maxLines - 1] = truncateText(`${lines[maxLines - 1]} ${current}`, maxCharsPerLine);
    } else {
      lines.push(current);
    }
  }

  return lines;
}

function safeColor(value: string | undefined, fallback: string): string {
  if (!value) return fallback;
  const trimmed = value.trim();
  if (/^#[0-9a-fA-F]{3,8}$/.test(trimmed) || /^[a-zA-Z]{3,20}$/.test(trimmed)) {
    return trimmed;
  }
  return fallback;
}

function formatDisplayUrl(rawUrl: string): string {
  const stripped = stripControlChars(rawUrl).replace(/^https?:\/\//i, "");
  return truncateText(stripped, 48);
}

function formatRecycledPercent(value: number | undefined): string {
  if (typeof value !== "number" || !Number.isFinite(value)) return "—";
  const clamped = Math.min(100, Math.max(0, value));
  const rounded = Math.round(clamped * 10) / 10;
  return `${Number.isInteger(rounded) ? rounded : rounded.toFixed(1)}%`;
}

/**
 * Generates a synchronous ISO/IEC 18004 QR matrix at error correction level H.
 */
export function generateQrMatrix(value: string): QrMatrix {
  const payload = value && value.trim().length > 0 ? value : QR_DEFAULT_VALUE;
  const qr = QRCode.create(payload, { errorCorrectionLevel: "H" });
  const size = qr.modules.size;
  const modules: boolean[][] = Array.from({ length: size }, (_, r) =>
    Array.from({ length: size }, (_, c) => Boolean(qr.modules.get(r, c)))
  );
  return { size, modules };
}

/**
 * Converts a QR boolean matrix into a compact run-length-encoded SVG path string.
 * Adjacent dark modules on the same row are merged to prevent subpixel seams.
 */
export function buildQrModulesPath(
  matrix: QrMatrix,
  offsetX: number,
  offsetY: number
): string {
  const segments: string[] = [];
  for (let r = 0; r < matrix.size; r++) {
    const row = matrix.modules[r];
    let c = 0;
    while (c < matrix.size) {
      if (!row[c]) {
        c += 1;
        continue;
      }
      let run = 1;
      while (c + run < matrix.size && row[c + run]) {
        run += 1;
      }
      segments.push(`M${c + offsetX} ${r + offsetY}h${run}v1h-${run}z`);
      c += run;
    }
  }
  return segments.join("");
}

/**
 * Builds subtle L-shaped corner registration ticks strictly within [0.15, 0.50]
 * of each edge of the `total x total` viewBox, preserving >= 4.5 pure quiet-zone
 * modules around the QR matrix when `outerPad = 1` and `quietZone >= 4`.
 */
export function buildOuterTicksPath(total: number): string {
  const m = 0.15;
  const t = 0.35;
  const arm = 2.6;
  const farTick = total - m - t;
  const farArm = total - m - arm;

  return [
    // Top-left
    `M${m} ${m}h${arm}v${t}h-${arm}z`,
    `M${m} ${m}h${t}v${arm}h-${t}z`,
    // Top-right
    `M${farArm} ${m}h${arm}v${t}h-${arm}z`,
    `M${farTick} ${m}h${t}v${arm}h-${t}z`,
    // Bottom-left
    `M${m} ${farTick}h${arm}v${t}h-${arm}z`,
    `M${m} ${farArm}h${t}v${arm}h-${t}z`,
    // Bottom-right
    `M${farArm} ${farTick}h${arm}v${t}h-${arm}z`,
    `M${farTick} ${farArm}h${t}v${arm}h-${t}z`,
  ].join("");
}

/**
 * Computes viewBox layout dimensions ensuring at least a 4-module quiet zone.
 */
export function getQrLayout(
  matrixSize: number,
  quietZone = QR_MIN_QUIET_ZONE,
  accentCorner = true
): { quietZone: number; outerPad: number; matrixOffset: number; total: number } {
  const enforcedQuiet = Math.max(QR_MIN_QUIET_ZONE, Math.round(quietZone));
  const outerPad = accentCorner ? QR_OUTER_TICK_PAD : 0;
  return {
    quietZone: enforcedQuiet,
    outerPad,
    matrixOffset: enforcedQuiet + outerPad,
    total: matrixSize + enforcedQuiet * 2 + outerPad * 2,
  };
}

/**
 * Renders a standalone ISO/IEC 18004 QR code SVG string.
 */
export function renderQrSvgString(
  value: string,
  options?: RenderQrSvgOptions
): string {
  const size = Math.min(2048, Math.max(64, Math.round(options?.size ?? 320)));
  const darkColor = safeColor(options?.darkColor, QR_DARK_COLOR);
  const lightColor = safeColor(options?.lightColor, QR_LIGHT_COLOR);
  const accentCorner = options?.accentCorner ?? true;
  const label = escapeXml(
    options?.label ?? `ISO/IEC 18004 QR code for ${value || QR_DEFAULT_VALUE}`
  );

  const matrix = generateQrMatrix(value);
  const layout = getQrLayout(matrix.size, options?.quietZone, accentCorner);
  const modulesPath = buildQrModulesPath(
    matrix,
    layout.matrixOffset,
    layout.matrixOffset
  );
  const ticksMarkup = accentCorner
    ? `<path d="${buildOuterTicksPath(layout.total)}" fill="${QR_ACCENT_COLOR}" shape-rendering="crispEdges"/>`
    : "";

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${label}" width="${size}" height="${size}" viewBox="0 0 ${layout.total} ${layout.total}" shape-rendering="crispEdges">`,
    `<title>${label}</title>`,
    `<rect x="0" y="0" width="${layout.total}" height="${layout.total}" fill="${lightColor}"/>`,
    ticksMarkup,
    `<path d="${modulesPath}" fill="${darkColor}" shape-rendering="crispEdges"/>`,
    `</svg>`,
  ].join("");
}

/**
 * Renders a print-ready vector SVG EU ESPR 2027 garment care-label / customs hangtag
 * (420x580) in the TraceRail warm-obsidian/bone aesthetic with a fully scannable
 * ISO/IEC 18004 ECC-H QR code and untouched >= 4-module quiet zone.
 */
export function renderCareLabelSvgString(meta: CareLabelMeta): string {
  const width = 420;
  const height = 580;

  const passportId = truncateText(meta.passportId || "TR-2027-DPP", 32);
  const targetUrl =
    meta.url && meta.url.trim().length > 0 ? meta.url.trim() : QR_DEFAULT_VALUE;
  const productName = meta.productName
    ? stripControlChars(meta.productName)
    : "Digital Product Passport";
  const styleCode = meta.styleCode ? truncateText(meta.styleCode, 20) : "";
  const originCountry = truncateText(meta.originCountry || "BD", 14).toUpperCase();
  const composition = truncateText(
    meta.composition || "Verified textile composition",
    34
  );
  const recycled = formatRecycledPercent(meta.recycledContentPercent);
  const manufacturerName = truncateText(
    meta.manufacturerName || "Verified BD Exporter",
    34
  );
  const bgmeaId = truncateText(meta.bgmeaId || "—", 16);
  const schemaVersion = truncateText(meta.schemaVersion || "ESPR-2027.1", 20).toUpperCase();
  const displayUrl = formatDisplayUrl(targetUrl);

  const productLines = wrapLines(productName, 34, 2);
  const productMarkup =
    productLines.length <= 1
      ? `<text x="28" y="102" font-family="${MONO_FONT_STACK}" font-size="14" font-weight="600" fill="${QR_DARK_COLOR}" letter-spacing="-0.025em">${escapeXml(productLines[0] ?? "Digital Product Passport")}</text>`
      : [
          `<text x="28" y="96" font-family="${MONO_FONT_STACK}" font-size="12.5" font-weight="600" fill="${QR_DARK_COLOR}" letter-spacing="-0.025em">${escapeXml(productLines[0])}</text>`,
          `<text x="28" y="113" font-family="${MONO_FONT_STACK}" font-size="12.5" font-weight="600" fill="${QR_DARK_COLOR}" letter-spacing="-0.025em">${escapeXml(productLines[1])}</text>`,
        ].join("");

  const subMetaLine = styleCode
    ? `${escapeXml(styleCode)} · ORIGIN ${escapeXml(originCountry)}`
    : `ORIGIN ${escapeXml(originCountry)}`;

  const matrix = generateQrMatrix(targetUrl);
  const layout = getQrLayout(matrix.size, QR_MIN_QUIET_ZONE, true);
  const modulesPath = buildQrModulesPath(
    matrix,
    layout.matrixOffset,
    layout.matrixOffset
  );
  const ticksPath = buildOuterTicksPath(layout.total);

  const qrBoxSize = 240;
  const qrBoxX = (width - qrBoxSize) / 2;
  const qrBoxY = 154;

  const titleLabel = escapeXml(
    `TraceRail EU ESPR 2027 Digital Product Passport care label for ${passportId}`
  );

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${titleLabel}" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`,
    `<title>${titleLabel}</title>`,
    // Warm bone canvas & crisp 1px hairline border (zero drop shadows)
    `<rect x="0" y="0" width="${width}" height="${height}" fill="${QR_LIGHT_COLOR}"/>`,
    `<rect x="10" y="10" width="400" height="560" rx="4" fill="${QR_LIGHT_COLOR}" stroke="${QR_DARK_COLOR}" stroke-width="1"/>`,
    // Subtle Cloudflare vermilion top accent strip inset cleanly inside frame
    `<rect x="14" y="14" width="392" height="3" rx="1" fill="${QR_ACCENT_COLOR}"/>`,
    // Header band
    `<rect x="28" y="29" width="22" height="22" rx="2" fill="${QR_DARK_COLOR}"/>`,
    `<rect x="36" y="37" width="6" height="6" fill="${QR_ACCENT_COLOR}"/>`,
    `<text x="58" y="42" font-family="${MONO_FONT_STACK}" font-size="13" font-weight="700" fill="${QR_DARK_COLOR}" letter-spacing="0.12em">TRACERAIL</text>`,
    `<text x="58" y="53" font-family="${MONO_FONT_STACK}" font-size="8" font-weight="500" fill="${QR_DARK_COLOR}" fill-opacity="0.65" letter-spacing="0.08em">DPP VERIFICATION TAG</text>`,
    `<rect x="298" y="30" width="94" height="20" rx="2" fill="${QR_DARK_COLOR}"/>`,
    `<text x="345" y="43" text-anchor="middle" font-family="${MONO_FONT_STACK}" font-size="8.5" font-weight="700" fill="${QR_LIGHT_COLOR}" letter-spacing="0.08em">EU ESPR 2027</text>`,
    // Dashed divider 1 + hollow square rail nodes
    `<line x1="10" y1="70" x2="410" y2="70" stroke="${QR_DARK_COLOR}" stroke-opacity="0.22" stroke-width="1" stroke-dasharray="4 3"/>`,
    `<rect x="7" y="67" width="6" height="6" fill="${QR_LIGHT_COLOR}" stroke="${QR_DARK_COLOR}" stroke-opacity="0.45" stroke-width="1"/>`,
    `<rect x="407" y="67" width="6" height="6" fill="${QR_LIGHT_COLOR}" stroke="${QR_DARK_COLOR}" stroke-opacity="0.45" stroke-width="1"/>`,
    // Product title standing on its own (no eyebrow above headline), metadata beneath
    productMarkup,
    `<text x="28" y="128" font-family="${MONO_FONT_STACK}" font-size="8.5" font-weight="500" fill="${QR_DARK_COLOR}" fill-opacity="0.65" letter-spacing="0.06em">${subMetaLine}</text>`,
    // Dashed divider 2 + rail nodes
    `<line x1="10" y1="138" x2="410" y2="138" stroke="${QR_DARK_COLOR}" stroke-opacity="0.22" stroke-width="1" stroke-dasharray="4 3"/>`,
    `<rect x="7" y="135" width="6" height="6" fill="${QR_LIGHT_COLOR}" stroke="${QR_DARK_COLOR}" stroke-opacity="0.45" stroke-width="1"/>`,
    `<rect x="407" y="135" width="6" height="6" fill="${QR_LIGHT_COLOR}" stroke="${QR_DARK_COLOR}" stroke-opacity="0.45" stroke-width="1"/>`,
    // Embedded ISO/IEC 18004 QR code (100% solid #151414 on #fffbf5, >= 4.5-module quiet zone)
    `<svg x="${qrBoxX}" y="${qrBoxY}" width="${qrBoxSize}" height="${qrBoxSize}" viewBox="0 0 ${layout.total} ${layout.total}" shape-rendering="crispEdges">`,
    `<rect x="0" y="0" width="${layout.total}" height="${layout.total}" fill="${QR_LIGHT_COLOR}"/>`,
    `<path d="${ticksPath}" fill="${QR_ACCENT_COLOR}" shape-rendering="crispEdges"/>`,
    `<path d="${modulesPath}" fill="${QR_DARK_COLOR}" shape-rendering="crispEdges"/>`,
    `</svg>`,
    // Passport identifier & canonical link caption
    `<text x="210" y="412" text-anchor="middle" font-family="${MONO_FONT_STACK}" font-size="12.5" font-weight="700" fill="${QR_DARK_COLOR}" letter-spacing="0.07em">${escapeXml(passportId)}</text>`,
    `<text x="210" y="426" text-anchor="middle" font-family="${MONO_FONT_STACK}" font-size="8.5" font-weight="400" fill="${QR_DARK_COLOR}" fill-opacity="0.65">${escapeXml(displayUrl)}</text>`,
    // Dashed divider 3 + rail nodes
    `<line x1="10" y1="438" x2="410" y2="438" stroke="${QR_DARK_COLOR}" stroke-opacity="0.22" stroke-width="1" stroke-dasharray="4 3"/>`,
    `<rect x="7" y="435" width="6" height="6" fill="${QR_LIGHT_COLOR}" stroke="${QR_DARK_COLOR}" stroke-opacity="0.45" stroke-width="1"/>`,
    `<rect x="407" y="435" width="6" height="6" fill="${QR_LIGHT_COLOR}" stroke="${QR_DARK_COLOR}" stroke-opacity="0.45" stroke-width="1"/>`,
    // Technical 2x2 metadata grid
    `<line x1="274" y1="438" x2="274" y2="534" stroke="${QR_DARK_COLOR}" stroke-opacity="0.18" stroke-width="1" stroke-dasharray="3 3"/>`,
    `<line x1="10" y1="486" x2="410" y2="486" stroke="${QR_DARK_COLOR}" stroke-opacity="0.18" stroke-width="1" stroke-dasharray="3 3"/>`,
    `<rect x="271" y="483" width="6" height="6" fill="${QR_LIGHT_COLOR}" stroke="${QR_DARK_COLOR}" stroke-opacity="0.4" stroke-width="1"/>`,
    // Row 1: Composition | Recycled
    `<text x="28" y="456" font-family="${MONO_FONT_STACK}" font-size="8" font-weight="500" fill="${QR_DARK_COLOR}" fill-opacity="0.64" letter-spacing="0.1em">COMPOSITION</text>`,
    `<text x="28" y="473" font-family="${MONO_FONT_STACK}" font-size="10" font-weight="700" fill="${QR_DARK_COLOR}">${escapeXml(composition)}</text>`,
    `<text x="288" y="456" font-family="${MONO_FONT_STACK}" font-size="8" font-weight="500" fill="${QR_DARK_COLOR}" fill-opacity="0.64" letter-spacing="0.1em">RECYCLED</text>`,
    `<text x="288" y="473" font-family="${MONO_FONT_STACK}" font-size="11" font-weight="700" fill="${QR_DARK_COLOR}">${escapeXml(recycled)}</text>`,
    // Row 2: Manufacturer | BGMEA ID
    `<text x="28" y="504" font-family="${MONO_FONT_STACK}" font-size="8" font-weight="500" fill="${QR_DARK_COLOR}" fill-opacity="0.64" letter-spacing="0.1em">MANUFACTURER</text>`,
    `<text x="28" y="521" font-family="${MONO_FONT_STACK}" font-size="10" font-weight="700" fill="${QR_DARK_COLOR}">${escapeXml(manufacturerName)}</text>`,
    `<text x="288" y="504" font-family="${MONO_FONT_STACK}" font-size="8" font-weight="500" fill="${QR_DARK_COLOR}" fill-opacity="0.64" letter-spacing="0.1em">BGMEA ID</text>`,
    `<text x="288" y="521" font-family="${MONO_FONT_STACK}" font-size="10" font-weight="700" fill="${QR_DARK_COLOR}">${escapeXml(bgmeaId)}</text>`,
    // Dashed divider 4 + rail nodes
    `<line x1="10" y1="534" x2="410" y2="534" stroke="${QR_DARK_COLOR}" stroke-opacity="0.22" stroke-width="1" stroke-dasharray="4 3"/>`,
    `<rect x="7" y="531" width="6" height="6" fill="${QR_LIGHT_COLOR}" stroke="${QR_DARK_COLOR}" stroke-opacity="0.45" stroke-width="1"/>`,
    `<rect x="407" y="531" width="6" height="6" fill="${QR_LIGHT_COLOR}" stroke="${QR_DARK_COLOR}" stroke-opacity="0.45" stroke-width="1"/>`,
    // Footer compliance line
    `<rect x="28" y="549" width="6" height="6" fill="${QR_ACCENT_COLOR}"/>`,
    `<text x="40" y="555" font-family="${MONO_FONT_STACK}" font-size="8" font-weight="600" fill="${QR_DARK_COLOR}" fill-opacity="0.82" letter-spacing="0.06em">ISO/IEC 18004 · ECC-H · QZ≥4</text>`,
    `<text x="392" y="555" text-anchor="end" font-family="${MONO_FONT_STACK}" font-size="8" font-weight="500" fill="${QR_DARK_COLOR}" fill-opacity="0.65" letter-spacing="0.06em">${escapeXml(schemaVersion)}</text>`,
    `</svg>`,
  ].join("");
}
