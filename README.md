# TraceRail

**WhatsApp-native EU 2027 Digital Product Passport (DPP) and sub-tier compliance control tower for Bangladesh RMG exporters and buying houses.**

TraceRail replaces weeks of chasing GOTS, GRS, OEKO-TEX, ZDHC MRSL, ISO 14001, and utility logs over fragmented WhatsApp threads and Excel sheets with a single verifiable pipeline: **zero-login Tier-2 supplier upload (English / বাংলা) -> AI certificate OCR -> expiry & shipment-block firewall -> ESPR 2027 QR + JSON-LD Digital Product Passport**.

---

## Why EU ESPR 2027 Matters in Bangladesh

- **~$19B EU apparel exposure:** Roughly half of Bangladesh's ready-made garment (RMG) exports ship into the European Union. Starting **2027**, EU Ecodesign for Sustainable Products Regulation (ESPR) Digital Product Passports and CSDDD due-diligence mandates require verifiable chain-of-custody, chemical, recycled-content, and utility telemetry down to sub-tier mills.
- **The Tier-2 / Tier-3 data gap:** Tier-1 exporters run ERPs, but subcontracting dyeing, washing, spinning, and accessories units in Gazipur, Narayanganj, Valuka, and Ashulia still operate on scanned PDFs, phone photos, and WhatsApp.
- **Tier-1–sponsored business model:** Rather than selling expensive compliance suites to small sub-tier mills, TraceRail bills **Tier-1 exporters and buying houses** (annual BDT bank transfer or USD export LC) while giving sub-tier units a **zero-login mobile upload link** in Bangla and English.

---

## Key Routes

| Surface | Route | Purpose |
| :--- | :--- | :--- |
| Marketing Home | `/` | Hero, 4-stage pipeline, pricing preview, OCR sandbox |
| Platform & Architecture | `/platform` | ESPR JSON-LD editor, routing diagram, `#security` matrix |
| Pricing (BDT / USD) | `/pricing` | Tier matrix, collapsible comparison, add-ons |
| Live System Status | `/status` | Real-time `/api/health` telemetry & uptime indicators |
| Auth & Instant Demo | `/auth` | Login, signup, password reset, 3 role-scoped demo buttons |
| Control Tower Console | `/dashboard` | KPIs, block-risk alerts, styles, suppliers, certs, passports, billing, audit logs, settings |
| Zero-Login Supplier Portal | `/upload/demo-gazipur-dyeing` | Mobile-first Tier-2 upload portal with **English / বাংলা** toggle |
| Public EU DPP Viewer | `/passport/TR-2027-DNM-884` | QR matrix, chain-of-custody timeline, verified certs, ESPR JSON-LD |
| API Health Endpoint | `/api/health` | Status, schema version, storage mode, uptime, record counts |
| Legal & Security | `/legal/privacy`, `/legal/terms`, `/legal/security` | BD exporter & EU GDPR compliance notices |

---

## Design System (`DESIGN.md`)

TraceRail implements a Cloudflare-inspired warm-obsidian editorial design system documented in [`DESIGN.md`](./DESIGN.md):

- **Palette & Themes:** Warm charcoal canvas (`#151414`), warm bone ink (`#f0e3de`), and vermilion-orange accent (`#ff5e1f`) reserved for hero/CTA banners, active pills, and focal cards. Full light mode (`#ffffff` / `#262626`) with a `System / Light / Dark` footer toggle.
- **Blueprint Structural Framing:** `1px dashed` vertical guide rails and `8px` hollow square corner nodes frame sections cleanly inside a `max-w-[1265px]` container.
- **Typography:** `Geist` (display & UI sans), `Geist Mono` (eyebrows, telemetry, hashes, IDs, `tabular-nums`), and `Noto Sans Bengali` (native Bangla portal support) loaded via `next/font/google` in [`src/app/layout.tsx`](./src/app/layout.tsx).
- **Motion & Accessibility:** Crisp `150–220ms` mechanical transitions, animated conic-gradient frame beam on the centerpiece quote card, and `prefers-reduced-motion` safeguards.

---

## Production Security Checklist (8 + 8 Matrix)

### Core 8 Controls

| # | Control | Implementation | Mapped Files |
| :--- | :--- | :--- | :--- |
| 1 | **Password Hashing** | Per-user random salt + `scryptSync` (64-byte key) + `timingSafeEqual` verification | [`src/lib/auth.ts`](./src/lib/auth.ts), [`src/app/api/auth/login/route.ts`](./src/app/api/auth/login/route.ts), [`src/app/api/auth/signup/route.ts`](./src/app/api/auth/signup/route.ts) |
| 2 | **Session Security** | Stateless `HS256` JWT via `jose` stored in `HttpOnly`, `SameSite=Lax`, `Secure` (prod) cookie (`7d` TTL) | [`src/lib/auth.ts`](./src/lib/auth.ts), [`src/app/api/auth/me/route.ts`](./src/app/api/auth/me/route.ts), [`src/app/api/auth/logout/route.ts`](./src/app/api/auth/logout/route.ts) |
| 3 | **Row-Level Security (RLS)** | Every authenticated query scoped strictly by `orgId` via `withOrgScope(session.orgId)` | [`src/lib/db.ts`](./src/lib/db.ts), `src/app/api/**` |
| 4 | **RBAC Enforcement** | `requireAuth(req, allowedRoles)` blocks unauthorized mutations (`auditor` is strictly read-only) | [`src/lib/auth.ts`](./src/lib/auth.ts), [`src/lib/db.ts`](./src/lib/db.ts), [`src/app/api/team/route.ts`](./src/app/api/team/route.ts) |
| 5 | **Security Headers & CSP** | `Content-Security-Policy`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy` + `/dashboard` auth guard | [`src/proxy.ts`](./src/proxy.ts), [`next.config.ts`](./next.config.ts) |
| 6 | **CSRF / Same-Origin Check** | `verifySameOrigin(req)` validates `Origin` against `Host` / `X-Forwarded-Host` on state-changing routes | [`src/lib/security.ts`](./src/lib/security.ts), `src/app/api/**` |
| 7 | **Input Sanitization** | Control-char & angle-bracket stripping (`sanitizeText`), strict length caps, email regex validation | [`src/lib/security.ts`](./src/lib/security.ts), `src/app/api/**` |
| 8 | **Secrets & Env Hygiene** | `.env*` gitignored, template in `.env.example`, no server secrets exposed to `"use client"` modules | [`.gitignore`](./.gitignore), [`.env.example`](./.env.example) |

### Hardened 8 Controls

| # | Control | Implementation | Mapped Files |
| :--- | :--- | :--- | :--- |
| 9 | **Rate Limiting** | Sliding-window per-IP/bucket limiter returning `429` with `Retry-After` on auth, public upload & webhook routes | [`src/lib/security.ts`](./src/lib/security.ts), [`src/app/api/auth/login/route.ts`](./src/app/api/auth/login/route.ts), [`src/app/api/supplier-upload/[token]/route.ts`](./src/app/api/supplier-upload/[token]/route.ts) |
| 10 | **Upload Hardening** | Strict MIME allowlist, binary magic-byte checks (`%PDF`, PNG, JPEG, XLSX zip, CSV null-byte reject), `5 MB` cap | [`src/lib/security.ts`](./src/lib/security.ts), [`src/app/api/supplier-upload/[token]/route.ts`](./src/app/api/supplier-upload/[token]/route.ts) |
| 11 | **Webhook HMAC-SHA256** | Raw-body `x-tracerail-signature` (`t=...,v1=...`) verified with `timingSafeEqual` + 10-minute replay rejection | [`src/lib/security.ts`](./src/lib/security.ts), [`src/app/api/webhooks/payment/route.ts`](./src/app/api/webhooks/payment/route.ts), [`src/app/api/billing/route.ts`](./src/app/api/billing/route.ts) |
| 12 | **Idempotency Keys** | `Idempotency-Key` deduplication prevents duplicate uploads and double-processed billing webhooks | [`src/lib/db.ts`](./src/lib/db.ts), [`src/app/api/supplier-upload/[token]/route.ts`](./src/app/api/supplier-upload/[token]/route.ts), [`src/app/api/webhooks/payment/route.ts`](./src/app/api/webhooks/payment/route.ts) |
| 13 | **Tamper-Evident Hashing** | SHA-256 digests computed for uploaded certificates and minted EU ESPR passport `proofHash` fields | [`src/lib/security.ts`](./src/lib/security.ts), [`src/app/api/certificates/route.ts`](./src/app/api/certificates/route.ts), [`src/app/api/passports/route.ts`](./src/app/api/passports/route.ts) |
| 14 | **Append-Only Audit Logs** | Actor, role, action, target, summary, and timestamp recorded via `appendAuditLog` and searchable per org | [`src/lib/db.ts`](./src/lib/db.ts), [`src/app/api/audit-logs/route.ts`](./src/app/api/audit-logs/route.ts) |
| 15 | **Hashed Reset Tokens** | Password reset tokens are SHA-256 hashed at rest with short-lived expiry and single-use consumption | [`src/app/api/auth/reset-password/route.ts`](./src/app/api/auth/reset-password/route.ts), [`src/lib/db.ts`](./src/lib/db.ts) |
| 16 | **Soft Deletes & Data Export** | Logical deletion (`deletedAt`) for recovery safety plus owner/admin full-org JSON export (`?export=json`) | [`src/lib/db.ts`](./src/lib/db.ts), [`src/app/api/account/route.ts`](./src/app/api/account/route.ts) |

---

## Demo Credentials

Visit [`/auth`](http://localhost:3000/auth) and click any **1-Click Instant Demo** button, or sign in manually:

| Role | Email | Password | Access |
| :--- | :--- | :--- | :--- |
| **Owner** | `owner@apexknitwear.bd` | `DemoPass2027!` | Full workspace, billing, team roles & danger zone |
| **Admin** | `admin@apexknitwear.bd` | `DemoPass2027!` | Styles, suppliers, certs, passports & invites |
| **Auditor** | `auditor@nordic-retail.eu` | `DemoPass2027!` | Strictly read-only EU buyer ESG inspection |

---

## Local Setup

Requirements: **Node.js 22+** and **npm**.

```bash
# 1. Install dependencies
npm ci

# 2. Configure environment variables
cp .env.example .env.local
# Generate strong random values for TRACERAIL_JWT_SECRET and TRACERAIL_WEBHOOK_SECRET

# 3. Start the dev server
npm run dev
```

Verify quality gates locally (matches [`.github/workflows/ci.yml`](./.github/workflows/ci.yml)):

```bash
npm run typecheck
npm run lint
npm run build
```

Data persists locally to SQLite at `.local-db/tracerail.sqlite` (gitignored) with uploaded certificate binaries stored in `.local-db/blobs/` (automatically seeding **Apex Knitwear Ltd.** on first run).

---

## Publishing to GitHub (Windows Without `git.exe`)

On Windows machines without `git.exe`, [`scripts/push-to-github.mjs`](./scripts/push-to-github.mjs) publishes a clean exact snapshot directly through GitHub's Git Data API using `gh.cmd api` and temporary JSON `--input` files (avoiding Windows command-line length limits).

```powershell
# Preview files to upload (excludes node_modules, .next, .local-db, .vercel, .env*, *.tsbuildinfo, next-env.d.ts)
node scripts/push-to-github.mjs --repo DonaldDuck3035/tracerail --dry-run

# Push snapshot to main
node scripts/push-to-github.mjs --repo DonaldDuck3035/tracerail --branch main --message "feat: publish TraceRail EU DPP control tower"
```

---

## Deploying to Vercel

[`vercel.json`](./vercel.json) pins Next.js deployment to the **Singapore (`sin1`)** region for lowest latency to Bangladesh.

1. Import `DonaldDuck3035/tracerail` in Vercel (framework: **Next.js**).
2. Configure environment variables in **Project Settings -> Environment Variables**:
   - `TRACERAIL_JWT_SECRET` — 32+ random bytes
   - `TRACERAIL_WEBHOOK_SECRET` — 32+ random bytes
   - `TRACERAIL_ENV` — `production` (or `preview`)
   - `NEXT_PUBLIC_APP_URL` — canonical deployed URL (used for SEO metadata, QR codes, and WhatsApp links)
   - `DATABASE_URL` / `DATABASE_URL_POOLED` *(optional)* — Neon / PostgreSQL connection string for durable RLS-enforced storage (falls back to SQLite)
   - `TRACERAIL_SQLITE_PATH` *(optional)* — override local SQLite file path
   - `BLOB_READ_WRITE_TOKEN` *(optional)* — Vercel Blob read/write token for durable certificate binary storage (falls back to local disk)
   - `TRACERAIL_BLOB_DIR` *(optional)* — override local certificate blob directory
   - `TRACERAIL_FILE_SIGNING_SECRET` *(optional)* — dedicated HMAC secret for signed certificate download URLs (falls back to `TRACERAIL_JWT_SECRET`)
   - `AI_GATEWAY_API_KEY` / `GOOGLE_GENERATIVE_AI_API_KEY` / `OPENAI_API_KEY` *(optional)* — enables multimodal AI vision OCR (falls back to local PDF text & CSV/XLSX telemetry parser)
   - `RESEND_API_KEY` *(optional)* — transactional email via Resend (falls back to persistent `email_outbox` table)
   - `EMAIL_FROM` *(optional)* — e.g. `compliance@tracerail.bd`
3. Deploy. Check `/api/health` and `/status` to confirm `status: "ok"` and active `capabilities`.

> **Serverless storage note:** On Vercel (`VERCEL=1`), when `DATABASE_URL` / `BLOB_READ_WRITE_TOKEN` are unset, the SQLite database writes to `/tmp/tracerail.sqlite` (`storageMode: "sqlite_tmp"`) and blobs write to `/tmp/tracerail-blobs`, which are ephemeral across cold starts. Connect PostgreSQL (e.g., Neon) and Vercel Blob for durable production tenancy.
