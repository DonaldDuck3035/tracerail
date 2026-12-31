import { NextResponse, type NextRequest } from "next/server";
import { readDb } from "@/lib/db";
import { renderCareLabelSvgString, renderQrSvgString } from "@/lib/qr";
import { sanitizeText } from "@/lib/security";
import { getAppUrl } from "@/lib/utils";

const SAFE_PASSPORT_ID_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{1,63}$/;

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const rawId = typeof id === "string" ? id.trim() : "";
  const cleanId = sanitizeText(rawId, 64);

  if (
    !cleanId ||
    cleanId !== rawId ||
    cleanId.includes("..") ||
    !SAFE_PASSPORT_ID_RE.test(cleanId)
  ) {
    return NextResponse.json(
      { error: "Invalid passport ID" },
      { status: 400 }
    );
  }

  const { searchParams } = req.nextUrl;
  const rawPreview = searchParams.get("preview")?.trim().toLowerCase();
  const isPreview = rawPreview === "1" || rawPreview === "true";

  const db = await readDb();
  const matchedPassport = db.passports.find(
    (p) => p.id.toLowerCase() === cleanId.toLowerCase()
  );
  const passport =
    matchedPassport &&
    db.organizations.some((o) => o.id === matchedPassport.orgId && !o.deletedAt)
      ? matchedPassport
      : null;

  if (!passport && !isPreview) {
    return NextResponse.json(
      { error: "Digital Product Passport not found" },
      { status: 404 }
    );
  }

  const resolvedId = passport ? passport.id : cleanId;

  const rawMode = searchParams.get("mode")?.trim().toLowerCase();
  const mode = rawMode === "raw" ? "raw" : "label";

  const rawDownload = searchParams.get("download")?.trim().toLowerCase();
  const isDownload = rawDownload === "1" || rawDownload === "true";

  const rawSize = searchParams.get("size");
  const parsedSize =
    rawSize !== null ? Number.parseInt(rawSize, 10) : Number.NaN;
  const size = Number.isFinite(parsedSize)
    ? Math.min(1024, Math.max(128, parsedSize))
    : 320;

  const passportUrl = `${getAppUrl()}/passport/${encodeURIComponent(resolvedId)}`;

  const svg =
    mode === "raw"
      ? renderQrSvgString(passportUrl, {
          size,
          accentCorner: true,
          label: `EU ESPR 2027 Digital Product Passport QR for ${resolvedId}`,
        })
      : renderCareLabelSvgString({
          passportId: resolvedId,
          url: passportUrl,
          productName:
            passport?.productName ??
            (sanitizeText(searchParams.get("productName"), 120) || undefined),
          styleCode:
            passport?.styleCode ??
            (sanitizeText(searchParams.get("styleCode"), 48) || undefined),
          manufacturerName: passport?.manufacturerName ?? undefined,
          bgmeaId:
            passport?.bgmeaId ??
            (sanitizeText(searchParams.get("bgmeaId"), 40) || undefined),
          originCountry: passport?.originCountry ?? undefined,
          composition:
            passport?.composition ??
            (sanitizeText(searchParams.get("composition"), 120) || undefined),
          recycledContentPercent: passport?.recycledContentPercent ?? undefined,
          schemaVersion: passport?.esprSchemaVersion ?? undefined,
        });

  const headers = new Headers({
    "Content-Type": "image/svg+xml; charset=utf-8",
    "Content-Disposition": isDownload
      ? `attachment; filename="${resolvedId}-espr-qr.svg"`
      : "inline",
    "X-Content-Type-Options": "nosniff",
    "Cache-Control": "public, max-age=300",
  });

  return new NextResponse(svg, { status: 200, headers });
}
